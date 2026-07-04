import { createServerSupabase } from "@/lib/supabase/server";
import { buildDashboardKpis } from "@/lib/formulas/dashboard";
import type { MonthlyGoal } from "@/lib/formulas/goals";
import { StatRow } from "@/components/ui/stat-row";
import { Panel } from "@/components/ui/panel";
import { EmptyState } from "@/components/ui/empty-state";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function firstDayOfMonth(ref: Date): string {
  const year = ref.getFullYear();
  const month = String(ref.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}-01`;
}

export default async function DashboardPage() {
  const supabase = await createServerSupabase();
  const ref = new Date();
  const periodStart = firstDayOfMonth(ref);

  const [branchesRes, executivesRes, advisorsRes, goalsRes] = await Promise.all([
    supabase.from("branches").select("status"),
    supabase.from("executives").select("status"),
    supabase.from("advisors").select("status"),
    supabase
      .from("goals")
      .select("period_start,target_amount,branch_id")
      .eq("period_type", "month")
      .eq("period_start", periodStart),
  ]);

  const branches = branchesRes.data ?? [];
  const executives = executivesRes.data ?? [];
  const advisors = advisorsRes.data ?? [];
  const goalRows = goalsRes.data ?? [];

  const goalsByBranchMap = new Map<string, MonthlyGoal[]>();
  for (const row of goalRows) {
    const list = goalsByBranchMap.get(row.branch_id) ?? [];
    list.push({ periodStart: row.period_start, targetAmount: row.target_amount });
    goalsByBranchMap.set(row.branch_id, list);
  }
  const goalsByBranch = Array.from(goalsByBranchMap.values());

  const kpis = buildDashboardKpis(
    { branches, executives, advisors, goalsByBranch, realizedMonth: 0 },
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

  return (
    <div className="flex flex-col min-h-full">
      <header className="h-[88px] shrink-0 flex flex-col justify-center px-6 bg-[var(--bg-surface)] border-b border-[var(--border)]">
        <h1 className="text-[24px] font-bold text-[var(--text)]">Visão Geral</h1>
        <p className="text-[12px] text-[var(--text-secondary)] mt-1">{dateLabel}</p>
      </header>

      <div className="p-6 pb-0">
        <StatRow items={statItems} />
      </div>

      {kpis.activeBranches === 0 ? (
        <div className="px-6 pt-6">
          <Panel>
            <EmptyState
              title="Nenhuma praça cadastrada"
              description="O módulo Cidades chega na próxima etapa (B2)."
            />
          </Panel>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 p-6">
        <Panel title="Evolução do AUM">
          <EmptyState title="Disponível a partir do M2" />
        </Panel>
        <Panel title="Captação por Praça">
          <EmptyState title="Disponível a partir do M2" />
        </Panel>
        <Panel title="Ranking de Praças">
          <EmptyState title="Disponível a partir do M3" />
        </Panel>
        <Panel title="Ranking de Executivos">
          <EmptyState title="Disponível a partir do M2" />
        </Panel>
        <Panel title="Ranking de Assessores">
          <EmptyState title="Disponível a partir do M2" />
        </Panel>
        <Panel title="Alertas Críticos">
          <EmptyState title="Regras de semáforo entram no M3" />
        </Panel>
      </div>
    </div>
  );
}
