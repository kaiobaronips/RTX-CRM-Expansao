import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { expectedAccumulated, attainmentPct } from "@/lib/formulas/metas";
import { advisorCommissionRate, commissionAmount } from "@/lib/formulas/commissions";
import type { ReportDefinition, ReportFilters, ReportResult, ReportRow } from "./types";

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function firstDayOfMonth(ref: Date): string {
  return `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}-01`;
}

function monthKeyFromDateString(dateStr: string): string {
  return dateStr.slice(0, 7);
}

const TITLE = "Performance de assessores";

export const performanceAssessoresReport: ReportDefinition = {
  key: "performance-assessores",
  label: TITLE,
  supportedFilters: ["periodStart", "periodEnd", "branchId", "executiveId", "advisorId"],
  async run(supabase: SupabaseClient<Database>, filters: ReportFilters): Promise<ReportResult> {
    const columns: ReportResult["columns"] = [
      { key: "advisor", header: "Assessor" },
      { key: "branch", header: "Praça" },
      { key: "executive", header: "Executivo" },
      { key: "captacao", header: "Captação do mês", align: "right", format: "currency" },
      { key: "meta", header: "Meta", align: "right", format: "currency" },
      { key: "atingimento", header: "Atingimento", align: "right", format: "percent" },
      { key: "integralizacoes", header: "Integralizações", align: "right", format: "number" },
      { key: "ticket", header: "Ticket médio", align: "right", format: "currency" },
      { key: "comissao", header: "Comissão", align: "right", format: "currency" },
    ];

    // ponto-no-tempo: `ref` sempre hoje, nunca derivado dos filtros de período
    // (mesmo padrão de advisors/[id] e dos demais relatórios de M5).
    const ref = new Date();
    const periodStart = filters.periodStart ?? firstDayOfMonth(ref);
    const periodEnd = filters.periodEnd ?? firstDayOfMonth(ref);
    const periodStartKey = monthKeyFromDateString(periodStart);
    const periodEndKey = monthKeyFromDateString(periodEnd);

    let advisorsQuery = supabase
      .from("advisors")
      .select(
        "id,name,branch_id,executive_id,branches!advisors_branch_id_fkey(name),executives!advisors_executive_id_fkey(name)",
      );
    if (filters.branchId) advisorsQuery = advisorsQuery.eq("branch_id", filters.branchId);
    if (filters.executiveId) advisorsQuery = advisorsQuery.eq("executive_id", filters.executiveId);
    if (filters.advisorId) advisorsQuery = advisorsQuery.eq("id", filters.advisorId);

    const [advisorsRes, contributionsRes, goalsRes] = await Promise.all([
      advisorsQuery,
      supabase
        .from("capital_contributions")
        .select("advisor_id,amount,contribution_date")
        .not("advisor_id", "is", null),
      supabase
        .from("goals")
        .select("advisor_id,period_start,target_amount")
        .eq("period_type", "month")
        .is("executive_id", null)
        .not("advisor_id", "is", null),
    ]);

    if (advisorsRes.error || contributionsRes.error || goalsRes.error) {
      return { columns, rows: [], meta: { title: TITLE, error: true } };
    }

    const advisors = advisorsRes.data ?? [];
    const contributionRows = contributionsRes.data ?? [];
    const goalRows = goalsRes.data ?? [];

    const contribsByAdvisor = new Map<string, { amount: number; contributionDate: string }[]>();
    for (const r of contributionRows) {
      if (!r.advisor_id) continue;
      const list = contribsByAdvisor.get(r.advisor_id) ?? [];
      list.push({ amount: Number(r.amount), contributionDate: r.contribution_date });
      contribsByAdvisor.set(r.advisor_id, list);
    }

    const goalsByAdvisor = new Map<string, { periodStart: string; targetAmount: number }[]>();
    for (const g of goalRows) {
      if (!g.advisor_id) continue;
      const list = goalsByAdvisor.get(g.advisor_id) ?? [];
      list.push({ periodStart: g.period_start, targetAmount: Number(g.target_amount) });
      goalsByAdvisor.set(g.advisor_id, list);
    }

    const rows: ReportRow[] = advisors.map((advisor) => {
      const branch = advisor.branches as unknown as { name: string } | null;
      const executive = advisor.executives as unknown as { name: string } | null;

      const contribs = contribsByAdvisor.get(advisor.id) ?? [];

      // Base = captação do mês (janela do período selecionado, default mês
      // corrente) — mesma leitura de advisors/[id] (captacaoDoMes/comissaoBase).
      const captacao = contribs
        .filter((c) => {
          const key = monthKeyFromDateString(c.contributionDate);
          return key >= periodStartKey && key <= periodEndKey;
        })
        .reduce((sum, c) => sum + c.amount, 0);

      const integralizacoes = contribs.filter((c) => {
        const key = monthKeyFromDateString(c.contributionDate);
        return key >= periodStartKey && key <= periodEndKey;
      }).length;

      const ticket = integralizacoes === 0 ? 0 : captacao / integralizacoes;

      const monthlyGoalsAll = goalsByAdvisor.get(advisor.id) ?? [];
      const monthlyGoalsPeriod = monthlyGoalsAll.filter((g) => {
        const key = monthKeyFromDateString(g.periodStart);
        return key >= periodStartKey && key <= periodEndKey;
      });
      const meta = monthlyGoalsPeriod.reduce((sum, g) => sum + g.targetAmount, 0);

      // Base da comissão = captação do mês (mesma janela/valor da coluna
      // `captacao` — em advisors/[id], captacaoDoMes/comissaoBase são o mesmo
      // valor, computados por dois caminhos equivalentes: monthCaptation vs
      // realizedAccumulated com janela mensal).
      const expected = expectedAccumulated(monthlyGoalsPeriod, ref);
      const atingimento = attainmentPct(captacao, expected);
      const comissao = commissionAmount(captacao, advisorCommissionRate(atingimento));

      return {
        advisor: advisor.name,
        branch: branch?.name ?? "—",
        executive: executive?.name ?? "—",
        captacao,
        meta,
        atingimento,
        integralizacoes,
        ticket,
        comissao,
      };
    });

    return { columns, rows, meta: { title: TITLE } };
  },
};
