import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { accumulatedTarget } from "@/lib/formulas/goals";
import { Panel } from "@/components/ui/panel";
import { Chip } from "@/components/ui/chip";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { NewBranchDialog } from "./new-branch-dialog";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dateFmt = new Intl.DateTimeFormat("pt-BR");

const STATUS_LABELS: Record<string, string> = {
  planning: "Planejamento",
  deployment: "Implantação",
  active: "Ativa",
};

const STATUS_TONES: Record<string, "neutral" | "success" | "warning"> = {
  planning: "neutral",
  deployment: "warning",
  active: "success",
};

type BranchRow = {
  id: string;
  name: string;
  state: string | null;
  tier: string;
  status: string;
  start_date: string | null;
  executiveName: string;
  goalTotal24: number;
};

export default async function BranchesPage() {
  const supabase = await createServerSupabase();

  const [branchesRes, executivesRes, goalsRes] = await Promise.all([
    supabase
      .from("branches")
      .select("id,name,state,tier,status,start_date,executive_id")
      .order("name"),
    supabase.from("executives").select("id,name"),
    supabase.from("goals").select("branch_id,target_amount").eq("period_type", "month"),
  ]);

  const branches = branchesRes.data ?? [];
  const executives = executivesRes.data ?? [];
  const goalRows = goalsRes.data ?? [];

  const executiveNameById = new Map(executives.map((e) => [e.id, e.name]));

  // "sem praça" = ainda não é o responsável de nenhuma praça existente
  // (executives.branch_id é obrigatório desde a criação — vínculo é feito
  // via branches.executive_id, que é opcional).
  const usedExecutiveIds = new Set(
    branches.map((b) => b.executive_id).filter((id): id is string => Boolean(id)),
  );
  const availableExecutives = executives
    .filter((e) => !usedExecutiveIds.has(e.id))
    .map((e) => ({ id: e.id, name: e.name }));

  const targetsByBranch = new Map<string, number[]>();
  for (const row of goalRows) {
    const list = targetsByBranch.get(row.branch_id) ?? [];
    list.push(row.target_amount);
    targetsByBranch.set(row.branch_id, list);
  }

  const rows: BranchRow[] = branches.map((b) => ({
    id: b.id,
    name: b.name,
    state: b.state,
    tier: b.tier,
    status: b.status,
    start_date: b.start_date,
    executiveName: b.executive_id ? executiveNameById.get(b.executive_id) ?? "—" : "—",
    goalTotal24: accumulatedTarget(targetsByBranch.get(b.id) ?? [], 24),
  }));

  const columns: DataTableColumn<BranchRow>[] = [
    {
      key: "name",
      header: "Nome",
      render: (r) => (
        <Link href={`/branches/${r.id}`} className="text-[var(--accent)] hover:underline">
          {r.name}
        </Link>
      ),
    },
    { key: "state", header: "Estado", render: (r) => r.state ?? "—" },
    { key: "tier", header: "Tier", render: (r) => <Chip tone="neutral">{r.tier}</Chip> },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <Chip tone={STATUS_TONES[r.status] ?? "neutral"}>
          {STATUS_LABELS[r.status] ?? r.status}
        </Chip>
      ),
    },
    { key: "executiveName", header: "Executivo" },
    {
      key: "start_date",
      header: "Início",
      render: (r) => (r.start_date ? dateFmt.format(new Date(r.start_date)) : "—"),
    },
    {
      key: "goalTotal24",
      header: "Meta 24m",
      align: "right",
      render: (r) => currency.format(r.goalTotal24),
    },
  ];

  return (
    <div className="p-6">
      <Panel title="Cidades" actions={<NewBranchDialog executives={availableExecutives} />}>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyMessage="Nenhuma praça cadastrada"
        />
      </Panel>
    </div>
  );
}
