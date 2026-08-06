import { getCurrentProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { CSV_TEMPLATE_HEADERS } from "@/lib/integrations/csv-connector";
import { Panel } from "@/components/ui/panel";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Chip } from "@/components/ui/chip";
import { UploadForm } from "./upload-form";
import { ConnectorSyncForm } from "./connector-sync-form";
import { REMOTE_CONNECTORS } from "@/lib/integrations/remote-registry";

const PAGE_DESCRIPTION =
  "Importação de leads via upload de CSV e sincronização com conectores externos.";

const STATUS_CHIP: Record<string, { tone: "success" | "warning" | "danger"; label: string }> = {
  success: { tone: "success", label: "Sucesso" },
  partial: { tone: "warning", label: "Parcial" },
  failed: { tone: "danger", label: "Falhou" },
};

// started_at é timestamptz — usa Intl.DateTimeFormat sobre `new Date(iso)`
// (que interpreta o offset corretamente), diferente de formatDateBR que é
// para datas puras (YYYY-MM-DD) e sofreria parsing incorreto aqui.
const dateTimeFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

type RunRow = {
  id: string;
  source: string;
  status: string;
  rowsTotal: number;
  rowsCreated: number;
  rowsUpdated: number;
  rowsSkipped: number;
  startedAt: string;
};

export default async function IntegracoesPage() {
  const profile = await getCurrentProfile();
  const allowed = profile?.role === "admin" || profile?.role === "direction";

  if (!allowed) {
    return (
      <div className="p-6">
        <Panel title="Integrações">
          <EmptyState title="Acesso restrito" />
        </Panel>
      </div>
    );
  }

  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("integration_runs")
    .select("id,source,status,rows_total,rows_created,rows_updated,rows_skipped,started_at")
    .order("started_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error("integracoes: falha ao carregar histórico:", error);
    return (
      <div className="p-6 flex flex-col gap-4">
        <PageHeader title="Integrações" description={PAGE_DESCRIPTION} />
        <Panel>
          <EmptyState title="Erro ao carregar dados" />
        </Panel>
      </div>
    );
  }

  const branchesRes = await supabase.from("branches").select("id,name").order("name");
  const syncBranches = branchesRes.error ? [] : (branchesRes.data ?? []);

  const rows: RunRow[] = (data ?? []).map((r) => ({
    id: r.id,
    source: r.source,
    status: r.status,
    rowsTotal: Number(r.rows_total),
    rowsCreated: Number(r.rows_created),
    rowsUpdated: Number(r.rows_updated),
    rowsSkipped: Number(r.rows_skipped),
    startedAt: r.started_at,
  }));

  const columns: DataTableColumn<RunRow>[] = [
    { key: "data", header: "Data", render: (r) => dateTimeFmt.format(new Date(r.startedAt)) },
    { key: "origem", header: "Origem", render: (r) => r.source },
    {
      key: "status",
      header: "Status",
      render: (r) => {
        const chip = STATUS_CHIP[r.status] ?? STATUS_CHIP.failed;
        return <Chip tone={chip.tone}>{chip.label}</Chip>;
      },
    },
    { key: "total", header: "Total", align: "right", render: (r) => r.rowsTotal },
    { key: "criados", header: "Criados", align: "right", render: (r) => r.rowsCreated },
    { key: "atualizados", header: "Atualizados", align: "right", render: (r) => r.rowsUpdated },
    { key: "ignorados", header: "Ignorados", align: "right", render: (r) => r.rowsSkipped },
  ];

  return (
    <div className="p-6 flex flex-col gap-4">
      <PageHeader title="Integrações" description={PAGE_DESCRIPTION} />
      <Panel title="Importar leads (CSV)">
        <div className="flex flex-col gap-3">
          <p className="text-[14px] text-[var(--text-secondary)]">
            Envie um arquivo CSV com as colunas: {CSV_TEMPLATE_HEADERS.join(", ")}.{" "}
            <a href="/integracoes/template" className="text-[var(--accent)] underline">
              Baixar modelo
            </a>
          </p>
          <UploadForm />
        </div>
      </Panel>

      {REMOTE_CONNECTORS.map((c) => (
        <Panel key={c.key} title={c.label}>
          <div className="flex flex-col gap-3">
            <p className="text-[14px] text-[var(--text-secondary)]">
              Importe contatos de {c.label} para uma praça. Requer o token do conector configurado.
            </p>
            <ConnectorSyncForm connectorKey={c.key} label={c.label} branches={syncBranches} />
          </div>
        </Panel>
      ))}

      <Panel title="Histórico de sincronizações">
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyMessage="Nenhuma sincronização"
        />
      </Panel>
    </div>
  );
}
