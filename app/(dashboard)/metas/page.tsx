import { createServerSupabase } from "@/lib/supabase/server";
import { Panel } from "@/components/ui/panel";
import { PageHeader } from "@/components/ui/page-header";
import { StatRow } from "@/components/ui/stat-row";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { SemaforoChip } from "@/components/ui/semaforo-chip";
import { monthLabels } from "@/lib/formulas/branch-goals";
import { accumulatedTarget } from "@/lib/formulas/goals";
import {
  realizedAccumulated,
  expectedAccumulated,
  attainmentPct,
  gap,
  metaRestante,
  type ContribAttr,
} from "@/lib/formulas/metas";
import { attainmentStatus, type Semaforo } from "@/lib/formulas/semaforo";
import { GoalsDialog } from "./goals-dialog";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const PAGE_DESCRIPTION = "Ritmo de atingimento de metas por praça, executivo ou assessor.";

type Dimension = "praca" | "executivo" | "assessor";

const DIMENSION_LABELS: Record<Dimension, string> = {
  praca: "Praça",
  executivo: "Executivo",
  assessor: "Assessor",
};

type Period = "month" | "quarter" | "semester" | "year";

const PERIOD_GROUP_SIZE: Record<Period, number> = {
  month: 1,
  quarter: 3,
  semester: 6,
  year: 12,
};

const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: "month", label: "Mês" },
  { value: "quarter", label: "Trimestre" },
  { value: "semester", label: "Semestre" },
  { value: "year", label: "Ano" },
];

function parseDim(value?: string): Dimension {
  return value === "executivo" || value === "assessor" ? value : "praca";
}

function parsePeriod(value?: string): Period {
  return value === "quarter" || value === "semester" || value === "year" ? value : "month";
}

type RitmoRow = {
  key: string;
  label: string;
  target: number;
  expected: number;
  realized: number;
  gapValue: number;
  pct: number | null;
  restante: number;
  status: Semaforo;
};

type Props = {
  searchParams: Promise<{ dim?: string; entity?: string; period?: string }>;
};

export default async function MetasPage({ searchParams }: Props) {
  const sp = await searchParams;
  const dim = parseDim(sp.dim);
  const period = parsePeriod(sp.period);
  const supabase = await createServerSupabase();

  const [branchesRes, executivesRes, advisorsRes] = await Promise.all([
    supabase.from("branches").select("id,name").order("name"),
    supabase.from("executives").select("id,name,branch_id").order("name"),
    supabase.from("advisors").select("id,name,branch_id").order("name"),
  ]);

  if (branchesRes.error) console.error("metas: falha ao buscar praças", branchesRes.error);
  if (executivesRes.error) console.error("metas: falha ao buscar executivos", executivesRes.error);
  if (advisorsRes.error) console.error("metas: falha ao buscar assessores", advisorsRes.error);

  if (branchesRes.error || executivesRes.error || advisorsRes.error) {
    return (
      <div className="p-6 flex flex-col gap-4">
        <PageHeader title="Metas" description={PAGE_DESCRIPTION} />
        <Panel>
          <EmptyState title="Erro ao carregar dados" />
        </Panel>
      </div>
    );
  }

  const branches = branchesRes.data ?? [];
  const executives = executivesRes.data ?? [];
  const advisors = advisorsRes.data ?? [];

  const entityOptions =
    dim === "praca"
      ? branches.map((b) => ({ id: b.id, label: b.name }))
      : dim === "executivo"
        ? executives.map((e) => ({ id: e.id, label: e.name }))
        : advisors.map((a) => ({ id: a.id, label: a.name }));

  const selectedEntity =
    sp.entity && entityOptions.some((o) => o.id === sp.entity)
      ? sp.entity
      : (entityOptions[0]?.id ?? null);

  const controls = (
    <form method="get" className="flex items-center gap-3 mb-4 flex-wrap">
      <Select name="dim" defaultValue={dim}>
        <option value="praca">Praça</option>
        <option value="executivo">Executivo</option>
        <option value="assessor">Assessor</option>
      </Select>
      <Select name="entity" defaultValue={selectedEntity ?? ""}>
        {entityOptions.length === 0 ? (
          <option value="">— nenhuma —</option>
        ) : (
          entityOptions.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))
        )}
      </Select>
      <Select name="period" defaultValue={period}>
        {PERIOD_OPTIONS.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </Select>
      <Button type="submit" variant="secondary">
        Filtrar
      </Button>
    </form>
  );

  if (!selectedEntity) {
    return (
      <div className="p-6 flex flex-col gap-4">
        <PageHeader title="Metas" description={PAGE_DESCRIPTION} />
        <Panel>
          {controls}
          <EmptyState title="Nenhuma entidade cadastrada para esta dimensão" />
        </Panel>
      </div>
    );
  }

  let branchId: string;
  let executiveId: string | null = null;
  let advisorId: string | null = null;
  let entityName: string;

  if (dim === "praca") {
    const b = branches.find((x) => x.id === selectedEntity)!;
    branchId = b.id;
    entityName = b.name;
  } else if (dim === "executivo") {
    const e = executives.find((x) => x.id === selectedEntity)!;
    branchId = e.branch_id;
    executiveId = e.id;
    entityName = e.name;
  } else {
    const a = advisors.find((x) => x.id === selectedEntity)!;
    branchId = a.branch_id;
    advisorId = a.id;
    entityName = a.name;
  }

  let goalsQuery = supabase
    .from("goals")
    .select("period_start,period_end,target_amount")
    .eq("branch_id", branchId)
    .eq("period_type", "month")
    .order("period_start")
    .limit(24);
  if (dim === "praca") {
    goalsQuery = goalsQuery.is("executive_id", null).is("advisor_id", null);
  } else if (dim === "executivo") {
    goalsQuery = goalsQuery.eq("executive_id", executiveId!).is("advisor_id", null);
  } else {
    goalsQuery = goalsQuery.eq("advisor_id", advisorId!).is("executive_id", null);
  }

  let contribQuery = supabase
    .from("capital_contributions")
    .select("amount,contribution_date,branch_id,executive_id,advisor_id")
    .eq("branch_id", branchId);
  if (dim === "executivo") {
    contribQuery = contribQuery.eq("executive_id", executiveId!);
  } else if (dim === "assessor") {
    contribQuery = contribQuery.eq("advisor_id", advisorId!);
  }

  const [goalsRes, contribRes] = await Promise.all([goalsQuery, contribQuery]);

  if (goalsRes.error) console.error("metas: falha ao buscar metas", goalsRes.error);
  if (contribRes.error) console.error("metas: falha ao buscar aportes", contribRes.error);

  const dialogKeyBase = `${branchId}-${executiveId ?? ""}-${advisorId ?? ""}`;

  if (goalsRes.error || contribRes.error) {
    return (
      <div className="p-6 flex flex-col gap-4">
        <PageHeader
          title="Metas"
          description={`Ritmo de atingimento de metas — ${DIMENSION_LABELS[dim]}: ${entityName}.`}
          actions={
            <GoalsDialog
              key={`${dialogKeyBase}-error`}
              branchId={branchId}
              executiveId={executiveId}
              advisorId={advisorId}
              dimensionLabel={DIMENSION_LABELS[dim]}
              entityName={entityName}
            />
          }
        />
        <Panel>
          {controls}
          <EmptyState title="Erro ao carregar dados" />
        </Panel>
      </div>
    );
  }

  const goals = goalsRes.data ?? [];
  const contribRows = contribRes.data ?? [];

  const contribs: ContribAttr[] = contribRows.map((c) => ({
    amount: Number(c.amount),
    contributionDate: c.contribution_date,
    branchId: c.branch_id,
    executiveId: c.executive_id,
    advisorId: c.advisor_id,
  }));

  const defaultStartDate = goals[0]?.period_start;
  const defaultTargets =
    goals.length === 24 ? goals.map((g) => String(g.target_amount)) : undefined;

  const dialog = (
    <GoalsDialog
      key={`${dialogKeyBase}-${defaultStartDate ?? ""}-${(defaultTargets ?? []).join(",")}`}
      branchId={branchId}
      executiveId={executiveId}
      advisorId={advisorId}
      dimensionLabel={DIMENSION_LABELS[dim]}
      entityName={entityName}
      defaultStartDate={defaultStartDate}
      defaultTargets={defaultTargets}
    />
  );

  if (goals.length === 0) {
    return (
      <div className="p-6 flex flex-col gap-4">
        <PageHeader
          title="Metas"
          description={`Ritmo de atingimento de metas — ${DIMENSION_LABELS[dim]}: ${entityName}.`}
          actions={dialog}
        />
        <Panel>
          {controls}
          <EmptyState
            title="Nenhuma meta definida para esta seleção"
            description={`Use "Definir metas" para criar as 24 metas mensais de ${DIMENSION_LABELS[dim].toLowerCase()} — ${entityName}.`}
          />
        </Panel>
      </div>
    );
  }

  const ref = new Date();
  const labels = monthLabels(goals[0].period_start);
  const groupSize = PERIOD_GROUP_SIZE[period];

  const ritmoRows: RitmoRow[] = [];
  for (let i = 0; i < goals.length; i += groupSize) {
    const group = goals.slice(i, i + groupSize);
    if (group.length === 0) continue;
    const target = group.reduce((sum, g) => sum + Number(g.target_amount), 0);
    const monthlyTargetsForGroup = group.map((g) => ({
      periodStart: g.period_start,
      targetAmount: Number(g.target_amount),
    }));
    const expected = expectedAccumulated(monthlyTargetsForGroup, ref);
    const startKey = group[0].period_start.slice(0, 7);
    const endKey = group[group.length - 1].period_start.slice(0, 7);
    const realized = realizedAccumulated(contribs, startKey, endKey);
    const pct = attainmentPct(realized, expected);
    const label =
      groupSize === 1
        ? (labels[i] ?? startKey)
        : `${labels[i] ?? startKey} – ${labels[Math.min(i + groupSize - 1, labels.length - 1)] ?? endKey}`;

    ritmoRows.push({
      key: `${startKey}_${endKey}`,
      label,
      target,
      expected,
      realized,
      gapValue: gap(target, realized),
      pct,
      restante: metaRestante(target, realized),
      status: attainmentStatus(pct),
    });
  }

  const targets = goals.map((g) => Number(g.target_amount));
  const meta24 = accumulatedTarget(targets, 24);
  const allStartKey = goals[0].period_start.slice(0, 7);
  const allEndKey = goals[goals.length - 1].period_start.slice(0, 7);
  const expectedTotal = expectedAccumulated(
    goals.map((g) => ({ periodStart: g.period_start, targetAmount: Number(g.target_amount) })),
    ref,
  );
  const realizedTotal = realizedAccumulated(contribs, allStartKey, allEndKey);
  const pctTotal = attainmentPct(realizedTotal, expectedTotal);

  const statItems = [
    { value: currency.format(meta24), label: "Meta 24m" },
    { value: currency.format(expectedTotal), label: "Meta esperada (hoje)", accent: true },
    { value: currency.format(realizedTotal), label: "Realizado acumulado" },
    { value: pctTotal === null ? "—" : percent.format(pctTotal), label: "Atingimento acumulado" },
  ];

  const columns: DataTableColumn<RitmoRow>[] = [
    { key: "label", header: "Período" },
    { key: "target", header: "Meta", align: "right", render: (r) => currency.format(r.target) },
    {
      key: "expected",
      header: "Meta esperada",
      align: "right",
      render: (r) => currency.format(r.expected),
    },
    {
      key: "realized",
      header: "Realizado",
      align: "right",
      render: (r) => currency.format(r.realized),
    },
    { key: "gap", header: "Gap", align: "right", render: (r) => currency.format(r.gapValue) },
    {
      key: "pct",
      header: "% Atingimento",
      align: "right",
      render: (r) => (r.pct === null ? "—" : percent.format(r.pct)),
    },
    {
      key: "restante",
      header: "Meta restante",
      align: "right",
      render: (r) => currency.format(r.restante),
    },
    { key: "status", header: "Semáforo", render: (r) => <SemaforoChip status={r.status} /> },
  ];

  return (
    <div className="p-6 flex flex-col gap-4">
      <PageHeader
        title="Metas"
        description={`Ritmo de atingimento de metas — ${DIMENSION_LABELS[dim]}: ${entityName}.`}
        actions={dialog}
      />
      <StatRow items={statItems} />
      <Panel>
        {controls}
        <DataTable
          columns={columns}
          rows={ritmoRows}
          rowKey={(r) => r.key}
          emptyMessage="Nenhum período no intervalo"
        />
      </Panel>
    </div>
  );
}
