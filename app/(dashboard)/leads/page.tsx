import { createServerSupabase } from "@/lib/supabase/server";
import { formatDateBR } from "@/lib/format";
import { Panel } from "@/components/ui/panel";
import { Chip } from "@/components/ui/chip";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { LeadDialog, type LeadRecord } from "./lead-dialog";
import {
  FUNNEL_STAGE_LABELS,
  FUNNEL_STAGE_TONES,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_TONES,
  LEAD_STATUS_OPTIONS,
  TEMPERATURE_LABELS,
  TEMPERATURE_TONES,
} from "./status";

const SELECT_CLASS =
  "h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

type LeadRow = LeadRecord & {
  branchName: string;
  advisorName: string;
};

type Props = {
  searchParams: Promise<{ branch?: string; status?: string }>;
};

export default async function LeadsPage({ searchParams }: Props) {
  const { branch, status } = await searchParams;
  const supabase = await createServerSupabase();

  const [branchesRes, executivesRes, advisorsRes, productsRes] = await Promise.all([
    supabase.from("branches").select("id,name").order("name"),
    supabase.from("executives").select("id,name,branch_id").order("name"),
    supabase.from("advisors").select("id,name,branch_id").order("name"),
    supabase.from("products").select("id,name").order("name"),
  ]);

  const branches = branchesRes.data ?? [];
  const executives = executivesRes.data ?? [];
  const advisors = advisorsRes.data ?? [];
  const products = productsRes.data ?? [];

  let query = supabase
    .from("leads")
    .select(
      "id,full_name,person_type,document_number,city,state,branch_id,origin,channel,profile,estimated_capacity,potential_ticket,product_id,advisor_id,executive_id,funnel_stage,lead_status,temperature,next_action,next_action_date,commercial_notes,compliance_notes",
    )
    .order("full_name");

  if (branch) query = query.eq("branch_id", branch);
  if (status) query = query.eq("lead_status", status);

  const leadsRes = await query;
  const leads = leadsRes.data ?? [];

  const branchNameById = new Map(branches.map((b) => [b.id, b.name]));
  const advisorNameById = new Map(advisors.map((a) => [a.id, a.name]));

  const rows: LeadRow[] = leads.map((l) => ({
    ...l,
    branchName: branchNameById.get(l.branch_id) ?? "—",
    advisorName: l.advisor_id ? advisorNameById.get(l.advisor_id) ?? "—" : "—",
  }));

  const columns: DataTableColumn<LeadRow>[] = [
    { key: "full_name", header: "Nome" },
    { key: "branchName", header: "Praça" },
    {
      key: "funnel_stage",
      header: "Etapa",
      render: (r) => (
        <Chip tone={FUNNEL_STAGE_TONES[r.funnel_stage] ?? "neutral"}>
          {FUNNEL_STAGE_LABELS[r.funnel_stage] ?? r.funnel_stage}
        </Chip>
      ),
    },
    {
      key: "lead_status",
      header: "Status",
      render: (r) => (
        <Chip tone={LEAD_STATUS_TONES[r.lead_status] ?? "neutral"}>
          {LEAD_STATUS_LABELS[r.lead_status] ?? r.lead_status}
        </Chip>
      ),
    },
    {
      key: "temperature",
      header: "Temperatura",
      render: (r) => (
        <Chip tone={TEMPERATURE_TONES[r.temperature] ?? "neutral"}>
          {TEMPERATURE_LABELS[r.temperature] ?? r.temperature}
        </Chip>
      ),
    },
    { key: "advisorName", header: "Assessor" },
    {
      key: "next_action",
      header: "Próx. ação",
      render: (r) =>
        r.next_action
          ? `${r.next_action} — ${formatDateBR(r.next_action_date)}`
          : "—",
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (r) => (
        <LeadDialog
          branches={branches}
          executives={executives}
          advisors={advisors}
          products={products}
          lead={r}
        />
      ),
    },
  ];

  return (
    <div className="p-6 flex flex-col gap-4">
      <Panel
        title="Leads"
        actions={
          <LeadDialog branches={branches} executives={executives} advisors={advisors} products={products} />
        }
      >
        <form method="get" className="flex items-center gap-3 mb-4">
          <select name="branch" defaultValue={branch ?? ""} className={SELECT_CLASS}>
            <option value="">Todas as praças</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <select name="status" defaultValue={status ?? ""} className={SELECT_CLASS}>
            <option value="">Todos os status</option>
            {LEAD_STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
          <Button type="submit" variant="secondary">Filtrar</Button>
        </form>

        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyMessage="Nenhum lead cadastrado"
        />
      </Panel>
    </div>
  );
}
