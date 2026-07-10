import Link from "next/link";
import { notFound } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { accumulatedTarget, currentMonthTarget, type MonthlyGoal } from "@/lib/formulas/goals";
import { monthLabels } from "@/lib/formulas/branch-goals";
import { aumTotal, type InvestorLike } from "@/lib/formulas/crm";
import {
  realizedAccumulated,
  expectedAccumulated,
  attainmentPct,
  type ContribAttr,
} from "@/lib/formulas/metas";
import { concentration, executiveAlerts } from "@/lib/formulas/performance";
import { executiveFeeRate, commissionAmount } from "@/lib/formulas/commissions";
import type { OppLike } from "@/lib/formulas/forecast";
import { formatDateBR } from "@/lib/format";
import { Panel } from "@/components/ui/panel";
import { Chip } from "@/components/ui/chip";
import { StatRow } from "@/components/ui/stat-row";
import { EmptyState } from "@/components/ui/empty-state";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { SemaforoChip } from "@/components/ui/semaforo-chip";
import { computeSemaforo } from "@/lib/data/semaforo-status";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const EXECUTIVE_STATUS_LABELS: Record<string, string> = {
  hiring: "Contratação",
  active: "Ativo",
  attention: "Atenção",
  replacement: "Substituição",
  dismissed: "Desligado",
};

const EXECUTIVE_STATUS_TONES: Record<string, "neutral" | "success" | "warning" | "danger"> = {
  hiring: "neutral",
  active: "success",
  attention: "warning",
  replacement: "warning",
  dismissed: "danger",
};

const ADVISOR_STATUS_LABELS: Record<string, string> = {
  active: "Ativo",
  attention: "Atenção",
  dismissed: "Desligado",
};

const ADVISOR_STATUS_TONES: Record<string, "neutral" | "success" | "warning" | "danger"> = {
  active: "success",
  attention: "warning",
  dismissed: "danger",
};

const BACK_LINK_CLASS =
  "inline-flex items-center gap-2 font-medium h-8 px-3 text-[14px] bg-[var(--bg-surface)] text-[var(--text)] border border-[var(--border-strong)] hover:bg-[var(--bg-control)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

type GoalRow = { period_start: string; target_amount: number; realized_amount: number };
type AdvisorRow = { id: string; name: string; status: string };
type InvestorRow = { current_balance: number; status: string };
type ContribRow = {
  amount: number;
  contribution_date: string;
  branch_id: string;
  executive_id: string | null;
  advisor_id: string | null;
};
type OppRow = {
  potential_value: number;
  stage: string;
  status: string;
  branch_id: string;
  executive_id: string | null;
  advisor_id: string | null;
};

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

type Props = {
  params: Promise<{ id: string }>;
};

export default async function ExecutivePage({ params }: Props) {
  const { id } = await params;
  const supabase = await createServerSupabase();

  const executiveRes = await supabase
    .from("executives")
    .select(
      "id,name,status,start_date,management_fee_rate,commission_rate,branch_id,branches!executives_branch_id_fkey(name)",
    )
    .eq("id", id)
    .single();

  if (executiveRes.error || !executiveRes.data) notFound();
  const executive = executiveRes.data;
  const branch = executive.branches as unknown as { name: string } | null;

  const [goalsRes, advisorsRes, investorsRes, contribsRes, openOppsRes] = await Promise.all([
    supabase
      .from("goals")
      .select("period_start,target_amount,realized_amount")
      .eq("executive_id", id)
      .is("advisor_id", null)
      .eq("period_type", "month")
      .order("period_start")
      .limit(24),
    supabase.from("advisors").select("id,name,status").eq("executive_id", id).order("name"),
    supabase.from("investors").select("current_balance,status").eq("branch_id", executive.branch_id),
    supabase
      .from("capital_contributions")
      .select("amount,contribution_date,branch_id,executive_id,advisor_id")
      .eq("branch_id", executive.branch_id),
    supabase
      .from("opportunities")
      .select("potential_value,stage,status,branch_id,executive_id,advisor_id")
      .eq("executive_id", id)
      .eq("status", "open"),
  ]);

  if (goalsRes.error) console.error("executive: falha ao buscar metas", goalsRes.error);
  if (advisorsRes.error) console.error("executive: falha ao buscar assessores", advisorsRes.error);
  if (investorsRes.error) console.error("executive: falha ao buscar cotistas", investorsRes.error);
  if (contribsRes.error) console.error("executive: falha ao buscar aportes", contribsRes.error);
  if (openOppsRes.error)
    console.error("executive: falha ao buscar oportunidades abertas", openOppsRes.error);

  const goals: GoalRow[] = goalsRes.data ?? [];
  const advisors: AdvisorRow[] = advisorsRes.data ?? [];
  const investorRows: InvestorRow[] = investorsRes.data ?? [];
  const branchContribRows: ContribRow[] = contribsRes.data ?? [];
  const openOppRows: OppRow[] = openOppsRes.data ?? [];
  const financialError = Boolean(investorsRes.error || contribsRes.error);

  const investors: InvestorLike[] = investorRows.map((r) => ({
    currentBalance: Number(r.current_balance),
    status: r.status,
  }));
  const aum = aumTotal(investors);

  // aportes da praça inteira (todos executivos/assessores) — base tanto da
  // captação própria do executivo quanto do total da praça (concentração).
  const branchContribs: ContribAttr[] = branchContribRows.map((c) => ({
    amount: Number(c.amount),
    contributionDate: c.contribution_date,
    branchId: c.branch_id,
    executiveId: c.executive_id,
    advisorId: c.advisor_id,
  }));
  const execContribs = branchContribs.filter((c) => c.executiveId === id);
  const ownCaptation = execContribs
    .filter((c) => c.advisorId === null)
    .reduce((sum, c) => sum + c.amount, 0);
  const branchCaptation = branchContribs.reduce((sum, c) => sum + c.amount, 0);
  const concentracao = concentration(ownCaptation, branchCaptation);

  const openOpps: OppLike[] = openOppRows.map((o) => ({
    potentialValue: Number(o.potential_value),
    stage: o.stage,
    status: o.status,
    branchId: o.branch_id,
    executiveId: o.executive_id,
    advisorId: o.advisor_id,
  }));

  const monthlyGoals: MonthlyGoal[] = goals.map((g) => ({
    periodStart: g.period_start,
    targetAmount: Number(g.target_amount),
  }));

  // Mês corrente como período de referência, derivado do Date via constructor
  // numérico (nunca `new Date(string)`) — mesmo padrão de /comissoes.
  const ref = new Date();
  const monthKey = `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}`;
  const periodStart = `${monthKey}-01`;

  // Mesma matemática de generateMonthlyCommissions (lib/data/commissions.ts):
  // base = AUM da praça, atingimento via meta do mês do executivo, fee via
  // executiveFeeRate, comissão via commissionAmount — só que ponto-no-tempo
  // (ref = hoje, não o fim do mês), para refletir o mês em andamento.
  const currentMonthGoals = monthlyGoals.filter((g) => g.periodStart === periodStart);
  const realizadoDoMes = realizedAccumulated(execContribs, monthKey, monthKey);
  const expected = expectedAccumulated(currentMonthGoals, ref);
  const atingimento = attainmentPct(realizadoDoMes, expected);
  const feeAplicavel = executiveFeeRate(atingimento);
  const comissaoDoMes = commissionAmount(aum, feeAplicavel);
  const metaDoMes = currentMonthTarget(monthlyGoals, ref);

  const executiveSemaforo = computeSemaforo({
    monthlyTargets: monthlyGoals,
    contribs: execContribs,
    opps: openOpps,
    ref,
  }).status;

  const alerts = executiveAlerts({ concentration: concentracao });

  const statItems = [
    { value: currency.format(aum), label: "AUM da Praça" },
    { value: currency.format(ownCaptation), label: "Captação Própria" },
    { value: percent.format(concentracao), label: "Concentração" },
    { value: String(advisors.length), label: "Nº Assessores" },
    { value: currency.format(metaDoMes), label: "Meta do Mês" },
    { value: currency.format(realizadoDoMes), label: "Realizado do Mês" },
    {
      value: atingimento === null ? "—" : percent.format(atingimento),
      label: "Atingimento",
    },
    { value: percent.format(feeAplicavel), label: "Fee Aplicável" },
    { value: currency.format(comissaoDoMes), label: "Comissão do Mês", accent: true },
  ];

  const monthLabelSource = executive.start_date ?? goals[0]?.period_start ?? null;
  const labels = monthLabelSource ? monthLabels(monthLabelSource) : [];
  const targets = goals.map((g) => Number(g.target_amount));

  const goalColumns: DataTableColumn<GoalRow & { month: string }>[] = [
    { key: "month", header: "Mês" },
    {
      key: "target_amount",
      header: "Meta",
      align: "right",
      render: (r) => currency.format(Number(r.target_amount)),
    },
    {
      key: "realized_amount",
      header: "Realizado",
      align: "right",
      render: (r) => currency.format(Number(r.realized_amount)),
    },
    {
      key: "pct",
      header: "%",
      align: "right",
      render: (r) =>
        Number(r.target_amount) > 0
          ? `${((Number(r.realized_amount) / Number(r.target_amount)) * 100).toFixed(0)}%`
          : "—",
    },
  ];

  const goalRows = goals.map((g, i) => ({ ...g, month: labels[i] ?? g.period_start }));

  const advisorColumns: DataTableColumn<AdvisorRow>[] = [
    {
      key: "name",
      header: "Nome",
      render: (a) => (
        <Link href={`/advisors/${a.id}`} className="text-[var(--accent)] hover:underline">
          {a.name}
        </Link>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (a) => (
        <Chip tone={ADVISOR_STATUS_TONES[a.status] ?? "neutral"}>
          {ADVISOR_STATUS_LABELS[a.status] ?? a.status}
        </Chip>
      ),
    },
  ];

  return (
    <div className="flex flex-col min-h-full">
      <header className="shrink-0 flex items-center justify-between px-6 py-5 bg-[var(--bg-surface)] border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[24px] font-bold text-[var(--text)]">{executive.name}</h1>
            <Chip tone={EXECUTIVE_STATUS_TONES[executive.status] ?? "neutral"}>
              {EXECUTIVE_STATUS_LABELS[executive.status] ?? executive.status}
            </Chip>
            <SemaforoChip status={executiveSemaforo} />
          </div>
          <p className="text-[12px] text-[var(--text-secondary)] mt-1">
            Praça: {branch?.name ?? "—"} · Início: {formatDateBR(executive.start_date)}
          </p>
        </div>
        <Link href="/executives" className={BACK_LINK_CLASS}>
          Voltar
        </Link>
      </header>

      <div className="p-6 flex flex-col gap-6">
        {financialError ? (
          <EmptyState title="Erro ao carregar dados" />
        ) : (
          <StatRow items={statItems} />
        )}

        <div className="grid lg:grid-cols-2 gap-6">
          <Panel title="Metas × Realizado">
            {goals.length === 0 ? (
              <EmptyState title="Nenhuma meta cadastrada" />
            ) : (
              <>
                <DataTable columns={goalColumns} rows={goalRows} rowKey={(r) => r.period_start} />
                <div className="mt-3 pt-3 border-t border-[var(--border)] flex flex-wrap gap-6 text-[14px] text-[var(--text)]">
                  <div>
                    <span className="text-[var(--text-secondary)]">6m:</span>{" "}
                    {currency.format(accumulatedTarget(targets, 6))}
                  </div>
                  <div>
                    <span className="text-[var(--text-secondary)]">12m:</span>{" "}
                    {currency.format(accumulatedTarget(targets, 12))}
                  </div>
                  <div>
                    <span className="text-[var(--text-secondary)]">18m:</span>{" "}
                    {currency.format(accumulatedTarget(targets, 18))}
                  </div>
                  <div>
                    <span className="text-[var(--text-secondary)]">24m:</span>{" "}
                    {currency.format(accumulatedTarget(targets, 24))}
                  </div>
                </div>
              </>
            )}
          </Panel>

          <Panel title="Assessores vinculados">
            {advisors.length === 0 ? (
              <EmptyState title="Nenhum assessor vinculado" />
            ) : (
              <DataTable columns={advisorColumns} rows={advisors} rowKey={(a) => a.id} />
            )}
          </Panel>
        </div>

        <Panel title="Alertas">
          {alerts.length === 0 ? (
            <EmptyState title="Sem alertas" />
          ) : (
            <ul className="flex flex-col">
              {alerts.map((alert) => (
                <li
                  key={alert}
                  className="text-[14px] text-[var(--text)] py-2 border-b border-[var(--border)] last:border-0"
                >
                  {alert}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
