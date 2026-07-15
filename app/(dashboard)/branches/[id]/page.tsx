import Link from "next/link";
import { notFound } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { accumulatedTarget, currentMonthTarget, type MonthlyGoal } from "@/lib/formulas/goals";
import { monthLabels } from "@/lib/formulas/branch-goals";
import { aumTotal, avgTicket, type InvestorLike } from "@/lib/formulas/crm";
import { formatDateBR } from "@/lib/format";
import { Panel } from "@/components/ui/panel";
import { Chip } from "@/components/ui/chip";
import { StatRow } from "@/components/ui/stat-row";
import { EmptyState } from "@/components/ui/empty-state";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { SemaforoChip } from "@/components/ui/semaforo-chip";
import { computeSemaforo } from "@/lib/data/semaforo-status";
import { weeklyStreakByBranch } from "@/lib/data/weekly-streak";
import type { ContribAttr } from "@/lib/formulas/metas";
import type { OppLike } from "@/lib/formulas/forecast";
import { BRANCH_STATUS_LABELS, BRANCH_STATUS_TONES } from "../status";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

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
type InvestorRow = { id: string; full_name: string; current_balance: number; status: string };

const INVESTOR_STATUS_LABELS: Record<string, string> = {
  active: "Ativo",
  redeemed: "Resgatado",
  inactive: "Inativo",
};

const INVESTOR_STATUS_TONES: Record<string, "neutral" | "success" | "warning" | "danger"> = {
  active: "success",
  redeemed: "neutral",
  inactive: "warning",
};

type Props = {
  params: Promise<{ id: string }>;
};

export default async function BranchPage({ params }: Props) {
  const { id } = await params;
  const supabase = await createServerSupabase();

  const branchRes = await supabase
    .from("branches")
    .select("id,name,state,tier,status,start_date,executive_id")
    .eq("id", id)
    .single();

  if (branchRes.error || !branchRes.data) notFound();
  const branch = branchRes.data;

  const [goalsRes, advisorsRes, investorsRes, contributionsRes, openOppsRes] = await Promise.all([
    supabase
      .from("goals")
      .select("period_start,target_amount,realized_amount")
      .eq("branch_id", id)
      .eq("period_type", "month")
      .is("executive_id", null)
      .is("advisor_id", null)
      .order("period_start")
      .limit(24),
    supabase.from("advisors").select("id,name,status").eq("branch_id", id).order("name"),
    supabase
      .from("investors")
      .select("id,full_name,current_balance,status")
      .eq("branch_id", id)
      .order("full_name"),
    supabase.from("capital_contributions").select("amount,contribution_date").eq("branch_id", id),
    supabase
      .from("opportunities")
      .select("potential_value,stage,status,branch_id,executive_id,advisor_id")
      .eq("branch_id", id)
      .eq("status", "open"),
  ]);

  if (goalsRes.error) console.error("branch: falha ao buscar metas", goalsRes.error);
  if (advisorsRes.error) console.error("branch: falha ao buscar assessores", advisorsRes.error);
  if (investorsRes.error) console.error("branch: falha ao buscar cotistas", investorsRes.error);
  if (contributionsRes.error)
    console.error("branch: falha ao buscar aportes", contributionsRes.error);
  if (openOppsRes.error)
    console.error("branch: falha ao buscar oportunidades abertas", openOppsRes.error);

  const goals: GoalRow[] = goalsRes.data ?? [];
  const advisors: AdvisorRow[] = advisorsRes.data ?? [];
  const investorRows: InvestorRow[] = investorsRes.data ?? [];
  const contributionRows = contributionsRes.data ?? [];
  const openOppRows = openOppsRes.data ?? [];
  const financialError = Boolean(investorsRes.error || contributionsRes.error);

  const investors: InvestorLike[] = investorRows.map((r) => ({
    currentBalance: Number(r.current_balance),
    status: r.status,
  }));
  const aum = aumTotal(investors);
  const ticket = avgTicket(investors);
  const accumulatedCaptation = contributionRows.reduce((sum, c) => sum + Number(c.amount), 0);

  let executive: { id: string; name: string; status: string } | null = null;
  if (branch.executive_id) {
    const executiveRes = await supabase
      .from("executives")
      .select("id,name,status")
      .eq("id", branch.executive_id)
      .single();
    executive = executiveRes.data ?? null;
  }

  const monthlyGoals: MonthlyGoal[] = goals.map((g) => ({
    periodStart: g.period_start,
    targetAmount: g.target_amount,
  }));

  const monthLabelSource = branch.start_date ?? goals[0]?.period_start ?? null;
  const labels = monthLabelSource ? monthLabels(monthLabelSource) : [];

  const targets = goals.map((g) => g.target_amount);

  const activeAdvisors = advisors.filter((a) => a.status !== "dismissed").length;
  const ref = new Date();
  const monthlyTarget = currentMonthTarget(monthlyGoals, ref);

  const branchContribs: ContribAttr[] = contributionRows.map((c) => ({
    amount: Number(c.amount),
    contributionDate: c.contribution_date,
    branchId: id,
    executiveId: null,
    advisorId: null,
  }));
  const branchOpenOpps: OppLike[] = openOppRows.map((o) => ({
    potentialValue: Number(o.potential_value),
    stage: o.stage,
    status: o.status,
    branchId: o.branch_id,
    executiveId: o.executive_id,
    advisorId: o.advisor_id,
  }));
  const branchStreaks = await weeklyStreakByBranch(supabase, [id]);
  const branchSemaforo = computeSemaforo({
    monthlyTargets: monthlyGoals.map((g) => ({
      periodStart: g.periodStart,
      targetAmount: Number(g.targetAmount),
    })),
    contribs: branchContribs,
    opps: branchOpenOpps,
    ref,
    weeklyBelowStreak: branchStreaks.get(id) ?? 0,
  }).status;

  const statItems = [
    { value: currency.format(monthlyTarget), label: "Meta do Mês", accent: true },
    { value: currency.format(aum), label: "AUM" },
    { value: currency.format(accumulatedCaptation), label: "Captação Acumulada", accent: true },
    { value: currency.format(ticket), label: "Ticket Médio" },
    { value: "—", label: "Concentração no Executivo" },
    { value: String(activeAdvisors), label: "Assessores Ativos" },
  ];

  const goalColumns: DataTableColumn<GoalRow & { month: string }>[] = [
    { key: "month", header: "Mês" },
    {
      key: "target_amount",
      header: "Meta",
      align: "right",
      render: (r) => currency.format(r.target_amount),
    },
    {
      key: "realized_amount",
      header: "Realizado",
      align: "right",
      render: (r) => currency.format(r.realized_amount),
    },
    {
      key: "pct",
      header: "%",
      align: "right",
      render: (r) =>
        r.target_amount > 0 ? `${((r.realized_amount / r.target_amount) * 100).toFixed(0)}%` : "—",
    },
  ];

  const goalRows = goals.map((g, i) => ({ ...g, month: labels[i] ?? g.period_start }));

  const advisorColumns: DataTableColumn<AdvisorRow>[] = [
    { key: "name", header: "Nome" },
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

  const investorColumns: DataTableColumn<InvestorRow>[] = [
    { key: "full_name", header: "Nome" },
    {
      key: "current_balance",
      header: "Saldo",
      align: "right",
      render: (i) => currency.format(Number(i.current_balance)),
    },
    {
      key: "status",
      header: "Status",
      render: (i) => (
        <Chip tone={INVESTOR_STATUS_TONES[i.status] ?? "neutral"}>
          {INVESTOR_STATUS_LABELS[i.status] ?? i.status}
        </Chip>
      ),
    },
  ];

  return (
    <div className="flex flex-col min-h-full">
      <header className="shrink-0 flex items-center justify-between px-6 py-5 bg-[var(--bg-surface)] border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[24px] font-bold text-[var(--text)]">{branch.name}</h1>
            <Chip tone="neutral">Tier {branch.tier}</Chip>
            <Chip tone={BRANCH_STATUS_TONES[branch.status] ?? "neutral"}>
              {BRANCH_STATUS_LABELS[branch.status] ?? branch.status}
            </Chip>
            <SemaforoChip status={branchSemaforo} />
          </div>
          <p className="text-[12px] text-[var(--text-secondary)] mt-1">
            Início: {formatDateBR(branch.start_date)}
          </p>
        </div>
        <Link href="/branches" className={BACK_LINK_CLASS}>
          Voltar
        </Link>
      </header>

      <div className="p-6 flex flex-col gap-6">
        <StatRow items={statItems} />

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

          <Panel title="Equipe local">
            <div className="flex flex-col gap-5">
              <div>
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] mb-2">
                  Executivo responsável
                </h3>
                {executive ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] text-[var(--text)]">{executive.name}</span>
                    <Chip tone={EXECUTIVE_STATUS_TONES[executive.status] ?? "neutral"}>
                      {EXECUTIVE_STATUS_LABELS[executive.status] ?? executive.status}
                    </Chip>
                  </div>
                ) : (
                  <EmptyState title="Sem executivo vinculado" />
                )}
              </div>

              <div>
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] mb-2">
                  Assessores
                </h3>
                <DataTable
                  columns={advisorColumns}
                  rows={advisors}
                  rowKey={(a) => a.id}
                  emptyMessage="Nenhum assessor vinculado"
                />
              </div>
            </div>
          </Panel>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <Panel title="Pipeline">
            <EmptyState title="Disponível a partir do M3" />
          </Panel>
          <Panel title="Cotistas">
            {financialError ? (
              <EmptyState title="Erro ao carregar dados" />
            ) : investorRows.length === 0 ? (
              <EmptyState title="Nenhum cotista integralizado" />
            ) : (
              <DataTable columns={investorColumns} rows={investorRows} rowKey={(i) => i.id} />
            )}
          </Panel>
          <Panel title="Alertas">
            <EmptyState title="Disponível a partir do M3" />
          </Panel>
          <Panel title="Governança">
            <EmptyState title="Disponível a partir do M5" />
          </Panel>
          <Panel title="Pendências">
            <EmptyState title="Disponível a partir do M5" />
          </Panel>
        </div>
      </div>
    </div>
  );
}
