import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { belowWeeklyStreak } from "@/lib/formulas/weekly";

/**
 * Streak atual de semanas consecutivas abaixo da meta semanal, por praça.
 * Lê weekly_reports (RLS aplica) e agrega via belowWeeklyStreak. Em erro,
 * retorna mapa vazio → o fator de 2 ciclos fica inerte (verde).
 */
export async function weeklyStreakByBranch(
  supabase: SupabaseClient<Database>,
  branchIds: string[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (branchIds.length === 0) return out;
  const { data, error } = await supabase
    .from("weekly_reports")
    .select("branch_id, week_start, below_weekly_meta")
    .in("branch_id", branchIds)
    .order("week_start", { ascending: false });
  if (error || !data) return out;
  const byBranch = new Map<string, { weekStart: string; belowWeeklyMeta: boolean }[]>();
  for (const r of data) {
    const list = byBranch.get(r.branch_id) ?? [];
    list.push({ weekStart: r.week_start, belowWeeklyMeta: r.below_weekly_meta });
    byBranch.set(r.branch_id, list);
  }
  for (const [bId, reports] of byBranch) out.set(bId, belowWeeklyStreak(reports));
  return out;
}
