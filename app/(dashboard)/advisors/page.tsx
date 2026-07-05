import { createServerSupabase } from "@/lib/supabase/server";
import { Panel } from "@/components/ui/panel";
import { Chip } from "@/components/ui/chip";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { AdvisorDialog, type AdvisorRecord } from "./advisor-dialog";
import { ADVISOR_STATUS_LABELS, ADVISOR_STATUS_TONES, formatAdvisorCommission } from "./status";

const dateFmt = new Intl.DateTimeFormat("pt-BR");

type AdvisorRow = AdvisorRecord & {
  branchName: string;
  executiveName: string;
};

export default async function AdvisorsPage() {
  const supabase = await createServerSupabase();

  const [advisorsRes, branchesRes, executivesRes] = await Promise.all([
    supabase
      .from("advisors")
      .select("id,name,branch_id,executive_id,status,onboarding_start_date,commission_rate")
      .order("name"),
    supabase.from("branches").select("id,name").order("name"),
    supabase.from("executives").select("id,name,branch_id").order("name"),
  ]);

  const branches = branchesRes.data ?? [];
  const executives = executivesRes.data ?? [];

  const branchNameById = new Map(branches.map((b) => [b.id, b.name]));
  const executiveNameById = new Map(executives.map((e) => [e.id, e.name]));

  const rows: AdvisorRow[] = (advisorsRes.data ?? []).map((a) => ({
    ...a,
    branchName: branchNameById.get(a.branch_id) ?? "—",
    executiveName: a.executive_id ? executiveNameById.get(a.executive_id) ?? "—" : "—",
  }));

  const columns: DataTableColumn<AdvisorRow>[] = [
    { key: "name", header: "Nome" },
    { key: "branchName", header: "Praça" },
    { key: "executiveName", header: "Executivo responsável" },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <Chip tone={ADVISOR_STATUS_TONES[r.status] ?? "neutral"}>
          {ADVISOR_STATUS_LABELS[r.status] ?? r.status}
        </Chip>
      ),
    },
    {
      key: "onboarding_start_date",
      header: "Entrada",
      render: (r) =>
        r.onboarding_start_date ? dateFmt.format(new Date(r.onboarding_start_date)) : "—",
    },
    {
      key: "commission_rate",
      header: "Comissão",
      render: (r) => formatAdvisorCommission(r.commission_rate),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (r) => <AdvisorDialog branches={branches} executives={executives} advisor={r} />,
    },
  ];

  return (
    <div className="p-6">
      <Panel
        title="Assessores"
        actions={<AdvisorDialog branches={branches} executives={executives} />}
      >
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyMessage="Nenhum assessor cadastrado"
        />
      </Panel>
    </div>
  );
}
