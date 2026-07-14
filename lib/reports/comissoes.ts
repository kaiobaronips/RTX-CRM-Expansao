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

const STATUS_LABEL: Record<string, string> = {
  pending: "Pendente",
  paid: "Paga",
  canceled: "Cancelada",
};

const TITLE = "Comissões";

export const comissoesReport: ReportDefinition = {
  key: "comissoes",
  label: TITLE,
  supportedFilters: ["periodStart", "periodEnd", "branchId", "status"],
  statusOptions: [
    { value: "pending", label: "Pendente" },
    { value: "paid", label: "Paga" },
    { value: "canceled", label: "Cancelada" },
  ],
  async run(supabase: SupabaseClient<Database>, filters: ReportFilters): Promise<ReportResult> {
    const columns: ReportResult["columns"] = [
      { key: "beneficiary", header: "Beneficiário" },
      { key: "type", header: "Tipo" },
      { key: "branch", header: "Praça" },
      { key: "base", header: "Base", align: "right", format: "currency" },
      { key: "rate", header: "Alíquota", align: "right", format: "percent" },
      { key: "amount", header: "Valor", align: "right", format: "currency" },
      { key: "status", header: "Status" },
    ];

    const ref = new Date();
    const periodStart = filters.periodStart ?? firstDayOfMonth(ref);
    const periodEnd = filters.periodEnd ?? firstDayOfMonth(ref);
    const periodStartKey = monthKeyFromDateString(periodStart);
    const periodEndKey = monthKeyFromDateString(periodEnd);

    let commissionsQuery = supabase
      .from("commissions")
      .select("branch_id,advisor_id,executive_id,base_amount,commission_rate,commission_amount,status,period_start");
    if (filters.branchId) commissionsQuery = commissionsQuery.eq("branch_id", filters.branchId);
    if (filters.status) commissionsQuery = commissionsQuery.eq("status", filters.status);

    const [commissionsRes, branchesRes, executivesRes, advisorsRes] = await Promise.all([
      commissionsQuery,
      supabase.from("branches").select("id,name"),
      supabase.from("executives").select("id,name"),
      supabase.from("advisors").select("id,name"),
    ]);

    if (commissionsRes.error || branchesRes.error || executivesRes.error || advisorsRes.error) {
      return { columns, rows: [], meta: { title: TITLE, error: true } };
    }

    const commissionRows = commissionsRes.data ?? [];
    const branchNameById = new Map(branchesRes.data?.map((b) => [b.id, b.name]) ?? []);
    const executiveNameById = new Map(executivesRes.data?.map((e) => [e.id, e.name]) ?? []);
    const advisorNameById = new Map(advisorsRes.data?.map((a) => [a.id, a.name]) ?? []);

    const inRange = commissionRows.filter((c) => {
      const key = monthKeyFromDateString(c.period_start);
      return key >= periodStartKey && key <= periodEndKey;
    });

    let totalAmount = 0;
    const rows: ReportRow[] = inRange.map((c) => {
      const isExecutive = c.executive_id !== null;
      const beneficiary = isExecutive
        ? (executiveNameById.get(c.executive_id!) ?? "—")
        : (advisorNameById.get(c.advisor_id!) ?? "—");
      const amount = Number(c.commission_amount);
      totalAmount += amount;
      return {
        beneficiary,
        type: isExecutive ? "Executivo" : "Assessor",
        branch: branchNameById.get(c.branch_id) ?? c.branch_id,
        base: Number(c.base_amount),
        rate: Number(c.commission_rate),
        amount,
        status: STATUS_LABEL[c.status] ?? c.status,
      };
    });

    return {
      columns,
      rows,
      meta: { title: TITLE, totals: { amount: totalAmount } },
    };
  },
};
