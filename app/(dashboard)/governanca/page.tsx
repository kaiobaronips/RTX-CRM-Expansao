import { createServerSupabase } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { isoWeekRange } from "@/lib/formulas/weekly";
import { formatDateBR } from "@/lib/format";
import type { Semaforo } from "@/lib/formulas/semaforo";
import { Panel } from "@/components/ui/panel";
import { StatRow } from "@/components/ui/stat-row";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { SemaforoChip } from "@/components/ui/semaforo-chip";
import { Chip } from "@/components/ui/chip";
import { GenerateWeekForm } from "./generate-week-form";
import { SendDigestForm } from "./send-digest-form";
import { DecisionDialog } from "./decision-dialog";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const SELECT_CLASS =
  "h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

const WEEK_RE = /^\d{4}-\d{2}-\d{2}$/;

type WeeklyReportRow = {
  id: string;
  branchName: string;
  monthlyGoal: number;
  weeklyTarget: number;
  realizedAmount: number;
  achievementPercentage: number | null;
  openPipeline: number;
  weightedPipeline: number;
  pipelineCoverage: number | null;
  qualifiedLeads: number;
  meetingsDone: number;
  contributionsDone: number;
  trafficLightStatus: Semaforo;
};

type DecisionRow = {
  id: string;
  decision: string;
  branchId: string | null;
  branchName: string | null;
  responsibleUserId: string | null;
  responsibleName: string | null;
  nextStep: string | null;
  dueDate: string | null;
  status: string;
};

type Props = {
  searchParams: Promise<{ week?: string }>;
};

export default async function GovernancaPage({ searchParams }: Props) {
  const sp = await searchParams;

  const profile = await getCurrentProfile();
  const canGenerate = profile?.role === "admin" || profile?.role === "direction";

  const supabase = await createServerSupabase();

  const { weekStart: currentMonday } = isoWeekRange(new Date());

  const weeksRes = await supabase
    .from("weekly_reports")
    .select("week_start")
    .order("week_start", { ascending: false });

  if (weeksRes.error) {
    console.error("governanca: falha ao carregar semanas:", weeksRes.error);
    return (
      <div className="p-6">
        <Panel title="Governança Semanal">
          <EmptyState title="Erro ao carregar dados" />
        </Panel>
      </div>
    );
  }

  const distinctWeeks: string[] = [];
  const seen = new Set<string>();
  for (const row of weeksRes.data ?? []) {
    if (!seen.has(row.week_start)) {
      seen.add(row.week_start);
      distinctWeeks.push(row.week_start);
    }
    if (distinctWeeks.length >= 12) break;
  }

  const week =
    sp.week && WEEK_RE.test(sp.week) ? sp.week : (distinctWeeks[0] ?? currentMonday);

  const reportsRes = await supabase
    .from("weekly_reports")
    .select(
      "id,branch_id,week_start,week_end,monthly_goal,weekly_target,realized_amount,achievement_percentage,open_pipeline,weighted_pipeline,pipeline_coverage,qualified_leads,meetings_done,contributions_done,traffic_light_status, branches(name)",
    )
    .eq("week_start", week)
    .order("branch_id");

  const weekSelector = (
    <form method="get" className="flex items-center gap-3 mb-4 flex-wrap">
      <select name="week" defaultValue={week} className={SELECT_CLASS}>
        {distinctWeeks.length > 0 ? (
          distinctWeeks.map((w) => (
            <option key={w} value={w}>
              {formatDateBR(w)}
            </option>
          ))
        ) : (
          <option value={week}>{formatDateBR(week)}</option>
        )}
      </select>
      <Button type="submit" variant="secondary">
        Ver
      </Button>
    </form>
  );

  if (reportsRes.error) {
    console.error("governanca: falha ao carregar one-pager:", reportsRes.error);
    return (
      <div className="p-6 flex flex-col gap-4">
        <Panel
          title="Governança Semanal"
          actions={<GenerateWeekForm defaultWeekStart={currentMonday} canGenerate={canGenerate} />}
        >
          {weekSelector}
        </Panel>
        <Panel title={`One-pager — semana de ${formatDateBR(week)}`}>
          <EmptyState title="Erro ao carregar dados" />
        </Panel>
      </div>
    );
  }

  const rows: WeeklyReportRow[] = (reportsRes.data ?? []).map((r) => {
    const branchesRel = r.branches as { name: string } | { name: string }[] | null;
    const branchName = Array.isArray(branchesRel)
      ? (branchesRel[0]?.name ?? "—")
      : (branchesRel?.name ?? "—");
    return {
      id: r.id,
      branchName,
      monthlyGoal: Number(r.monthly_goal),
      weeklyTarget: Number(r.weekly_target),
      realizedAmount: Number(r.realized_amount),
      achievementPercentage:
        r.achievement_percentage === null ? null : Number(r.achievement_percentage),
      openPipeline: Number(r.open_pipeline),
      weightedPipeline: Number(r.weighted_pipeline),
      pipelineCoverage: r.pipeline_coverage === null ? null : Number(r.pipeline_coverage),
      qualifiedLeads: Number(r.qualified_leads),
      meetingsDone: Number(r.meetings_done),
      contributionsDone: Number(r.contributions_done),
      trafficLightStatus: r.traffic_light_status as Semaforo,
    };
  });

  const totalMeta = rows.reduce((sum, r) => sum + r.weeklyTarget, 0);
  const totalRealizado = rows.reduce((sum, r) => sum + r.realizedAmount, 0);
  const totalPipeline = rows.reduce((sum, r) => sum + r.openPipeline, 0);

  const statItems = [
    { value: currency.format(totalMeta), label: "Meta semana" },
    { value: currency.format(totalRealizado), label: "Realizado semana" },
    { value: currency.format(totalPipeline), label: "Pipeline aberto", accent: true },
  ];

  const columns: DataTableColumn<WeeklyReportRow>[] = [
    { key: "branch", header: "Praça", render: (r) => r.branchName },
    {
      key: "metaSemana",
      header: "Meta semana",
      align: "right",
      render: (r) => currency.format(r.weeklyTarget),
    },
    {
      key: "realizadoSemana",
      header: "Realizado semana",
      align: "right",
      render: (r) => currency.format(r.realizedAmount),
    },
    {
      key: "atingimentoMes",
      header: "Ating. mês",
      align: "right",
      render: (r) =>
        r.achievementPercentage === null ? "—" : percent.format(r.achievementPercentage),
    },
    {
      key: "pipelineAberto",
      header: "Pipeline aberto",
      align: "right",
      render: (r) => currency.format(r.openPipeline),
    },
    {
      key: "ponderado",
      header: "Ponderado",
      align: "right",
      render: (r) => currency.format(r.weightedPipeline),
    },
    {
      key: "cobertura",
      header: "Cobertura",
      align: "right",
      render: (r) => (r.pipelineCoverage === null ? "—" : `${r.pipelineCoverage.toFixed(1)}x`),
    },
    {
      key: "qualificados",
      header: "Qualif.",
      align: "right",
      render: (r) => r.qualifiedLeads,
    },
    {
      key: "reunioes",
      header: "Reuniões",
      align: "right",
      render: (r) => r.meetingsDone,
    },
    {
      key: "integralizacoes",
      header: "Integr.",
      align: "right",
      render: (r) => r.contributionsDone,
    },
    {
      key: "semaforo",
      header: "Semáforo",
      render: (r) => <SemaforoChip status={r.trafficLightStatus} />,
    },
  ];

  const canManage = canGenerate;

  const decisionsRes = await supabase
    .from("governance_decisions")
    .select(
      "id,week_start,branch_id,decision,responsible_user_id,next_step,due_date,status, branches(name), responsible:profiles!governance_decisions_responsible_user_id_fkey(name)",
    )
    .eq("week_start", week)
    .order("created_at");

  const branchesRes = await supabase.from("branches").select("id,name").order("name");
  const peopleRes = await supabase.from("profiles").select("id,name").order("name");

  const dialogBranches = branchesRes.error ? [] : (branchesRes.data ?? []);
  const dialogPeople = peopleRes.error ? [] : (peopleRes.data ?? []);

  const decisionRows: DecisionRow[] = decisionsRes.error
    ? []
    : (decisionsRes.data ?? []).map((r) => {
        const b = r.branches as { name: string } | { name: string }[] | null;
        const branchName = Array.isArray(b) ? (b[0]?.name ?? null) : (b?.name ?? null);
        const resp = r.responsible as { name: string } | { name: string }[] | null;
        const responsibleName = Array.isArray(resp) ? (resp[0]?.name ?? null) : (resp?.name ?? null);
        return {
          id: r.id,
          decision: r.decision,
          branchId: r.branch_id,
          branchName,
          responsibleUserId: r.responsible_user_id,
          responsibleName,
          nextStep: r.next_step,
          dueDate: r.due_date,
          status: r.status,
        };
      });

  const decisionColumns: DataTableColumn<DecisionRow>[] = [
    { key: "decision", header: "Decisão", render: (r) => r.decision },
    { key: "branch", header: "Praça", render: (r) => r.branchName ?? "Consolidada" },
    { key: "responsible", header: "Responsável", render: (r) => r.responsibleName ?? "—" },
    { key: "nextStep", header: "Próximo passo", render: (r) => r.nextStep ?? "—" },
    {
      key: "dueDate",
      header: "Prazo",
      render: (r) => (r.dueDate ? formatDateBR(r.dueDate) : "—"),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => {
        const tone = r.status === "done" ? "success" : r.status === "canceled" ? "warning" : "neutral";
        const label = r.status === "done" ? "Concluída" : r.status === "canceled" ? "Cancelada" : "Aberta";
        return <Chip tone={tone}>{label}</Chip>;
      },
    },
  ];

  if (canManage) {
    decisionColumns.push({
      key: "actions",
      header: "",
      render: (r) => (
        <DecisionDialog
          mode="edit"
          weekStart={week}
          branches={dialogBranches}
          people={dialogPeople}
          decision={{
            id: r.id,
            decision: r.decision,
            branch_id: r.branchId,
            responsible_user_id: r.responsibleUserId,
            next_step: r.nextStep,
            due_date: r.dueDate,
            status: r.status,
          }}
        />
      ),
    });
  }

  return (
    <div className="p-6 flex flex-col gap-4">
      <Panel
        title="Governança Semanal"
        actions={<GenerateWeekForm defaultWeekStart={currentMonday} canGenerate={canGenerate} />}
      >
        {weekSelector}
      </Panel>
      <Panel title={`One-pager — semana de ${formatDateBR(week)}`}>
        {rows.length > 0 ? <StatRow items={statItems} /> : null}
        <div className="mt-4">
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            emptyMessage="Nenhum one-pager nesta semana"
          />
        </div>
        <div className="mt-3 flex items-center gap-4 flex-wrap">
          <a
            href={`/governanca/print?week=${week}`}
            target="_blank"
            className="text-[var(--accent)] underline text-[13px]"
          >
            Imprimir digest
          </a>
          <SendDigestForm week={week} canManage={canManage} />
        </div>
      </Panel>
      <Panel
        title="Decisões da semana"
        actions={
          canManage ? (
            <DecisionDialog mode="create" weekStart={week} branches={dialogBranches} people={dialogPeople} />
          ) : undefined
        }
      >
        {decisionsRes.error ? (
          <EmptyState title="Erro ao carregar dados" />
        ) : (
          <DataTable
            columns={decisionColumns}
            rows={decisionRows}
            rowKey={(r) => r.id}
            emptyMessage="Nenhuma decisão registrada"
          />
        )}
      </Panel>
    </div>
  );
}
