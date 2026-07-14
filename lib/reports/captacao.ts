import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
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

const SEM_EXECUTIVO = "— sem executivo —";
const SEM_ASSESSOR = "— sem assessor —";
const SEM_PRODUTO = "— sem produto —";

const TITLE = "Captação";

export const captacaoReport: ReportDefinition = {
  key: "captacao",
  label: TITLE,
  supportedFilters: ["periodStart", "periodEnd", "branchId", "executiveId", "advisorId"],
  async run(supabase: SupabaseClient<Database>, filters: ReportFilters): Promise<ReportResult> {
    const columns: ReportResult["columns"] = [
      { key: "date", header: "Data", format: "date" },
      { key: "branch", header: "Praça" },
      { key: "executive", header: "Executivo" },
      { key: "advisor", header: "Assessor" },
      { key: "investor", header: "Cotista" },
      { key: "product", header: "Produto" },
      { key: "amount", header: "Valor", align: "right", format: "currency" },
    ];

    const ref = new Date();
    const periodStart = filters.periodStart ?? firstDayOfMonth(ref);
    const periodEnd = filters.periodEnd ?? firstDayOfMonth(ref);
    const periodStartKey = monthKeyFromDateString(periodStart);
    const periodEndKey = monthKeyFromDateString(periodEnd);

    let contribsQuery = supabase
      .from("capital_contributions")
      .select("branch_id,executive_id,advisor_id,investor_id,product_id,amount,contribution_date");
    if (filters.branchId) contribsQuery = contribsQuery.eq("branch_id", filters.branchId);
    if (filters.executiveId) contribsQuery = contribsQuery.eq("executive_id", filters.executiveId);
    if (filters.advisorId) contribsQuery = contribsQuery.eq("advisor_id", filters.advisorId);

    const [contribsRes, branchesRes, executivesRes, advisorsRes, investorsRes, productsRes] =
      await Promise.all([
        contribsQuery,
        supabase.from("branches").select("id,name"),
        supabase.from("executives").select("id,name"),
        supabase.from("advisors").select("id,name"),
        supabase.from("investors").select("id,full_name"),
        supabase.from("products").select("id,name"),
      ]);

    if (
      contribsRes.error ||
      branchesRes.error ||
      executivesRes.error ||
      advisorsRes.error ||
      investorsRes.error ||
      productsRes.error
    ) {
      return { columns, rows: [], meta: { title: TITLE, error: true } };
    }

    const contribRows = contribsRes.data ?? [];
    const branchNameById = new Map(branchesRes.data?.map((b) => [b.id, b.name]) ?? []);
    const executiveNameById = new Map(executivesRes.data?.map((e) => [e.id, e.name]) ?? []);
    const advisorNameById = new Map(advisorsRes.data?.map((a) => [a.id, a.name]) ?? []);
    const investorNameById = new Map(investorsRes.data?.map((i) => [i.id, i.full_name]) ?? []);
    const productNameById = new Map(productsRes.data?.map((p) => [p.id, p.name]) ?? []);

    const inRange = contribRows.filter((c) => {
      const key = monthKeyFromDateString(c.contribution_date);
      return key >= periodStartKey && key <= periodEndKey;
    });

    const sorted = [...inRange].sort((a, b) => b.contribution_date.localeCompare(a.contribution_date));

    let totalAmount = 0;
    const rows: ReportRow[] = sorted.map((c) => {
      const amount = Number(c.amount);
      totalAmount += amount;
      return {
        date: c.contribution_date,
        branch: branchNameById.get(c.branch_id) ?? c.branch_id,
        executive: c.executive_id ? (executiveNameById.get(c.executive_id) ?? c.executive_id) : SEM_EXECUTIVO,
        advisor: c.advisor_id ? (advisorNameById.get(c.advisor_id) ?? c.advisor_id) : SEM_ASSESSOR,
        investor: investorNameById.get(c.investor_id) ?? c.investor_id,
        product: c.product_id ? (productNameById.get(c.product_id) ?? c.product_id) : SEM_PRODUTO,
        amount,
      };
    });

    return {
      columns,
      rows,
      meta: { title: TITLE, totals: { amount: totalAmount } },
    };
  },
};
