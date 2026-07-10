import type { Sql } from "postgres";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import {
  realizedAccumulated,
  expectedAccumulated,
  attainmentPct,
  type ContribAttr,
} from "@/lib/formulas/metas";
import {
  advisorCommissionRate,
  executiveFeeRate,
  commissionAmount,
} from "@/lib/formulas/commissions";
import { aumTotal } from "@/lib/formulas/crm";
import { logAudit } from "@/lib/data/audit";

export type GenerateCommissionsInput = {
  periodStart: string; // 'YYYY-MM-01' estrito
  actorId: string | null;
};

export type GenerateCommissionsResult = { generated: number };

const PERIOD_START_RE = /^\d{4}-\d{2}-01$/;

/**
 * Último dia do mês do período, via constructor numérico do Date (nunca
 * `new Date(string)`, que sofre shift de timezone). `monthNum` é 1-based
 * (extraído da string `periodStart`); `new Date(year, monthNum, 0)` cai no
 * dia 0 do mês seguinte (0-based), ou seja, o último dia do mês desejado.
 */
function lastDayOfPeriodMonth(periodStart: string): Date {
  const year = Number(periodStart.slice(0, 4));
  const monthNum = Number(periodStart.slice(5, 7));
  return new Date(year, monthNum, 0);
}

/**
 * Gera as comissões mensais (assessores + executivos) numa única transação
 * tudo-ou-nada: apaga as comissões `pending` do período (preserva `paid`/
 * `canceled`) e reinsere. Caminho privilegiado — chamado só após
 * `requireRole(["admin"])` na camada de ação; audita com `actorId` dentro
 * da própria tx.
 */
export async function generateMonthlyCommissions(
  db: Sql,
  input: GenerateCommissionsInput,
): Promise<GenerateCommissionsResult> {
  if (!PERIOD_START_RE.test(input.periodStart)) {
    throw new Error("periodStart inválido, use o formato YYYY-MM-01");
  }
  const monthKey = input.periodStart.slice(0, 7);
  const ref = lastDayOfPeriodMonth(input.periodStart);

  return db.begin(async (tx) => {
    const [{ period_end: periodEnd }] = await tx<{ period_end: string }[]>`
      select (${input.periodStart}::date + interval '1 month' - interval '1 day')::date::text as period_end`;

    await tx`
      delete from public.commissions
      where period_start = ${input.periodStart} and status = 'pending'`;

    // Idempotência do fechamento: beneficiários que já têm uma comissão
    // NÃO-pending (paid/canceled) neste período já foram processados — não
    // podem receber uma nova linha pending (senão o re-fechamento duplicaria
    // a obrigação e permitiria pagamento em dobro). Coletamos esses ids após
    // apagar os pending para pular a reinserção deles abaixo.
    const settledRows = await tx`
      select advisor_id, executive_id
      from public.commissions
      where period_start = ${input.periodStart} and status <> 'pending'`;
    const settledAdvisorIds = new Set(
      settledRows.filter((r) => r.advisor_id !== null).map((r) => r.advisor_id as string),
    );
    const settledExecutiveIds = new Set(
      settledRows.filter((r) => r.executive_id !== null).map((r) => r.executive_id as string),
    );

    let generated = 0;

    // ---- Assessores: base = captação do mês do assessor (todos os advisors, sem filtro de praça ativa) ----
    const advisors = await tx`select id, branch_id from public.advisors`;
    for (const a of advisors) {
      if (settledAdvisorIds.has(a.id)) continue;
      const contribRows = await tx`
        select amount, contribution_date::text as contribution_date, branch_id, executive_id, advisor_id
        from public.capital_contributions
        where advisor_id = ${a.id}
          and to_char(contribution_date, 'YYYY-MM') = ${monthKey}`;

      const base = contribRows.reduce((sum, c) => sum + Number(c.amount), 0);
      if (base <= 0) continue;

      const contribs: ContribAttr[] = contribRows.map((c) => ({
        amount: Number(c.amount),
        contributionDate: c.contribution_date,
        branchId: c.branch_id,
        executiveId: c.executive_id,
        advisorId: c.advisor_id,
      }));

      const goalRows = await tx`
        select period_start::text as period_start, target_amount
        from public.goals
        where advisor_id = ${a.id}
          and executive_id is null
          and period_type = 'month'
          and period_start = ${input.periodStart}`;
      const advisorMonthGoals = goalRows.map((g) => ({
        periodStart: g.period_start,
        targetAmount: Number(g.target_amount),
      }));

      const realized = realizedAccumulated(contribs, monthKey, monthKey);
      const expected = expectedAccumulated(advisorMonthGoals, ref);
      const pct = attainmentPct(realized, expected);
      const rate = advisorCommissionRate(pct);
      const amount = commissionAmount(base, rate);

      await tx`
        insert into public.commissions
          (user_id, branch_id, advisor_id, executive_id, base_amount, commission_rate, commission_amount, period_start, period_end, status)
        values
          (${input.actorId}, ${a.branch_id}, ${a.id}, null, ${base}, ${rate}, ${amount}, ${input.periodStart}, ${periodEnd}, 'pending')`;
      generated += 1;
    }

    // ---- Executivos: base = AUM da praça (só praças ativas) ----
    const executives = await tx`
      select e.id, e.branch_id
      from public.executives e
      join public.branches b on b.id = e.branch_id
      where b.status = 'active'`;

    for (const e of executives) {
      if (settledExecutiveIds.has(e.id)) continue;
      const investorRows = await tx`
        select current_balance, status
        from public.investors
        where branch_id = ${e.branch_id}`;
      const investors = investorRows.map((i) => ({
        currentBalance: Number(i.current_balance),
        status: i.status,
      }));
      const base = aumTotal(investors);
      if (base <= 0) continue;

      const contribRows = await tx`
        select amount, contribution_date::text as contribution_date, branch_id, executive_id, advisor_id
        from public.capital_contributions
        where executive_id = ${e.id}
          and to_char(contribution_date, 'YYYY-MM') = ${monthKey}`;
      const contribs: ContribAttr[] = contribRows.map((c) => ({
        amount: Number(c.amount),
        contributionDate: c.contribution_date,
        branchId: c.branch_id,
        executiveId: c.executive_id,
        advisorId: c.advisor_id,
      }));

      const goalRows = await tx`
        select period_start::text as period_start, target_amount
        from public.goals
        where executive_id = ${e.id}
          and advisor_id is null
          and period_type = 'month'
          and period_start = ${input.periodStart}`;
      const executiveMonthGoals = goalRows.map((g) => ({
        periodStart: g.period_start,
        targetAmount: Number(g.target_amount),
      }));

      const realized = realizedAccumulated(contribs, monthKey, monthKey);
      const expected = expectedAccumulated(executiveMonthGoals, ref);
      const pct = attainmentPct(realized, expected);
      const rate = executiveFeeRate(pct);
      const amount = commissionAmount(base, rate);

      await tx`
        insert into public.commissions
          (user_id, branch_id, advisor_id, executive_id, base_amount, commission_rate, commission_amount, period_start, period_end, status)
        values
          (${input.actorId}, ${e.branch_id}, null, ${e.id}, ${base}, ${rate}, ${amount}, ${input.periodStart}, ${periodEnd}, 'pending')`;
      generated += 1;
    }

    await tx`
      insert into public.audit_logs (user_id, resource, resource_id, action, new_value)
      values (
        ${input.actorId}, 'commissions', null, 'generate',
        ${tx.json({ period_start: input.periodStart, generated })}
      )`;

    return { generated };
  });
}

/**
 * Baixa uma comissão (`pending` → `paid`). RLS-delegada: recebe o client
 * `createServerSupabase()` (não `getDb()`) — o `WITH CHECK` da policy
 * `commissions_admin` decide se a escrita é permitida. Guarda contra
 * zero-linhas (permissão negada OU comissão já processada) e audita via
 * `logAudit` (que resolve o ator pela sessão autenticada).
 */
export async function markCommissionPaid(
  supabase: SupabaseClient<Database>,
  id: string,
  actorId: string | null,
): Promise<{ ok: true } | { error: string }> {
  // auditoria resolve o ator pela sessão (logAudit); actorId mantido na assinatura
  // por consistência com o restante do caminho privilegiado (que sempre carrega actorId)
  void actorId;

  const { data, error } = await supabase
    .from("commissions")
    .update({ status: "paid", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");

  if (error || (data ?? []).length === 0) {
    return { error: "Sem permissão ou comissão já processada." };
  }

  await logAudit(supabase, { resource: "commissions", resourceId: id, action: "pay" });
  return { ok: true };
}
