import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { computeSemaforo } from "@/lib/data/semaforo-status";
import { expectedAccumulated, attainmentPct, type ContribAttr } from "@/lib/formulas/metas";
import { aumTotal, type InvestorLike } from "@/lib/formulas/crm";
import { concentration } from "@/lib/formulas/performance";
import { executiveFeeRate, commissionAmount } from "@/lib/formulas/commissions";
import type { OppLike } from "@/lib/formulas/forecast";
import type { Semaforo } from "@/lib/formulas/semaforo";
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

function semaforoLabel(status: Semaforo): string {
  if (status === "green") return "No ritmo";
  if (status === "yellow") return "Atenção";
  return "Crítico";
}

const TITLE = "Performance de executivos";

export const performanceExecutivosReport: ReportDefinition = {
  key: "performance-executivos",
  label: TITLE,
  supportedFilters: ["periodStart", "periodEnd", "branchId", "executiveId"],
  async run(supabase: SupabaseClient<Database>, filters: ReportFilters): Promise<ReportResult> {
    const columns: ReportResult["columns"] = [
      { key: "executive", header: "Executivo" },
      { key: "branch", header: "Praça" },
      { key: "aum", header: "AUM da praça", align: "right", format: "currency" },
      { key: "captacao", header: "Captação", align: "right", format: "currency" },
      { key: "concentracao", header: "Concentração", align: "right", format: "percent" },
      { key: "atingimento", header: "Atingimento", align: "right", format: "percent" },
      { key: "comissao", header: "Comissão", align: "right", format: "currency" },
      { key: "semaforo", header: "Semáforo" },
    ];

    // ponto-no-tempo: `ref` sempre hoje, nunca derivado dos filtros de período
    // (mesmo padrão de executives/[id] e dos demais relatórios de M5).
    const ref = new Date();
    const periodStart = filters.periodStart ?? firstDayOfMonth(ref);
    const periodEnd = filters.periodEnd ?? firstDayOfMonth(ref);
    const periodStartKey = monthKeyFromDateString(periodStart);
    const periodEndKey = monthKeyFromDateString(periodEnd);

    let executivesQuery = supabase
      .from("executives")
      .select("id,name,branch_id,branches!executives_branch_id_fkey(name)");
    if (filters.branchId) executivesQuery = executivesQuery.eq("branch_id", filters.branchId);
    if (filters.executiveId) executivesQuery = executivesQuery.eq("id", filters.executiveId);

    const [executivesRes, investorsRes, contributionsRes, goalsRes, oppsRes] = await Promise.all([
      executivesQuery,
      supabase.from("investors").select("branch_id,current_balance,status"),
      supabase
        .from("capital_contributions")
        .select("branch_id,amount,contribution_date,executive_id,advisor_id"),
      supabase
        .from("goals")
        .select("executive_id,period_start,target_amount")
        .eq("period_type", "month")
        .is("advisor_id", null)
        .not("executive_id", "is", null),
      supabase
        .from("opportunities")
        .select("potential_value,stage,status,branch_id,executive_id,advisor_id")
        .eq("status", "open"),
    ]);

    if (
      executivesRes.error ||
      investorsRes.error ||
      contributionsRes.error ||
      goalsRes.error ||
      oppsRes.error
    ) {
      return { columns, rows: [], meta: { title: TITLE, error: true } };
    }

    const executives = executivesRes.data ?? [];
    const investorRows = investorsRes.data ?? [];
    const contributionRows = contributionsRes.data ?? [];
    const goalRows = goalsRes.data ?? [];
    const oppRows = oppsRes.data ?? [];

    const investorsByBranch = new Map<string, InvestorLike[]>();
    for (const r of investorRows) {
      const list = investorsByBranch.get(r.branch_id) ?? [];
      list.push({ currentBalance: Number(r.current_balance), status: r.status });
      investorsByBranch.set(r.branch_id, list);
    }

    // Aportes da praça inteira, ALL-TIME (sem filtro de período): base tanto da
    // captação própria do executivo quanto do total da praça (concentração) —
    // mesma leitura de executives/[id] (branchContribs/ownCaptation/branchCaptation).
    const branchCaptationAll = new Map<string, number>();
    const contribsByExecutive = new Map<string, ContribAttr[]>();
    for (const r of contributionRows) {
      branchCaptationAll.set(
        r.branch_id,
        (branchCaptationAll.get(r.branch_id) ?? 0) + Number(r.amount),
      );
      if (r.executive_id) {
        const list = contribsByExecutive.get(r.executive_id) ?? [];
        list.push({
          amount: Number(r.amount),
          contributionDate: r.contribution_date,
          branchId: r.branch_id,
          executiveId: r.executive_id,
          advisorId: r.advisor_id,
        });
        contribsByExecutive.set(r.executive_id, list);
      }
    }

    const goalsByExecutive = new Map<string, { periodStart: string; targetAmount: number }[]>();
    for (const g of goalRows) {
      if (!g.executive_id) continue;
      const list = goalsByExecutive.get(g.executive_id) ?? [];
      list.push({ periodStart: g.period_start, targetAmount: Number(g.target_amount) });
      goalsByExecutive.set(g.executive_id, list);
    }

    const oppsByExecutive = new Map<string, OppLike[]>();
    for (const o of oppRows) {
      if (!o.executive_id) continue;
      const list = oppsByExecutive.get(o.executive_id) ?? [];
      list.push({
        potentialValue: Number(o.potential_value),
        stage: o.stage,
        status: o.status,
        branchId: o.branch_id,
        executiveId: o.executive_id,
        advisorId: o.advisor_id,
      });
      oppsByExecutive.set(o.executive_id, list);
    }

    const rows: ReportRow[] = executives.map((executive) => {
      const branch = executive.branches as unknown as { name: string } | null;
      const investors = investorsByBranch.get(executive.branch_id) ?? [];
      // Base fee = AUM da praça (mesma base de generateMonthlyCommissions/executives/[id]).
      const aum = aumTotal(investors);

      const execContribsAll = contribsByExecutive.get(executive.id) ?? [];

      // Concentração: própria (advisor_id null) / total da praça, ALL-TIME —
      // idêntica a executives/[id] (não respeita o filtro de período).
      const ownCaptationAll = execContribsAll
        .filter((c) => c.advisorId === null)
        .reduce((sum, c) => sum + c.amount, 0);
      const branchTotalAll = branchCaptationAll.get(executive.branch_id) ?? 0;
      const concentracao = concentration(ownCaptationAll, branchTotalAll);

      // Captação (coluna) e atingimento: janela do período selecionado (default
      // mês corrente) — generaliza o `realizadoDoMes`/`currentMonthGoals` de
      // executives/[id], que usa sempre o mês corrente.
      const captacao = execContribsAll
        .filter((c) => {
          const key = monthKeyFromDateString(c.contributionDate);
          return key >= periodStartKey && key <= periodEndKey;
        })
        .reduce((sum, c) => sum + c.amount, 0);

      const monthlyGoalsAll = goalsByExecutive.get(executive.id) ?? [];
      const monthlyGoalsPeriod = monthlyGoalsAll.filter((g) => {
        const key = monthKeyFromDateString(g.periodStart);
        return key >= periodStartKey && key <= periodEndKey;
      });
      const expected = expectedAccumulated(monthlyGoalsPeriod, ref);
      const atingimento = attainmentPct(captacao, expected);
      const comissao = commissionAmount(aum, executiveFeeRate(atingimento));

      // Semáforo: mesma leitura ALL-TIME de executives/[id] (goals/contribs
      // completos, não restritos ao período selecionado).
      const opps = oppsByExecutive.get(executive.id) ?? [];
      const { status } = computeSemaforo({
        monthlyTargets: monthlyGoalsAll,
        contribs: execContribsAll,
        opps,
        ref,
      });

      return {
        executive: executive.name,
        branch: branch?.name ?? "—",
        aum,
        captacao,
        concentracao,
        atingimento,
        comissao,
        semaforo: semaforoLabel(status),
      };
    });

    return { columns, rows, meta: { title: TITLE } };
  },
};
