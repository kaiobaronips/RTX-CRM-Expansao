"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { getDb } from "@/lib/db";
import { generateMonthlyCommissions, markCommissionPaid } from "@/lib/data/commissions";

export type CommissionsActionState = { ok?: true; error?: string; generated?: number };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PERIOD_START_RE = /^\d{4}-\d{2}-01$/;

/**
 * Geração mensal é caminho privilegiado: requireRole ANTES de qualquer
 * getDb() (que conecta direto no Postgres e bypassa RLS).
 */
export async function generateCommissionsAction(
  _prev: CommissionsActionState,
  formData: FormData,
): Promise<CommissionsActionState> {
  let actorId: string;
  try {
    const profile = await requireRole(["admin"]);
    actorId = profile.id;
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return { error: "Sem permissão." };
    }
    throw err;
  }

  const periodStart = String(formData.get("periodStart") ?? "").trim();
  if (!PERIOD_START_RE.test(periodStart)) return { error: "Mês inválido." };

  let generated: number;
  try {
    const result = await generateMonthlyCommissions(getDb(), { periodStart, actorId });
    generated = result.generated;
  } catch (err) {
    console.error("generateCommissionsAction falhou:", err);
    return { error: "Não foi possível gerar as comissões." };
  }

  revalidatePath("/comissoes");
  return { ok: true, generated };
}

/**
 * Baixa (pending → paid) é RLS-delegada: passa o client de sessão, não
 * getDb(). requireRole aqui é a checagem de UX antecipada — a policy
 * `commissions_admin` é quem de fato decide no banco.
 */
export async function markPaidAction(
  _prev: CommissionsActionState,
  formData: FormData,
): Promise<CommissionsActionState> {
  let actorId: string;
  try {
    const profile = await requireRole(["admin"]);
    actorId = profile.id;
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return { error: "Sem permissão." };
    }
    throw err;
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id || !UUID_RE.test(id)) return { error: "Comissão inválida." };

  const res = await markCommissionPaid(await createServerSupabase(), id, actorId);
  if ("error" in res) return res;

  revalidatePath("/comissoes");
  return { ok: true };
}
