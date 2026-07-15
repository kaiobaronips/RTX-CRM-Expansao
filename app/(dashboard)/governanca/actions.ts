"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { generateWeeklyReports } from "@/lib/data/weekly-reports";
import { isoWeekRange } from "@/lib/formulas/weekly";

export type WeeklyActionState = { ok?: true; error?: string; generated?: number };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Geração semanal é caminho privilegiado: requireRole ANTES de qualquer
 * getDb() (que conecta direto no Postgres e bypassa RLS).
 */
export async function generateWeeklyAction(
  _prev: WeeklyActionState,
  formData: FormData,
): Promise<WeeklyActionState> {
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

  const weekStart = String(formData.get("weekStart") ?? "").trim();
  if (!DATE_RE.test(weekStart)) return { error: "Semana inválida." };

  const [y, m, d] = weekStart.split("-").map(Number);
  const range = isoWeekRange(new Date(y, m - 1, d));
  if (range.weekStart !== weekStart) return { error: "Semana inválida." };
  const weekEnd = range.weekEnd;

  let generated: number;
  try {
    const result = await generateWeeklyReports(getDb(), { weekStart, weekEnd, actorId });
    generated = result.generated;
  } catch (err) {
    console.error("generateWeeklyAction falhou:", err);
    return { error: "Não foi possível gerar o one-pager." };
  }

  revalidatePath("/governanca");
  return { ok: true, generated };
}
