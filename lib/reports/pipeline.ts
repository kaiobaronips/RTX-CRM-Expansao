import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { getStageProbabilities } from "@/lib/data/stage-probabilities";
import { STAGE_ORDER, stageLabel, type FunnelStage } from "@/lib/formulas/pipeline";
import type { ReportDefinition, ReportFilters, ReportResult, ReportRow } from "./types";

const TITLE = "Pipeline";

function stageOrderIndex(stage: string): number {
  const idx = STAGE_ORDER.indexOf(stage as FunnelStage);
  return idx === -1 ? STAGE_ORDER.length : idx;
}

export const pipelineReport: ReportDefinition = {
  key: "pipeline",
  label: TITLE,
  supportedFilters: ["branchId", "executiveId", "advisorId"],
  async run(supabase: SupabaseClient<Database>, filters: ReportFilters): Promise<ReportResult> {
    const columns: ReportResult["columns"] = [
      { key: "branch", header: "Praça" },
      { key: "stage", header: "Etapa" },
      { key: "qtde", header: "Qtde", align: "right", format: "number" },
      { key: "potencial", header: "Valor potencial", align: "right", format: "currency" },
      { key: "ponderado", header: "Valor ponderado", align: "right", format: "currency" },
    ];

    let oppsQuery = supabase
      .from("opportunities")
      .select("potential_value,stage,status,probability,branch_id,executive_id,advisor_id")
      .eq("status", "open");
    if (filters.branchId) oppsQuery = oppsQuery.eq("branch_id", filters.branchId);
    if (filters.executiveId) oppsQuery = oppsQuery.eq("executive_id", filters.executiveId);
    if (filters.advisorId) oppsQuery = oppsQuery.eq("advisor_id", filters.advisorId);

    const [oppsRes, branchesRes, probByStage] = await Promise.all([
      oppsQuery,
      supabase.from("branches").select("id,name"),
      getStageProbabilities(supabase),
    ]);

    if (oppsRes.error || branchesRes.error) {
      return { columns, rows: [], meta: { title: TITLE, error: true } };
    }

    const oppRows = oppsRes.data ?? [];
    const branches = branchesRes.data ?? [];
    const branchNameById = new Map(branches.map((b) => [b.id, b.name]));

    type Agg = { branchId: string; stage: string; qtde: number; potencial: number; ponderado: number };
    const byKey = new Map<string, Agg>();

    for (const o of oppRows) {
      const key = `${o.branch_id}::${o.stage}`;
      const agg = byKey.get(key) ?? {
        branchId: o.branch_id,
        stage: o.stage,
        qtde: 0,
        potencial: 0,
        ponderado: 0,
      };
      const potentialValue = Number(o.potential_value);
      const probability = probByStage[o.stage] ?? Number(o.probability) / 100;
      agg.qtde += 1;
      agg.potencial += potentialValue;
      agg.ponderado += potentialValue * probability;
      byKey.set(key, agg);
    }

    const aggs = Array.from(byKey.values()).sort((a, b) => {
      const nameA = branchNameById.get(a.branchId) ?? a.branchId;
      const nameB = branchNameById.get(b.branchId) ?? b.branchId;
      return nameA.localeCompare(nameB) || stageOrderIndex(a.stage) - stageOrderIndex(b.stage);
    });

    let totalPotencial = 0;
    let totalPonderado = 0;
    const rows: ReportRow[] = aggs.map((agg) => {
      totalPotencial += agg.potencial;
      totalPonderado += agg.ponderado;
      return {
        branch: branchNameById.get(agg.branchId) ?? agg.branchId,
        stage: stageLabel(agg.stage),
        qtde: agg.qtde,
        potencial: agg.potencial,
        ponderado: agg.ponderado,
      };
    });

    return {
      columns,
      rows,
      meta: {
        title: TITLE,
        totals: { potencial: totalPotencial, ponderado: totalPonderado },
      },
    };
  },
};
