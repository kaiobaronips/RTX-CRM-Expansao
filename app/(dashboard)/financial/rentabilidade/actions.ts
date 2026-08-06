"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import {
  generateCompetenceReturns,
  updateInvestorReturn,
} from "@/lib/data/investor-returns";
import { COMPETENCE_RE } from "@/lib/formulas/months";
import { parseNumberBR } from "@/lib/format-number";

export type ReturnsActionState = {
  ok?: true;
  error?: string;
  created?: number;
  skipped?: number;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Geração da competência é caminho privilegiado: requireRole ANTES de
 * qualquer getDb() (que conecta direto no Postgres e bypassa RLS).
 */
export async function generateReturnsAction(
  _prev: ReturnsActionState,
  formData: FormData,
): Promise<ReturnsActionState> {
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

  const competence = String(formData.get("competence") ?? "").trim();
  if (!COMPETENCE_RE.test(competence)) return { error: "Competência inválida." };

  const branchIdRaw = String(formData.get("branchId") ?? "").trim();
  if (branchIdRaw && !UUID_RE.test(branchIdRaw)) return { error: "Praça inválida." };
  const branchId = branchIdRaw || null;

  const baseRatePct = parseNumberBR(String(formData.get("baseRatePct") ?? ""));
  if (!Number.isFinite(baseRatePct) || baseRatePct < 0) {
    return { error: "Taxa base inválida." };
  }

  try {
    const result = await generateCompetenceReturns(getDb(), {
      competence, branchId, baseRatePct, actorId,
    });
    revalidatePath("/financial/rentabilidade");
    revalidatePath("/financial");
    return { ok: true, created: result.created, skipped: result.skipped };
  } catch (err) {
    console.error("generateReturnsAction falhou:", err instanceof Error ? err.message : err);
    return { error: "Não foi possível gerar a competência." };
  }
}

export async function updateReturnAction(
  _prev: ReturnsActionState,
  formData: FormData,
): Promise<ReturnsActionState> {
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

  const id = String(formData.get("id") ?? "").trim();
  if (!UUID_RE.test(id)) return { error: "Lançamento inválido." };

  const amount = parseNumberBR(String(formData.get("amount") ?? ""));
  if (!Number.isFinite(amount) || amount < 0) return { error: "Valor inválido." };

  const disposition = String(formData.get("disposition") ?? "");
  if (disposition !== "paid" && disposition !== "reinvested") {
    return { error: "Destino inválido." };
  }

  const res = await updateInvestorReturn(getDb(), { id, amount, disposition, actorId });
  if ("error" in res) return res;

  revalidatePath("/financial/rentabilidade");
  revalidatePath("/financial");
  return { ok: true };
}
