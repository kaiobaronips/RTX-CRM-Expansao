import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { ReportDefinition, ReportFilters, ReportResult, ReportRow } from "./types";

const SEM_PRODUTO = "— sem produto —";

const STATUS_LABEL: Record<string, string> = {
  active: "Ativo",
  redeemed: "Resgatado",
  inactive: "Inativo",
};

const TITLE = "Cotistas";

export const cotistasReport: ReportDefinition = {
  key: "cotistas",
  label: TITLE,
  supportedFilters: ["branchId", "status"],
  statusOptions: [
    { value: "active", label: "Ativo" },
    { value: "redeemed", label: "Resgatado" },
    { value: "inactive", label: "Inativo" },
  ],
  async run(supabase: SupabaseClient<Database>, filters: ReportFilters): Promise<ReportResult> {
    const columns: ReportResult["columns"] = [
      { key: "name", header: "Nome" },
      { key: "branch", header: "Praça" },
      { key: "product", header: "Produto" },
      { key: "balance", header: "Saldo atual", align: "right", format: "currency" },
      { key: "status", header: "Status" },
    ];

    let investorsQuery = supabase
      .from("investors")
      .select("full_name,branch_id,product_id,current_balance,status");
    if (filters.branchId) investorsQuery = investorsQuery.eq("branch_id", filters.branchId);
    if (filters.status) investorsQuery = investorsQuery.eq("status", filters.status);

    const [investorsRes, branchesRes, productsRes] = await Promise.all([
      investorsQuery,
      supabase.from("branches").select("id,name"),
      supabase.from("products").select("id,name"),
    ]);

    if (investorsRes.error || branchesRes.error || productsRes.error) {
      return { columns, rows: [], meta: { title: TITLE, error: true } };
    }

    const investorRows = investorsRes.data ?? [];
    const branchNameById = new Map(branchesRes.data?.map((b) => [b.id, b.name]) ?? []);
    const productNameById = new Map(productsRes.data?.map((p) => [p.id, p.name]) ?? []);

    let totalBalance = 0;
    const rows: ReportRow[] = investorRows.map((inv) => {
      const balance = Number(inv.current_balance);
      totalBalance += balance;
      return {
        name: inv.full_name,
        branch: branchNameById.get(inv.branch_id) ?? inv.branch_id,
        product: inv.product_id ? (productNameById.get(inv.product_id) ?? inv.product_id) : SEM_PRODUTO,
        balance,
        status: STATUS_LABEL[inv.status] ?? inv.status,
      };
    });

    return {
      columns,
      rows,
      meta: { title: TITLE, totals: { balance: totalBalance } },
    };
  },
};
