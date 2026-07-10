import { createServerSupabase } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { Panel } from "@/components/ui/panel";
import { StatRow } from "@/components/ui/stat-row";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { GenerateButton } from "./generate-button";
import { PayButton } from "./pay-button";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const SELECT_CLASS =
  "h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

const STATUS_CHIP: Record<string, { tone: "warning" | "success" | "neutral"; label: string }> = {
  pending: { tone: "warning", label: "Pendente" },
  paid: { tone: "success", label: "Paga" },
  canceled: { tone: "neutral", label: "Cancelada" },
};

type CommissionRow = {
  id: string;
  beneficiaryName: string;
  isExecutive: boolean;
  branchName: string;
  baseAmount: number;
  commissionRate: number;
  commissionAmount: number;
  status: string;
};

/** Mês corrente no formato `YYYY-MM`, derivado via constructor numérico do Date (nunca de string). */
function currentMonthKey(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return `${yyyy}-${mm}`;
}

/** Últimos 12 meses (incluindo o corrente), mais recente primeiro. Datas construídas
 * via constructor numérico do Date (year, monthIndex) — nunca `new Date(string)`. */
function lastTwelveMonths(): { value: string; label: string }[] {
  const now = new Date();
  const baseYear = now.getFullYear();
  const baseMonthIndex = now.getMonth(); // 0-based
  const formatter = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });

  const months: { value: string; label: string }[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(baseYear, baseMonthIndex - i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    months.push({ value: `${yyyy}-${mm}`, label: formatter.format(d) });
  }
  return months;
}

const MES_RE = /^\d{4}-\d{2}$/;

type Props = {
  searchParams: Promise<{ mes?: string }>;
};

export default async function ComissoesPage({ searchParams }: Props) {
  const sp = await searchParams;
  const mes = sp.mes && MES_RE.test(sp.mes) ? sp.mes : currentMonthKey();
  const periodStart = `${mes}-01`;

  const profile = await getCurrentProfile();
  const isAdmin = profile?.role === "admin";

  const supabase = await createServerSupabase();

  const [commissionsRes, advisorsRes, executivesRes, branchesRes] = await Promise.all([
    supabase
      .from("commissions")
      .select(
        "id,branch_id,advisor_id,executive_id,base_amount,commission_rate,commission_amount,status",
      )
      .eq("period_start", periodStart),
    supabase.from("advisors").select("id,name"),
    supabase.from("executives").select("id,name"),
    supabase.from("branches").select("id,name"),
  ]);

  const months = lastTwelveMonths();

  const monthSelector = (
    <form method="get" className="flex items-center gap-3 mb-4 flex-wrap">
      <select name="mes" defaultValue={mes} className={SELECT_CLASS}>
        {months.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </select>
      <Button type="submit" variant="secondary">
        Filtrar
      </Button>
    </form>
  );

  if (commissionsRes.error || advisorsRes.error || executivesRes.error || branchesRes.error) {
    console.error("comissoes: falha ao carregar dados:", {
      commissions: commissionsRes.error,
      advisors: advisorsRes.error,
      executives: executivesRes.error,
      branches: branchesRes.error,
    });
    return (
      <div className="p-6">
        <Panel title="Comissões">
          {monthSelector}
          <EmptyState title="Erro ao carregar dados" />
        </Panel>
      </div>
    );
  }

  const advisorNameById = new Map((advisorsRes.data ?? []).map((a) => [a.id, a.name]));
  const executiveNameById = new Map((executivesRes.data ?? []).map((e) => [e.id, e.name]));
  const branchNameById = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));

  const rows: CommissionRow[] = (commissionsRes.data ?? []).map((c) => {
    const isExecutive = c.executive_id !== null;
    const beneficiaryName = isExecutive
      ? (executiveNameById.get(c.executive_id!) ?? "—")
      : (advisorNameById.get(c.advisor_id!) ?? "—");
    return {
      id: c.id,
      beneficiaryName,
      isExecutive,
      branchName: branchNameById.get(c.branch_id) ?? "—",
      baseAmount: Number(c.base_amount),
      commissionRate: Number(c.commission_rate),
      commissionAmount: Number(c.commission_amount),
      status: c.status,
    };
  });

  const totalPendente = rows
    .filter((r) => r.status === "pending")
    .reduce((sum, r) => sum + r.commissionAmount, 0);
  const totalPago = rows
    .filter((r) => r.status === "paid")
    .reduce((sum, r) => sum + r.commissionAmount, 0);
  const totalGeral = rows.reduce((sum, r) => sum + r.commissionAmount, 0);

  const statItems = [
    { value: currency.format(totalPendente), label: "Total pendente" },
    { value: currency.format(totalPago), label: "Total pago" },
    { value: currency.format(totalGeral), label: "Total geral", accent: true },
  ];

  const columns: DataTableColumn<CommissionRow>[] = [
    { key: "beneficiary", header: "Beneficiário", render: (r) => r.beneficiaryName },
    {
      key: "tipo",
      header: "Tipo",
      render: (r) => <Chip>{r.isExecutive ? "Executivo" : "Assessor"}</Chip>,
    },
    { key: "branch", header: "Praça", render: (r) => r.branchName },
    {
      key: "base",
      header: "Base",
      align: "right",
      render: (r) => currency.format(r.baseAmount),
    },
    {
      key: "rate",
      header: "Alíquota",
      align: "right",
      render: (r) => percent.format(r.commissionRate),
    },
    {
      key: "amount",
      header: "Valor",
      align: "right",
      render: (r) => currency.format(r.commissionAmount),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => {
        const chip = STATUS_CHIP[r.status] ?? STATUS_CHIP.canceled;
        return <Chip tone={chip.tone}>{chip.label}</Chip>;
      },
    },
    {
      key: "acao",
      header: "Ação",
      align: "right",
      render: (r) => (isAdmin && r.status === "pending" ? <PayButton id={r.id} /> : null),
    },
  ];

  return (
    <div className="p-6 flex flex-col gap-4">
      <StatRow items={statItems} />
      <Panel
        title="Comissões"
        actions={isAdmin ? <GenerateButton periodStart={periodStart} /> : undefined}
      >
        {monthSelector}
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyMessage="Nenhuma comissão neste mês"
        />
      </Panel>
    </div>
  );
}
