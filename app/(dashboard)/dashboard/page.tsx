import { createServerSupabase } from "@/lib/supabase/server";
import { buildDashboardKpis } from "@/lib/formulas/dashboard";
import { monthCaptation, rankBy, type InvestorLike, type ContributionLike } from "@/lib/formulas/crm";
import type { MonthlyGoal } from "@/lib/formulas/goals";
import { StatRow } from "@/components/ui/stat-row";
import { Panel } from "@/components/ui/panel";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { SemaforoChip } from "@/components/ui/semaforo-chip";
import { Chip } from "@/components/ui/chip";
import { computeSemaforo } from "@/lib/data/semaforo-status";
import { weeklyStreakByBranch } from "@/lib/data/weekly-streak";
import {
  realizedAccumulated,
  expectedAccumulated,
  attainmentPct,
  type ContribAttr,
} from "@/lib/formulas/metas";
import { concentration, executiveAlerts, advisorAlerts } from "@/lib/formulas/performance";
import type { OppLike } from "@/lib/formulas/forecast";
import type { Semaforo } from "@/lib/formulas/semaforo";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const monthFmt = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit" });
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const multiplier = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatCoverage(c: number | null): string {
  return c === null ? "—" : `${multiplier.format(c)}x`;
}

type AlertRow = {
  id: string;
  name: string;
  pct: number | null;
  coverage: number | null;
  status: Semaforo;
};

function firstDayOfMonth(ref: Date): string {
  const year = ref.getFullYear();
  const month = String(ref.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}-01`;
}

function monthKey(ref: Date): string {
  return `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, "0")}`;
}

export default async function DashboardPage() {
  const supabase = await createServerSupabase();
  const ref = new Date();
  const periodStart = firstDayOfMonth(ref);

  const [
    branchesRes,
    executivesRes,
    advisorsRes,
    goalsRes,
    investorsRes,
    contributionsRes,
    allGoalsRes,
    openOppsRes,
    advisorGoalsRes,
  ] = await Promise.all([
    supabase.from("branches").select("id,name,status,executive_id"),
    supabase.from("executives").select("id,name,status"),
    supabase.from("advisors").select("id,name,status"),
    supabase
      .from("goals")
      .select("period_start,target_amount,branch_id")
      .eq("period_type", "month")
      .eq("period_start", periodStart)
      .is("executive_id", null)
      .is("advisor_id", null),
    supabase.from("investors").select("branch_id,current_balance,status"),
    supabase
      .from("capital_contributions")
      .select("branch_id,amount,contribution_date,advisor_id"),
    // janela completa de metas por praça (todas as metas mensais da dimensão praça), p/ semáforo
    supabase
      .from("goals")
      .select("branch_id,period_start,target_amount")
      .eq("period_type", "month")
      .is("executive_id", null)
      .is("advisor_id", null)
      .order("period_start"),
    supabase
      .from("opportunities")
      .select("potential_value,stage,status,branch_id,executive_id,advisor_id")
      .eq("status", "open"),
    // metas do mês corrente na dimensão assessor, p/ atingimento dos Alertas de Performance
    supabase
      .from("goals")
      .select("advisor_id,target_amount,period_start")
      .eq("period_type", "month")
      .eq("period_start", periodStart)
      .not("advisor_id", "is", null)
      .is("executive_id", null),
  ]);

  if (branchesRes.error) console.error("dashboard: falha ao buscar praças", branchesRes.error);
  if (executivesRes.error) console.error("dashboard: falha ao buscar executivos", executivesRes.error);
  if (advisorsRes.error) console.error("dashboard: falha ao buscar assessores", advisorsRes.error);
  if (goalsRes.error) console.error("dashboard: falha ao buscar metas", goalsRes.error);
  if (investorsRes.error) console.error("dashboard: falha ao buscar cotistas", investorsRes.error);
  if (contributionsRes.error)
    console.error("dashboard: falha ao buscar aportes", contributionsRes.error);
  if (allGoalsRes.error)
    console.error("dashboard: falha ao buscar metas (semáforo)", allGoalsRes.error);
  if (openOppsRes.error)
    console.error("dashboard: falha ao buscar oportunidades abertas", openOppsRes.error);
  if (advisorGoalsRes.error)
    console.error("dashboard: falha ao buscar metas de assessor", advisorGoalsRes.error);

  const branches = branchesRes.data ?? [];
  const executives = executivesRes.data ?? [];
  const advisors = advisorsRes.data ?? [];
  const goalRows = goalsRes.data ?? [];
  const investorRows = investorsRes.data ?? [];
  const contributionRows = contributionsRes.data ?? [];
  const allGoalRows = allGoalsRes.data ?? [];
  const openOppRows = openOppsRes.data ?? [];
  const advisorGoalRows = advisorGoalsRes.data ?? [];
  const alertsError = Boolean(allGoalsRes.error || openOppsRes.error || contributionsRes.error);
  const performanceAlertsError = Boolean(
    branchesRes.error ||
      executivesRes.error ||
      advisorsRes.error ||
      contributionsRes.error ||
      advisorGoalsRes.error,
  );

  const financialError = Boolean(investorsRes.error || contributionsRes.error);

  const investors: InvestorLike[] = investorRows.map((r) => ({
    currentBalance: Number(r.current_balance),
    status: r.status,
  }));
  const contributions: (ContributionLike & {
    branchId: string | null;
    advisorId: string | null;
  })[] = contributionRows.map((r) => ({
    amount: Number(r.amount),
    contributionDate: r.contribution_date,
    branchId: r.branch_id,
    advisorId: r.advisor_id,
  }));

  const goalsByBranchMap = new Map<string, MonthlyGoal[]>();
  for (const row of goalRows) {
    const list = goalsByBranchMap.get(row.branch_id) ?? [];
    list.push({ periodStart: row.period_start, targetAmount: row.target_amount });
    goalsByBranchMap.set(row.branch_id, list);
  }
  const goalsByBranch = Array.from(goalsByBranchMap.values());

  const kpis = buildDashboardKpis(
    { branches, executives, advisors, goalsByBranch, investors, contributions },
    ref,
  );

  const dateLabel = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" }).format(ref);

  const statItems = [
    { value: currency.format(kpis.aum), label: "AUM Consolidado", accent: true },
    { value: currency.format(kpis.monthCaptation), label: "Captação do Mês", accent: true },
    {
      value: currency.format(kpis.monthlyGoal),
      label: "Meta do Mês",
      accent: true,
      sublabel: kpis.goalPct === null ? "Sem meta definida" : `${kpis.goalPct.toFixed(0)}% da meta`,
    },
    { value: String(kpis.investors), label: "Cotistas Integralizados" },
    { value: currency.format(kpis.avgTicket), label: "Ticket Médio", accent: true },
    { value: String(kpis.activeExecutives), label: "Executivos Ativos" },
    { value: String(kpis.activeAdvisors), label: "Assessores Ativos" },
  ];

  // Evolução da Captação: últimos 12 meses terminando no mês corrente. A coluna
  // acumulada é CAPTAÇÃO acumulada = soma corrida de todos os aportes com mês-chave
  // <= mês da linha (ignora resgates e rentabilidade reinvestida). Isto NÃO é AUM:
  // o AUM real (com rentabilidade reinvestida pelos cotistas, desde o M8) vive em
  // /financial. Não renomear esta coluna para "AUM" de novo — os dois números não
  // batem por definição.
  const captationEvolution: { label: string; captation: number; cumulativeCaptation: number }[] =
    [];
  if (contributions.length > 0) {
    const months: { key: string; date: Date }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(ref.getFullYear(), ref.getMonth() - i, 1);
      months.push({ key: monthKey(d), date: d });
    }
    for (const { key, date } of months) {
      const captation = monthCaptation(contributions, date);
      // soma corrida: todo aporte com mês-chave <= mês da linha
      const cumulativeCaptation = contributions
        .filter((c) => c.contributionDate.slice(0, 7) <= key)
        .reduce((sum, c) => sum + c.amount, 0);
      captationEvolution.push({ label: monthFmt.format(date), captation, cumulativeCaptation });
    }
  }
  const maxCaptation = Math.max(0, ...captationEvolution.map((m) => m.captation));

  // Captação por Praça (mês corrente)
  const branchNameById = new Map(branches.map((b) => [b.id, b.name]));
  const monthContributions = contributions.filter(
    (c) => c.contributionDate.slice(0, 7) === monthKey(ref),
  );
  const branchRanking = rankBy(
    monthContributions,
    (c) => c.branchId,
    (c) => c.amount,
  ).map((r) => ({ key: r.key, name: branchNameById.get(r.key) ?? r.key, total: r.total }));

  // Ranking de Executivos: atribuição via executivo da praça, acumulado (todo o histórico)
  const executiveByBranch = new Map(branches.map((b) => [b.id, b.executive_id]));
  const executiveNameById = new Map(executives.map((e) => [e.id, e.name]));
  const executiveRanking = rankBy(
    contributions,
    (c) => (c.branchId ? executiveByBranch.get(c.branchId) : null),
    (c) => c.amount,
  )
    .map((r) => ({ key: r.key, name: executiveNameById.get(r.key) ?? r.key, total: r.total }))
    .slice(0, 5);

  // Ranking de Praças: captação acumulada (todo o histórico) por praça, top 5.
  const branchRankingAccumulated = rankBy(
    contributions,
    (c) => c.branchId,
    (c) => c.amount,
  )
    .map((r) => ({ key: r.key, name: branchNameById.get(r.key) ?? r.key, total: r.total }))
    .slice(0, 5);

  // Ranking de Assessores: aportes atribuídos a assessor (advisor_id na contribution), top 5.
  const advisorNameById = new Map(advisors.map((a) => [a.id, a.name]));
  const advisorRanking = rankBy(
    contributions,
    (c) => c.advisorId,
    (c) => c.amount,
  )
    .map((r) => ({ key: r.key, name: advisorNameById.get(r.key) ?? r.key, total: r.total }))
    .slice(0, 5);

  // Alertas Críticos: semáforo por praça (metas exec/adv null + aportes + pipeline aberto da praça)
  const goalsByBranchForSemaforo = new Map<string, { periodStart: string; targetAmount: number }[]>();
  for (const row of allGoalRows) {
    const list = goalsByBranchForSemaforo.get(row.branch_id) ?? [];
    list.push({ periodStart: row.period_start, targetAmount: Number(row.target_amount) });
    goalsByBranchForSemaforo.set(row.branch_id, list);
  }
  const contribsByBranch = new Map<string, ContribAttr[]>();
  for (const c of contributionRows) {
    const list = contribsByBranch.get(c.branch_id) ?? [];
    list.push({
      amount: Number(c.amount),
      contributionDate: c.contribution_date,
      branchId: c.branch_id,
      executiveId: null,
      advisorId: null,
    });
    contribsByBranch.set(c.branch_id, list);
  }
  const oppsByBranch = new Map<string, OppLike[]>();
  for (const o of openOppRows) {
    const list = oppsByBranch.get(o.branch_id) ?? [];
    list.push({
      potentialValue: Number(o.potential_value),
      stage: o.stage,
      status: o.status,
      branchId: o.branch_id,
      executiveId: o.executive_id,
      advisorId: o.advisor_id,
    });
    oppsByBranch.set(o.branch_id, list);
  }

  const streaks = await weeklyStreakByBranch(
    supabase,
    branches.map((b) => b.id),
  );

  const alertRows: AlertRow[] = alertsError
    ? []
    : branches
        .map((b) => {
          const result = computeSemaforo({
            monthlyTargets: goalsByBranchForSemaforo.get(b.id) ?? [],
            contribs: contribsByBranch.get(b.id) ?? [],
            opps: oppsByBranch.get(b.id) ?? [],
            ref,
            weeklyBelowStreak: streaks.get(b.id) ?? 0,
          });
          return {
            id: b.id,
            name: b.name,
            pct: result.attainmentPct,
            coverage: result.coverage,
            status: result.status,
          };
        })
        .filter((r) => r.status !== "green");

  const alertColumns: DataTableColumn<AlertRow>[] = [
    { key: "name", header: "Praça" },
    {
      key: "pct",
      header: "Atingimento %",
      align: "right",
      render: (r) => (r.pct === null ? "—" : percent.format(r.pct)),
    },
    {
      key: "coverage",
      header: "Cobertura",
      align: "right",
      render: (r) => formatCoverage(r.coverage),
    },
    { key: "status", header: "Semáforo", render: (r) => <SemaforoChip status={r.status} /> },
  ];

  // Alertas de Performance: concentração por executivo (aportes da praça, todo
  // o histórico — mesma semântica de executives/[id]) e desempenho do
  // assessor no mês (atingimento + integralizações — mesma semântica de
  // advisors/[id]). Uma linha por (pessoa, alerta).
  type PerformanceAlertRow = {
    rowKey: string;
    name: string;
    tipo: "Executivo" | "Assessor";
    alert: string;
  };

  const branchByExecutiveId = new Map(
    branches.filter((b) => b.executive_id).map((b) => [b.executive_id as string, b]),
  );

  const advisorGoalsByAdvisor = new Map<string, MonthlyGoal[]>();
  for (const row of advisorGoalRows) {
    if (!row.advisor_id) continue;
    const list = advisorGoalsByAdvisor.get(row.advisor_id) ?? [];
    list.push({ periodStart: row.period_start, targetAmount: Number(row.target_amount) });
    advisorGoalsByAdvisor.set(row.advisor_id, list);
  }

  const executivePerformanceRows: PerformanceAlertRow[] = executives.flatMap((exec) => {
    const branch = branchByExecutiveId.get(exec.id);
    if (!branch) return [];
    const branchContribs = contributions.filter((c) => c.branchId === branch.id);
    const branchTotal = branchContribs.reduce((sum, c) => sum + c.amount, 0);
    const execOwn = branchContribs
      .filter((c) => c.advisorId === null)
      .reduce((sum, c) => sum + c.amount, 0);
    const conc = concentration(execOwn, branchTotal);
    return executiveAlerts({ concentration: conc }).map((alert, i) => ({
      rowKey: `${exec.id}-${i}`,
      name: exec.name,
      tipo: "Executivo" as const,
      alert,
    }));
  });

  const advisorPerformanceRows: PerformanceAlertRow[] = advisors.flatMap((adv) => {
    const monthContribs: ContribAttr[] = contributions
      .filter((c) => c.advisorId === adv.id && c.contributionDate.slice(0, 7) === monthKey(ref))
      .map((c) => ({
        amount: c.amount,
        contributionDate: c.contributionDate,
        branchId: c.branchId ?? "",
        executiveId: null,
        advisorId: c.advisorId,
      }));
    const integralizations = monthContribs.length;
    const realized = realizedAccumulated(monthContribs, monthKey(ref), monthKey(ref));
    const expected = expectedAccumulated(advisorGoalsByAdvisor.get(adv.id) ?? [], ref);
    const pct = attainmentPct(realized, expected);
    return advisorAlerts({ attainmentPct: pct, integralizationsThisMonth: integralizations }).map(
      (alert, i) => ({
        rowKey: `${adv.id}-${i}`,
        name: adv.name,
        tipo: "Assessor" as const,
        alert,
      }),
    );
  });

  const performanceAlertRows: PerformanceAlertRow[] = performanceAlertsError
    ? []
    : [...executivePerformanceRows, ...advisorPerformanceRows];

  const performanceAlertColumns: DataTableColumn<PerformanceAlertRow>[] = [
    { key: "name", header: "Pessoa" },
    { key: "tipo", header: "Tipo", render: (r) => <Chip>{r.tipo}</Chip> },
    { key: "alert", header: "Alerta" },
  ];

  const branchRankingColumns: DataTableColumn<{ key: string; name: string; total: number }>[] = [
    { key: "name", header: "Praça" },
    { key: "total", header: "Captação", align: "right", render: (r) => currency.format(r.total) },
  ];
  const executiveRankingColumns: DataTableColumn<{ key: string; name: string; total: number }>[] = [
    { key: "name", header: "Executivo" },
    { key: "total", header: "Captação", align: "right", render: (r) => currency.format(r.total) },
  ];
  const advisorRankingColumns: DataTableColumn<{ key: string; name: string; total: number }>[] = [
    { key: "name", header: "Assessor" },
    { key: "total", header: "Captação", align: "right", render: (r) => currency.format(r.total) },
  ];

  return (
    <div className="flex flex-col min-h-full">
      <div className="px-6 pt-6">
        <PageHeader
          title="Visão Geral"
          description="Indicadores consolidados de captação, AUM e metas do grupo em todas as praças."
          actions={<span className="text-[13px] text-[var(--text-secondary)]">{dateLabel}</span>}
        />
      </div>

      <div className="p-6 pb-0">
        <StatRow items={statItems} />
      </div>

      {kpis.activeBranches === 0 ? (
        <div className="px-6 pt-6">
          <Panel>
            <EmptyState
              title="Nenhuma praça cadastrada"
              description="Cadastre praças no módulo Cidades."
            />
          </Panel>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 p-6">
        <Panel title="Evolução da Captação">
          {financialError ? (
            <EmptyState title="Erro ao carregar dados" />
          ) : captationEvolution.length === 0 ? (
            <EmptyState title="Sem captação registrada" />
          ) : (
            <div className="flex flex-col gap-2">
              {captationEvolution.map((m) => {
                const pct = maxCaptation > 0 ? (m.captation / maxCaptation) * 100 : 0;
                return (
                  <div key={m.label} className="flex items-center gap-3 text-[12px]">
                    <span className="w-14 shrink-0 text-[var(--text-secondary)]">
                      {m.label}
                    </span>
                    <div className="flex-1 bg-[var(--bg-app)]">
                      <div
                        style={{ width: `${pct}%`, height: "8px", background: "var(--accent)" }}
                      />
                    </div>
                    <span className="w-28 shrink-0 text-right text-[var(--text)]">
                      {currency.format(m.captation)}
                    </span>
                    <span className="w-28 shrink-0 text-right text-[var(--text-secondary)]">
                      {currency.format(m.cumulativeCaptation)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
        <Panel title="Captação por Praça">
          {financialError ? (
            <EmptyState title="Erro ao carregar dados" />
          ) : branchRanking.length === 0 ? (
            <EmptyState title="Sem captação no mês" />
          ) : (
            <DataTable columns={branchRankingColumns} rows={branchRanking} rowKey={(r) => r.key} />
          )}
        </Panel>
        <Panel title="Ranking de Praças">
          {financialError ? (
            <EmptyState title="Erro ao carregar dados" />
          ) : branchRankingAccumulated.length === 0 ? (
            <EmptyState title="Sem captação registrada" />
          ) : (
            <DataTable
              columns={branchRankingColumns}
              rows={branchRankingAccumulated}
              rowKey={(r) => r.key}
            />
          )}
        </Panel>
        <Panel title="Ranking de Executivos">
          {financialError ? (
            <EmptyState title="Erro ao carregar dados" />
          ) : executiveRanking.length === 0 ? (
            <EmptyState title="Sem captação registrada" />
          ) : (
            <DataTable
              columns={executiveRankingColumns}
              rows={executiveRanking}
              rowKey={(r) => r.key}
            />
          )}
        </Panel>
        <Panel title="Ranking de Assessores">
          {financialError ? (
            <EmptyState title="Erro ao carregar dados" />
          ) : advisorRanking.length === 0 ? (
            <EmptyState title="Sem captação atribuída a assessor" />
          ) : (
            <DataTable
              columns={advisorRankingColumns}
              rows={advisorRanking}
              rowKey={(r) => r.key}
            />
          )}
        </Panel>
        <Panel title="Alertas Críticos">
          {alertsError ? (
            <EmptyState title="Erro ao carregar dados" />
          ) : alertRows.length === 0 ? (
            <EmptyState title="Nenhum alerta — tudo no ritmo" />
          ) : (
            <DataTable columns={alertColumns} rows={alertRows} rowKey={(r) => r.id} />
          )}
        </Panel>
        <Panel title="Alertas de Performance">
          {performanceAlertsError ? (
            <EmptyState title="Erro ao carregar dados" />
          ) : performanceAlertRows.length === 0 ? (
            <EmptyState title="Nenhum alerta de performance" />
          ) : (
            <DataTable
              columns={performanceAlertColumns}
              rows={performanceAlertRows}
              rowKey={(r) => r.rowKey}
            />
          )}
        </Panel>
      </div>
    </div>
  );
}
