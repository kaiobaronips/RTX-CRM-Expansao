import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { STAGE_ORDER, stageProbability, type FunnelStage } from "@/lib/formulas/pipeline";
import { logAudit } from "./audit";

/**
 * As 5 etapas editáveis via Configurações — `closed_lost` fica fora de
 * propósito: probabilidade fixa em 0, não persistida/editável.
 */
export const EDITABLE_STAGES: FunnelStage[] = [
  "lead_generated",
  "qualified",
  "meeting_done",
  "proposal_sent",
  "closed_won",
];
const EDITABLE_STAGE_SET = new Set<string>(EDITABLE_STAGES);

export type StageProbabilityRow = { stage: string; probability: number };

/**
 * Lê `stage_probabilities` e faz merge sobre os defaults de
 * `lib/formulas/pipeline.ts` — garante um mapa completo para TODAS as etapas
 * de `STAGE_ORDER`, mesmo que a tabela esteja vazia/parcial ou a leitura
 * falhe (fallback aos defaults, nunca um mapa parcial).
 */
export async function getStageProbabilities(
  supabase: SupabaseClient<Database>,
): Promise<Record<string, number>> {
  const defaults = Object.fromEntries(
    STAGE_ORDER.map((stage) => [stage, stageProbability(stage)]),
  ) as Record<string, number>;

  const { data, error } = await supabase.from("stage_probabilities").select("stage,probability");

  if (error) {
    console.error("getStageProbabilities falhou, usando defaults:", error);
    return defaults;
  }

  const merged = { ...defaults };
  for (const row of data ?? []) {
    merged[row.stage] = Number(row.probability);
  }
  return merged;
}

/** `42501` é o código Postgres para violação de RLS/permissão insuficiente. */
function isPermissionError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42501" || /row-level security|permission denied/i.test(error.message ?? "");
}

/**
 * Escrita RLS-delegada: recebe o cliente `createServerSupabase()` (NÃO
 * `getDb()`) — a policy `stage_prob_write`/`is_direction_or_admin()` decide
 * quem pode gravar. Validação de etapa/faixa acontece aqui antes de bater no
 * banco; a permissão real é sempre reforçada pelo RLS (zero linhas = negado).
 */
export async function updateStageProbabilities(
  supabase: SupabaseClient<Database>,
  rows: StageProbabilityRow[],
): Promise<{ ok: true } | { error: string }> {
  for (const row of rows) {
    if (!EDITABLE_STAGE_SET.has(row.stage)) {
      return { error: "Etapa inválida." };
    }
    if (!(row.probability >= 0 && row.probability <= 1)) {
      return { error: "Probabilidade deve estar entre 0 e 1." };
    }
  }

  const { data, error } = await supabase
    .from("stage_probabilities")
    .upsert(rows, { onConflict: "stage" })
    .select("stage");

  if (error && !isPermissionError(error)) {
    console.error("updateStageProbabilities falhou:", error);
  }

  if (error || (data ?? []).length === 0) {
    return { error: "Sem permissão para editar probabilidades." };
  }

  const newValue = Object.fromEntries(rows.map((r) => [r.stage, r.probability]));
  await logAudit(supabase, {
    resource: "stage_probabilities",
    resourceId: null,
    action: "update",
    newValue,
  });

  return { ok: true };
}
