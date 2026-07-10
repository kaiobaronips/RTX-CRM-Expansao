import Link from "next/link";
import { notFound } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { accumulatedTarget, currentMonthTarget, type MonthlyGoal } from "@/lib/formulas/goals";
import { monthLabels } from "@/lib/formulas/branch-goals";
import { monthCaptation } from "@/lib/formulas/crm";
import {
  realizedAccumulated,
  expectedAccumulated,
  attainmentPct,
  type ContribAttr,
} from "@/lib/formulas/metas";
import { advisorAlerts } from "@/lib/formulas/performance";
import { advisorCommissionRate, commissionAmount } from "@/lib/formulas/commissions";
import type { OppLike } from "@/lib/formulas/forecast";
import { formatDateBR } from "@/lib/format";
import { Panel } from "@/components/ui/panel";
import { Chip } from "@/components/ui/chip";
import { StatRow } from "@/components/ui/stat-row";
import { EmptyState } from "@/components/ui/empty-state";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { SemaforoChip } from "@/components/ui/semaforo-chip";
import { computeSemaforo } from "@/lib/data/semaforo-status";
import { ADVISOR_STATUS_LABELS, ADVISOR_STATUS_TONES } from "../status";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const BACK_LINK_CLASS =
  "inline-flex items-center gap-2 font-medium h-8 px-3 text-[14px] bg-[var(--bg-surface)] text-[var(--text)] border border-[var(--border-strong)] hover:bg-[var(--bg-control)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

type GoalRow = { period_start: string; target_amount: number; realized_amount: number };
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

export default async function AdvisorPage({ params }: Props) {
  const { id } = await params;
  const supabase = await createServerSupabase();

  const advisorRes = await supabase
    .from("advisors")
    .select(
      "id,name,status,onboarding_start_date,commission_rate,branch_id,executive_id,branches!advisors_branch_id_fkey(name)",
    )
    .eq("id", id)
    .single();

  if (advisorRes.error || !advisorRes.data) notFound();
  const advisor = advisorRes.data;
  const branch = advisor.branches as unknown as { name: string } | null;

  const [goalsRes, contribsRes, oppsRes] = await Promise.all([
    supabase
      .from("goals")
      .select("period_start,target_amount,realized_amount")
      .eq("advisor_id", id)
      .is("executive_id", null)
      .eq("period_type", "month")
      .order("period_start")
      .limit(24),
    supabase
      .from("capital_contributions")
      .select("amount,contribution_date,branch_id,executive_id,advisor_id")
      .eq("advisor_id", id),
    supabase
      .from("opportunities")
      .select("potential_value,stage,status,branch_id,executive_id,advisor_id")
      .eq("advisor_id", id)
      .eq("status", "open"),
  ]);

  if (goalsRes.error) console.error("advisor: falha ao buscar metas", goalsRes.error);
  if (contribsRes.error) console.error("advisor: falha ao buscar aportes", contribsRes.error);
  if (oppsRes.error)
    console.error("advisor: falha ao buscar oportunidades abertas", oppsRes.error);

  const goals: GoalRow[] = goalsRes.data ?? [];
  const contribRows: ContribRow[] = contribsRes.data ?? [];
  const openOppRows: OppRow[] = oppsRes.data ?? [];
  // Investors não tem coluna de atribuição a assessor (advisor_id) — não há
  // como filtrar a carteira por assessor. Guarda de dado financeiro fica
  // sobre os aportes, única leitura que alimenta os valores monetários do
  // StatRow.
  const financialError = Boolean(contribsRes.error);

  const contribs: ContribAttr[] = contribRows.map((c) => ({
    amount: Number(c.amount),
    contributionDate: c.contribution_date,
    branchId: c.branch_id,
    executiveId: c.executive_id,
    advisorId: c.advisor_id,
  }));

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
  // numérico (nunca `new Date(string)`) — mesmo padrão de executives/[id].
  const ref = new Date();
  const monthKey = `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}`;
  const periodStart = `${monthKey}-01`;

  // Captação acumulada (todo o histórico do assessor) — também usada como
  // proxy de "carteira", já que investors não tem advisor_id (ver nota acima).
  const captacaoAcumulada = contribs.reduce((sum, c) => sum + c.amount, 0);
  const carteira = captacaoAcumulada;

  // Captação do mês para exibição via monthCaptation (lib/formulas/crm.ts).
  const captacaoDoMes = monthCaptation(
    contribs.map((c) => ({ amount: c.amount, contributionDate: c.contributionDate })),
    ref,
  );

  const integralizacoesDoMes = contribs.filter(
    (c) => c.contributionDate.slice(0, 7) === monthKey,
  ).length;

  const ticketMedio = integralizacoesDoMes === 0 ? 0 : captacaoDoMes / integralizacoesDoMes;

  // Mesma matemática da branch ADVISOR de generateMonthlyCommissions
  // (lib/data/commissions.ts): base = Σ dos aportes do assessor no mês
  // (idêntica a captacaoDoMes, calculada aqui via realizedAccumulated com
  // janela mensal — mesmo filtro `to_char(contribution_date,'YYYY-MM') =
  // monthKey` usado na geração), atingimento via meta do mês do assessor,
  // rate = advisorCommissionRate(atingimento), amount = commissionAmount.
  const currentMonthGoals = monthlyGoals.filter((g) => g.periodStart === periodStart);
  const comissaoBase = realizedAccumulated(contribs, monthKey, monthKey);
  const expected = expectedAccumulated(currentMonthGoals, ref);
  const atingimento = attainmentPct(comissaoBase, expected);
  const rateAplicavel = advisorCommissionRate(atingimento);
  const comissaoAplicavel = commissionAmount(comissaoBase, rateAplicavel);
  const metaDoMes = currentMonthTarget(monthlyGoals, ref);

  const advisorSemaforo = computeSemaforo({
    monthlyTargets: monthlyGoals,
    contribs,
    opps: openOpps,
    ref,
  }).status;

  const alerts = advisorAlerts({
    attainmentPct: atingimento,
    integralizationsThisMonth: integralizacoesDoMes,
  });

  const statItems = [
    { value: currency.format(carteira), label: "Carteira" },
    { value: currency.format(captacaoDoMes), label: "Captação do Mês" },
    { value: currency.format(captacaoAcumulada), label: "Captação Acumulada" },
    { value: currency.format(metaDoMes), label: "Meta do Mês" },
    {
      value: atingimento === null ? "—" : percent.format(atingimento),
      label: "Atingimento",
    },
    { value: currency.format(comissaoAplicavel), label: "Comissão Aplicável", accent: true },
    { value: String(integralizacoesDoMes), label: "Integralizações" },
    { value: currency.format(ticketMedio), label: "Ticket Médio" },
  ];

  const monthLabelSource = advisor.onboarding_start_date ?? goals[0]?.period_start ?? null;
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

  return (
    <div className="flex flex-col min-h-full">
      <header className="shrink-0 flex items-center justify-between px-6 py-5 bg-[var(--bg-surface)] border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[24px] font-bold text-[var(--text)]">{advisor.name}</h1>
            <Chip tone={ADVISOR_STATUS_TONES[advisor.status] ?? "neutral"}>
              {ADVISOR_STATUS_LABELS[advisor.status] ?? advisor.status}
            </Chip>
            <SemaforoChip status={advisorSemaforo} />
          </div>
          <p className="text-[12px] text-[var(--text-secondary)] mt-1">
            Praça: {branch?.name ?? "—"} · Início: {formatDateBR(advisor.onboarding_start_date)}
          </p>
        </div>
        <Link href="/advisors" className={BACK_LINK_CLASS}>
          Voltar
        </Link>
      </header>

      <div className="p-6 flex flex-col gap-6">
        {financialError ? (
          <EmptyState title="Erro ao carregar dados" />
        ) : (
          <StatRow items={statItems} />
        )}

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
