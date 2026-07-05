import { createServerSupabase } from "@/lib/supabase/server";
import { Panel } from "@/components/ui/panel";
import { Chip } from "@/components/ui/chip";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { ExecutiveDialog, type ExecutiveRecord } from "./executive-dialog";
import {
  EXECUTIVE_STATUS_LABELS,
  EXECUTIVE_STATUS_TONES,
  PERFORMANCE_STATUS_LABELS,
  PERFORMANCE_STATUS_TONES,
} from "./status";

const dateFmt = new Intl.DateTimeFormat("pt-BR");

type ExecutiveRow = ExecutiveRecord & {
  branchName: string;
  performance_status: string;
};

export default async function ExecutivesPage() {
  const supabase = await createServerSupabase();

  const [executivesRes, branchesRes] = await Promise.all([
    supabase
      .from("executives")
      .select(
        "id,name,branch_id,status,start_date,management_fee_rate,commission_rate,performance_status,branches!executives_branch_id_fkey(name)",
      )
      .order("name"),
    supabase.from("branches").select("id,name").order("name"),
  ]);

  const branches = branchesRes.data ?? [];

  const rows: ExecutiveRow[] = (executivesRes.data ?? []).map((e) => {
    const branch = e.branches as unknown as { name: string } | null;
    return {
      id: e.id,
      name: e.name,
      branch_id: e.branch_id,
      status: e.status,
      start_date: e.start_date,
      management_fee_rate: e.management_fee_rate,
      commission_rate: e.commission_rate,
      performance_status: e.performance_status,
      branchName: branch?.name ?? "—",
    };
  });

  const columns: DataTableColumn<ExecutiveRow>[] = [
    { key: "name", header: "Nome" },
    { key: "branchName", header: "Praça" },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <Chip tone={EXECUTIVE_STATUS_TONES[r.status] ?? "neutral"}>
          {EXECUTIVE_STATUS_LABELS[r.status] ?? r.status}
        </Chip>
      ),
    },
    {
      key: "start_date",
      header: "Início",
      render: (r) => (r.start_date ? dateFmt.format(new Date(r.start_date)) : "—"),
    },
    {
      key: "performance_status",
      header: "Performance",
      render: (r) => (
        <Chip tone={PERFORMANCE_STATUS_TONES[r.performance_status] ?? "neutral"}>
          {PERFORMANCE_STATUS_LABELS[r.performance_status] ?? r.performance_status}
        </Chip>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (r) => <ExecutiveDialog branches={branches} executive={r} />,
    },
  ];

  return (
    <div className="p-6">
      <Panel title="Executivos" actions={<ExecutiveDialog branches={branches} />}>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyMessage="Nenhum executivo cadastrado"
        />
      </Panel>
    </div>
  );
}
