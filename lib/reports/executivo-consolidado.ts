import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { computeSemaforo } from "@/lib/data/semaforo-status";
import { expectedAccumulated, attainmentPct, type ContribAttr } from "@/lib/formulas/metas";
import { aumTotal, avgTicket, type InvestorLike } from "@/lib/formulas/crm";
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

const TITLE = "Executivo consolidado";

export const executivoConsolidadoReport: ReportDefinition = {
  key: "executivo-consolidado",
  label: TITLE,
  supportedFilters: ["periodStart", "periodEnd", "branchId"],
  async run(supabase: SupabaseClient<Database>, filters: ReportFilters): Promise<ReportResult> {
    const columns: ReportResult["columns"] = [
      { key: "branch", header: "Praça" },
      { key: "aum", header: "AUM", align: "right", format: "currency" },
      { key: "captacao", header: "Captação", align: "right", format: "currency" },
      { key: "meta", header: "Meta", align: "right", format: "currency" },
      { key: "atingimento", header: "Atingimento", align: "right", format: "percent" },
      { key: "cotistas", header: "Cotistas", align: "right", format: "number" },
      { key: "ticket", header: "Ticket médio", align: "right", format: "currency" },
      { key: "semaforo", header: "Semáforo" },
    ];

    const ref = new Date();
    const periodStart = filters.periodStart ?? firstDayOfMonth(ref);
    const periodEnd = filters.periodEnd ?? firstDayOfMonth(ref);
    const periodStartKey = monthKeyFromDateString(periodStart);
    const periodEndKey = monthKeyFromDateString(periodEnd);

    let branchesQuery = supabase.from("branches").select("id,name,status,tier");
    if (filters.branchId) {
      branchesQuery = branchesQuery.eq("id", filters.branchId);
    }

    const [branchesRes, investorsRes, contributionsRes, goalsRes, oppsRes] = await Promise.all([
      branchesQuery,
      supabase.from("investors").select("branch_id,current_balance,status"),
      supabase.from("capital_contributions").select("branch_id,amount,contribution_date"),
      supabase
        .from("goals")
        .select("branch_id,period_start,target_amount")
        .eq("period_type", "month")
        .is("executive_id", null)
        .is("advisor_id", null),
      supabase
        .from("opportunities")
        .select("potential_value,stage,status,branch_id,executive_id,advisor_id")
        .eq("status", "open"),
    ]);

    if (
      branchesRes.error ||
      investorsRes.error ||
      contributionsRes.error ||
      goalsRes.error ||
      oppsRes.error
    ) {
      return { columns, rows: [], meta: { title: TITLE, error: true } };
    }

    const branches = branchesRes.data ?? [];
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

    const contribsByBranch = new Map<string, ContribAttr[]>();
    for (const r of contributionRows) {
      const list = contribsByBranch.get(r.branch_id) ?? [];
      list.push({
        amount: Number(r.amount),
        contributionDate: r.contribution_date,
        branchId: r.branch_id,
        executiveId: null,
        advisorId: null,
      });
      contribsByBranch.set(r.branch_id, list);
    }

    const goalsByBranch = new Map<string, { periodStart: string; targetAmount: number }[]>();
    for (const r of goalRows) {
      const list = goalsByBranch.get(r.branch_id) ?? [];
      list.push({ periodStart: r.period_start, targetAmount: Number(r.target_amount) });
      goalsByBranch.set(r.branch_id, list);
    }

    const oppsByBranch = new Map<string, OppLike[]>();
    for (const r of oppRows) {
      const list = oppsByBranch.get(r.branch_id) ?? [];
      list.push({
        potentialValue: Number(r.potential_value),
        stage: r.stage,
        status: r.status,
        branchId: r.branch_id,
        executiveId: r.executive_id,
        advisorId: r.advisor_id,
      });
      oppsByBranch.set(r.branch_id, list);
    }

    const rows: ReportRow[] = [];
    let totalAum = 0;
    let totalCaptacao = 0;
    let totalMeta = 0;
    let totalCotistas = 0;

    const allTargets: { periodStart: string; targetAmount: number }[] = [];
    const allContribs: ContribAttr[] = [];
    const allOpps: OppLike[] = [];

    for (const branch of branches) {
      const investors = investorsByBranch.get(branch.id) ?? [];
      const contribs = contribsByBranch.get(branch.id) ?? [];
      const monthlyTargets = goalsByBranch.get(branch.id) ?? [];
      const opps = oppsByBranch.get(branch.id) ?? [];

      const aum = aumTotal(investors);
      const captacao = contribs
        .filter((c) => {
          const key = monthKeyFromDateString(c.contributionDate);
          return key >= periodStartKey && key <= periodEndKey;
        })
        .reduce((sum, c) => sum + c.amount, 0);
      const meta = monthlyTargets
        .filter((t) => {
          const key = monthKeyFromDateString(t.periodStart);
          return key >= periodStartKey && key <= periodEndKey;
        })
        .reduce((sum, t) => sum + t.targetAmount, 0);
      const metaEsperada = expectedAccumulated(monthlyTargets, ref);
      const atingimento = attainmentPct(captacao, metaEsperada);
      const cotistas = investors.filter((i) => i.status === "active").length;
      const ticket = avgTicket(investors);
      const { status } = computeSemaforo({ monthlyTargets, contribs, opps, ref });

      rows.push({
        branch: branch.name,
        aum,
        captacao,
        meta,
        atingimento,
        cotistas,
        ticket,
        semaforo: semaforoLabel(status),
      });

      totalAum += aum;
      totalCaptacao += captacao;
      totalMeta += meta;
      totalCotistas += cotistas;
      allTargets.push(...monthlyTargets);
      allContribs.push(...contribs);
      allOpps.push(...opps);
    }

    const totalMetaEsperada = expectedAccumulated(allTargets, ref);
    const totalAtingimento = attainmentPct(totalCaptacao, totalMetaEsperada);
    const totalTicket = totalCotistas > 0 ? totalAum / totalCotistas : 0;
    const { status: totalStatus } = computeSemaforo({
      monthlyTargets: allTargets,
      contribs: allContribs,
      opps: allOpps,
      ref,
    });

    rows.push({
      branch: "Total",
      aum: totalAum,
      captacao: totalCaptacao,
      meta: totalMeta,
      atingimento: totalAtingimento,
      cotistas: totalCotistas,
      ticket: totalTicket,
      semaforo: semaforoLabel(totalStatus),
    });

    return {
      columns,
      rows,
      meta: {
        title: TITLE,
        totals: { aum: totalAum, captacao: totalCaptacao, meta: totalMeta },
      },
    };
  },
};
