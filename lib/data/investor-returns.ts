import type { Sql, TransactionSql } from "postgres";
import { suggestedReturn } from "@/lib/formulas/financial";
import { COMPETENCE_RE } from "@/lib/formulas/months";

export type Disposition = "paid" | "reinvested";

export type GenerateReturnsInput = {
  competence: string; // 'YYYY-MM-01' estrito
  branchId?: string | null;
  baseRatePct: number; // ex.: 1.05 = 1,05% a.m.
  actorId: string | null;
};

export type GenerateReturnsResult = { created: number; skipped: number };

export type UpdateReturnInput = {
  id: string;
  amount: number;
  disposition: Disposition;
  actorId: string | null;
};

/**
 * Recomputa `current_balance` dos cotistas informados a partir da verdade:
 * capital integralizado + rentabilidade REINVESTIDA. É reconciliação, não
 * delta — por isso é idempotente (rodar duas vezes dá o mesmo resultado) e
 * reversível (trocar 'reinvested' por 'paid' devolve o saldo anterior).
 * Incrementar o saldo aqui reintroduziria a dupla contagem corrigida no M4.
 */
async function recomputeInvestorBalances(
  tx: TransactionSql,
  investorIds: string[],
): Promise<void> {
  if (investorIds.length === 0) return;
  await tx`
    update public.investors i
       set current_balance = i.invested_amount + coalesce((
             select sum(r.amount)
             from public.investor_returns r
             where r.investor_id = i.id and r.disposition = 'reinvested'
           ), 0),
           updated_at = now()
     where i.id = any(${investorIds}::uuid[])`;
}

/**
 * Gera a competência: uma linha por cotista ATIVO que ainda não tem
 * lançamento no mês, com valor sugerido = saldo × taxa base e destino
 * 'paid'. NÃO sobrescreve linha existente — preserva o que a diretoria já
 * editou (lição do fechamento de comissões do M4). Caminho privilegiado:
 * chamado só após `requireRole(["admin","direction"])` na camada de ação.
 */
export async function generateCompetenceReturns(
  db: Sql,
  input: GenerateReturnsInput,
): Promise<GenerateReturnsResult> {
  if (!COMPETENCE_RE.test(input.competence)) {
    throw new Error("competence inválida, use o formato YYYY-MM-01");
  }
  if (!Number.isFinite(input.baseRatePct) || input.baseRatePct < 0) {
    throw new Error("baseRatePct inválida");
  }

  return db.begin(async (tx) => {
    const investors = input.branchId
      ? await tx`
          select id, branch_id, current_balance
          from public.investors
          where status = 'active' and branch_id = ${input.branchId}`
      : await tx`
          select id, branch_id, current_balance
          from public.investors
          where status = 'active'`;

    const existing = input.branchId
      ? await tx`
          select investor_id from public.investor_returns
          where competence = ${input.competence} and branch_id = ${input.branchId}`
      : await tx`
          select investor_id from public.investor_returns
          where competence = ${input.competence}`;
    const already = new Set(existing.map((r) => r.investor_id as string));

    let created = 0;
    let skipped = 0;
    for (const inv of investors) {
      if (already.has(inv.id)) {
        skipped += 1;
        continue;
      }
      const amount = suggestedReturn(Number(inv.current_balance), input.baseRatePct);
      await tx`
        insert into public.investor_returns
          (investor_id, branch_id, competence, amount, disposition)
        values
          (${inv.id}, ${inv.branch_id}, ${input.competence}, ${amount}, 'paid')`;
      created += 1;
    }

    // Geração cria só 'paid' (não capitaliza), mas recomputamos mesmo assim
    // para manter o invariante caso o saldo tenha divergido por outra via.
    await recomputeInvestorBalances(tx, investors.map((i) => i.id as string));

    await tx`
      insert into public.audit_logs (user_id, resource, resource_id, action, new_value)
      values (
        ${input.actorId}, 'investor_returns', null, 'generate',
        ${tx.json({
          competence: input.competence,
          branch_id: input.branchId ?? null,
          base_rate_pct: input.baseRatePct,
          created,
          skipped,
        })}
      )`;

    return { created, skipped };
  });
}

/**
 * Atualiza um lançamento (valor e/ou destino) e recomputa o saldo do
 * cotista dono, na mesma transação. Caminho privilegiado — a ação chama
 * `requireRole(["admin","direction"])` antes.
 */
export async function updateInvestorReturn(
  db: Sql,
  input: UpdateReturnInput,
): Promise<{ ok: true } | { error: string }> {
  if (!Number.isFinite(input.amount) || input.amount < 0) {
    return { error: "Valor inválido." };
  }
  if (input.disposition !== "paid" && input.disposition !== "reinvested") {
    return { error: "Destino inválido." };
  }

  return db.begin(async (tx) => {
    const rows = await tx`
      update public.investor_returns
         set amount = ${input.amount},
             disposition = ${input.disposition},
             updated_at = now()
       where id = ${input.id}
      returning investor_id`;

    if (rows.length === 0) return { error: "Lançamento não encontrado." };

    const investorId = rows[0].investor_id as string;
    await recomputeInvestorBalances(tx, [investorId]);

    await tx`
      insert into public.audit_logs (user_id, resource, resource_id, action, new_value)
      values (
        ${input.actorId}, 'investor_returns', ${input.id}, 'update',
        ${tx.json({ amount: input.amount, disposition: input.disposition })}
      )`;

    return { ok: true as const };
  });
}
