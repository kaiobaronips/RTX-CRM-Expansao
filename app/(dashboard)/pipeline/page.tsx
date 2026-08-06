import { createServerSupabase } from "@/lib/supabase/server";
import { Panel } from "@/components/ui/panel";
import { PageHeader } from "@/components/ui/page-header";
import { StatRow } from "@/components/ui/stat-row";
import { EmptyState } from "@/components/ui/empty-state";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { SemaforoChip } from "@/components/ui/semaforo-chip";
import { getStageProbabilities } from "@/lib/data/stage-probabilities";
import { ACTIVE_FUNNEL_STAGES, STAGE_LABELS, type FunnelStage } from "@/lib/formulas/pipeline";
import {
  isOpen,
  pipelineAberto,
  weightedPipeline,
  coverage,
  forecast,
  type OppLike,
} from "@/lib/formulas/forecast";
import { metaRestante } from "@/lib/formulas/metas";
import { coverageStatus } from "@/lib/formulas/semaforo";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const multiplier = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const SEM_EXECUTIVO = "__sem_executivo__";
const SEM_ASSESSOR = "__sem_assessor__";

function firstDayOfMonth(ref: Date): string {
  const year = ref.getFullYear();
  const month = String(ref.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}-01`;
}

function formatCoverage(c: number | null): string {
  return c === null ? "—" : `${multiplier.format(c)}x`;
}

type BranchRow = {
  id: string;
  name: string;
  aberto: number;
  ponderado: number;
  metaRestante: number;
  coverage: number | null;
};

type StageRow = {
  stage: FunnelStage;
  label: string;
  qty: number;
  potencial: number;
  probabilidade: number;
  ponderado: number;
};

type GroupRow = {
  key: string;
  name: string;
  aberto: number;
  ponderado: number;
};

const PAGE_DESCRIPTION = "Cobertura de meta e forecast por praça, etapa, executivo e assessor.";

function groupOpen(opps: OppLike[], keyOf: (o: OppLike) => string | null): Map<string, OppLike[]> {
  const groups = new Map<string, OppLike[]>();
  for (const o of opps.filter(isOpen)) {
    const key = keyOf(o) ?? "";
    const list = groups.get(key) ?? [];
    list.push(o);
    groups.set(key, list);
  }
  return groups;
}

export default async function PipelinePage() {
  const supabase = await createServerSupabase();
  const ref = new Date();
  const periodStart = firstDayOfMonth(ref);

  const [opportunitiesRes, branchesRes, executivesRes, advisorsRes, goalsRes, contributionsRes] =
    await Promise.all([
      supabase
        .from("opportunities")
        .select("potential_value,stage,status,branch_id,executive_id,advisor_id"),
      supabase.from("branches").select("id,name").order("name"),
      supabase.from("executives").select("id,name"),
      supabase.from("advisors").select("id,name"),
      supabase
        .from("goals")
        .select("branch_id,target_amount")
        .eq("period_type", "month")
        .eq("period_start", periodStart)
        .is("executive_id", null)
        .is("advisor_id", null),
      supabase
        .from("capital_contributions")
        .select("branch_id,amount,contribution_date")
        .gte("contribution_date", periodStart),
    ]);

  if (opportunitiesRes.error)
    console.error("pipeline: falha ao buscar oportunidades", opportunitiesRes.error);
  if (branchesRes.error) console.error("pipeline: falha ao buscar praças", branchesRes.error);
  if (executivesRes.error) console.error("pipeline: falha ao buscar executivos", executivesRes.error);
  if (advisorsRes.error) console.error("pipeline: falha ao buscar assessores", advisorsRes.error);
  if (goalsRes.error) console.error("pipeline: falha ao buscar metas", goalsRes.error);
  if (contributionsRes.error) console.error("pipeline: falha ao buscar aportes", contributionsRes.error);

  if (
    opportunitiesRes.error ||
    branchesRes.error ||
    executivesRes.error ||
    advisorsRes.error ||
    goalsRes.error ||
    contributionsRes.error
  ) {
    return (
      <div className="p-6 flex flex-col gap-4">
        <PageHeader title="Pipeline" description={PAGE_DESCRIPTION} />
        <Panel>
          <EmptyState title="Erro ao carregar dados" />
        </Panel>
      </div>
    );
  }

  const branches = branchesRes.data ?? [];
  const executives = executivesRes.data ?? [];
  const advisors = advisorsRes.data ?? [];
  const goals = goalsRes.data ?? [];
  const contributions = contributionsRes.data ?? [];

  const probByStage = await getStageProbabilities(supabase);

  const opps: OppLike[] = (opportunitiesRes.data ?? []).map((o) => ({
    potentialValue: Number(o.potential_value),
    stage: o.stage,
    status: o.status,
    branchId: o.branch_id,
    executiveId: o.executive_id,
    advisorId: o.advisor_id,
  }));

  // meta restante por praça: alvo do mês corrente (branch-level) − realizado do mês corrente
  const currentMonthKey = periodStart.slice(0, 7);
  const targetByBranch = new Map<string, number>();
  for (const g of goals) {
    targetByBranch.set(g.branch_id, Number(g.target_amount));
  }
  const realizedByBranch = new Map<string, number>();
  for (const c of contributions) {
    if (c.contribution_date.slice(0, 7) !== currentMonthKey) continue;
    realizedByBranch.set(
      c.branch_id,
      (realizedByBranch.get(c.branch_id) ?? 0) + Number(c.amount),
    );
  }
  const metaRestanteByBranch = new Map<string, number>();
  for (const b of branches) {
    metaRestanteByBranch.set(
      b.id,
      metaRestante(targetByBranch.get(b.id) ?? 0, realizedByBranch.get(b.id) ?? 0),
    );
  }
  const metaRestanteConsolidada = Array.from(metaRestanteByBranch.values()).reduce(
    (sum, v) => sum + v,
    0,
  );

  const pipelineAbertoTotal = pipelineAberto(opps);
  const weightedTotal = weightedPipeline(opps, probByStage);
  const forecastTotal = forecast(opps, probByStage);
  const coverageTotal = coverage(pipelineAbertoTotal, metaRestanteConsolidada);

  const statItems = [
    { value: currency.format(pipelineAbertoTotal), label: "Pipeline aberto" },
    { value: currency.format(weightedTotal), label: "Pipeline ponderado", accent: true },
    { value: currency.format(forecastTotal), label: "Forecast", accent: true },
    { value: currency.format(metaRestanteConsolidada), label: "Meta restante" },
    { value: formatCoverage(coverageTotal), label: "Cobertura" },
  ];

  const hasOpenOpps = opps.some(isOpen);

  // por praça
  const branchRows: BranchRow[] = branches.map((b) => {
    const branchOpps = opps.filter((o) => o.branchId === b.id);
    const aberto = pipelineAberto(branchOpps);
    const ponderado = weightedPipeline(branchOpps, probByStage);
    const restante = metaRestanteByBranch.get(b.id) ?? 0;
    return {
      id: b.id,
      name: b.name,
      aberto,
      ponderado,
      metaRestante: restante,
      coverage: coverage(aberto, restante),
    };
  });

  const branchColumns: DataTableColumn<BranchRow>[] = [
    { key: "name", header: "Praça" },
    { key: "aberto", header: "Pipeline aberto", align: "right", render: (r) => currency.format(r.aberto) },
    { key: "ponderado", header: "Ponderado", align: "right", render: (r) => currency.format(r.ponderado) },
    {
      key: "metaRestante",
      header: "Meta restante",
      align: "right",
      render: (r) => currency.format(r.metaRestante),
    },
    { key: "coverage", header: "Cobertura", align: "right", render: (r) => formatCoverage(r.coverage) },
    {
      key: "status",
      header: "Semáforo",
      render: (r) => <SemaforoChip status={coverageStatus(r.coverage, r.metaRestante)} />,
    },
  ];

  // por etapa
  const stageRows: StageRow[] = ACTIVE_FUNNEL_STAGES.map((stage) => {
    const stageOpps = opps.filter((o) => isOpen(o) && o.stage === stage);
    const potencial = stageOpps.reduce((sum, o) => sum + o.potentialValue, 0);
    const probabilidade = probByStage[stage] ?? 0;
    return {
      stage,
      label: STAGE_LABELS[stage],
      qty: stageOpps.length,
      potencial,
      probabilidade,
      ponderado: potencial * probabilidade,
    };
  });

  const stageColumns: DataTableColumn<StageRow>[] = [
    { key: "label", header: "Etapa" },
    { key: "qty", header: "Qtd", align: "right", render: (r) => String(r.qty) },
    { key: "potencial", header: "Σ Potencial", align: "right", render: (r) => currency.format(r.potencial) },
    {
      key: "probabilidade",
      header: "Probabilidade",
      align: "right",
      render: (r) => percent.format(r.probabilidade),
    },
    { key: "ponderado", header: "Σ Ponderado", align: "right", render: (r) => currency.format(r.ponderado) },
  ];

  // por executivo
  const executiveNameById = new Map(executives.map((e) => [e.id, e.name]));
  const executiveGroups = groupOpen(opps, (o) => o.executiveId ?? SEM_EXECUTIVO);
  const executiveRows: GroupRow[] = Array.from(executiveGroups.entries())
    .map(([key, groupOpps]) => ({
      key,
      name: key === SEM_EXECUTIVO ? "— sem executivo —" : (executiveNameById.get(key) ?? key),
      aberto: pipelineAberto(groupOpps),
      ponderado: weightedPipeline(groupOpps, probByStage),
    }))
    .sort((a, b) => b.aberto - a.aberto || a.name.localeCompare(b.name));

  // por assessor
  const advisorNameById = new Map(advisors.map((a) => [a.id, a.name]));
  const advisorGroups = groupOpen(opps, (o) => o.advisorId ?? SEM_ASSESSOR);
  const advisorRows: GroupRow[] = Array.from(advisorGroups.entries())
    .map(([key, groupOpps]) => ({
      key,
      name: key === SEM_ASSESSOR ? "— sem assessor —" : (advisorNameById.get(key) ?? key),
      aberto: pipelineAberto(groupOpps),
      ponderado: weightedPipeline(groupOpps, probByStage),
    }))
    .sort((a, b) => b.aberto - a.aberto || a.name.localeCompare(b.name));

  const groupColumns: DataTableColumn<GroupRow>[] = [
    { key: "name", header: "Nome" },
    { key: "aberto", header: "Pipeline aberto", align: "right", render: (r) => currency.format(r.aberto) },
    { key: "ponderado", header: "Ponderado", align: "right", render: (r) => currency.format(r.ponderado) },
  ];

  return (
    <div className="p-6 flex flex-col gap-4">
      <PageHeader title="Pipeline" description={PAGE_DESCRIPTION} />
      <StatRow items={statItems} />
      {!hasOpenOpps ? (
        <Panel>
          <EmptyState title="Nenhuma oportunidade em aberto" />
        </Panel>
      ) : (
        <>
          <Panel title="Pipeline por Praça">
            <DataTable columns={branchColumns} rows={branchRows} rowKey={(r) => r.id} />
          </Panel>
          <Panel title="Pipeline por Etapa">
            <DataTable columns={stageColumns} rows={stageRows} rowKey={(r) => r.stage} />
          </Panel>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Panel title="Pipeline por Executivo">
              <DataTable
                columns={groupColumns}
                rows={executiveRows}
                rowKey={(r) => r.key}
                emptyMessage="Nenhuma oportunidade em aberto"
              />
            </Panel>
            <Panel title="Pipeline por Assessor">
              <DataTable
                columns={groupColumns}
                rows={advisorRows}
                rowKey={(r) => r.key}
                emptyMessage="Nenhuma oportunidade em aberto"
              />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
