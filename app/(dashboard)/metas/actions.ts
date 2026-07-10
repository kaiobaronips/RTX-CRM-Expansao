"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { upsertDimensionGoals } from "@/lib/data/goals";

export type SaveGoalsState = { ok?: true; error?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Metas são governança: Admin OU Diretoria podem definir (diferente de
 * `createBranch`, que é admin-only). requireRole roda ANTES de qualquer
 * getDb() — caminho privilegiado só se abre para quem tem o papel certo.
 */
export async function saveDimensionGoalsAction(
  _prev: SaveGoalsState,
  formData: FormData,
): Promise<SaveGoalsState> {
  let actorId: string;
  try {
    const profile = await requireRole(["admin", "direction"]);
    actorId = profile.id;
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return { error: "Sem permissão." };
    }
    throw err;
  }

  const branchId = String(formData.get("branchId") ?? "").trim();
  if (!branchId || !UUID_RE.test(branchId)) return { error: "Praça inválida." };

  const executiveIdRaw = String(formData.get("executiveId") ?? "").trim();
  const advisorIdRaw = String(formData.get("advisorId") ?? "").trim();
  if (executiveIdRaw && !UUID_RE.test(executiveIdRaw)) return { error: "Executivo inválido." };
  if (advisorIdRaw && !UUID_RE.test(advisorIdRaw)) return { error: "Assessor inválido." };
  const executiveId = executiveIdRaw || null;
  const advisorId = advisorIdRaw || null;
  if (executiveId && advisorId) return { error: "Dimensão inválida." };

  const startDate = String(formData.get("startDate") ?? "").trim();
  // Formato estrito YYYY-MM-DD: buildMonthlyGoalRows faz split("-") e Date.parse aceita formatos ambíguos.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || Number.isNaN(Date.parse(startDate))) {
    return { error: "Informe o mês de início." };
  }

  const monthlyTargets: number[] = [];
  for (let i = 0; i < 24; i++) {
    const raw = formData.get(`metas[${i}]`);
    if (raw === null || raw === "") {
      return { error: "Todas as 24 metas mensais devem ser números ≥ 0." };
    }
    const value = Number(raw);
    if (Number.isNaN(value) || value < 0) {
      return { error: "Todas as 24 metas mensais devem ser números ≥ 0." };
    }
    monthlyTargets.push(value);
  }

  try {
    await upsertDimensionGoals(getDb(), {
      branchId,
      executiveId,
      advisorId,
      startDate,
      monthlyTargets,
      actorId,
    });
  } catch (err) {
    console.error("saveDimensionGoalsAction falhou:", err);
    return { error: "Não foi possível salvar as metas. Tente novamente." };
  }

  revalidatePath("/metas");
  revalidatePath("/dashboard");
  revalidatePath("/branches");
  return { ok: true };
}
