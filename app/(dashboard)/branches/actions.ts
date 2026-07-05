"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { createBranchWithGoals } from "@/lib/data/branches";

export type CreateBranchState = { ok?: true; error?: string };

const UFS = new Set([
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
  "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
]);

function parseTier(value: FormDataEntryValue | null): "A" | "B" | "C" | null {
  return value === "A" || value === "B" || value === "C" ? value : null;
}

function parseStatus(
  value: FormDataEntryValue | null,
): "planning" | "deployment" | "active" | null {
  return value === "planning" || value === "deployment" || value === "active" ? value : null;
}

export async function createBranch(
  _prev: CreateBranchState,
  formData: FormData,
): Promise<CreateBranchState> {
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

  const name = String(formData.get("name") ?? "").trim();
  const stateRaw = String(formData.get("state") ?? "").trim().toUpperCase();
  const tier = parseTier(formData.get("tier"));
  const status = parseStatus(formData.get("status"));
  const startDate = String(formData.get("startDate") ?? "").trim();
  const executiveIdRaw = String(formData.get("executiveId") ?? "").trim();

  if (!name) return { error: "Informe o nome da praça." };
  if (stateRaw && !UFS.has(stateRaw)) return { error: "Estado inválido." };
  if (!tier) return { error: "Selecione a classe da praça." };
  if (!status) return { error: "Selecione o status operacional." };
  // Formato estrito YYYY-MM-DD: buildMonthlyGoalRows faz split("-") e Date.parse aceita formatos ambíguos.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || Number.isNaN(Date.parse(startDate))) {
    return { error: "Informe a data de início." };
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
    await createBranchWithGoals(getDb(), {
      name,
      state: stateRaw || null,
      tier,
      status,
      startDate,
      executiveId: executiveIdRaw || null,
      monthlyTargets,
      actorId,
    });
  } catch (err) {
    console.error("createBranch falhou:", err);
    return { error: "Não foi possível criar a praça. Tente novamente." };
  }

  revalidatePath("/branches");
  return { ok: true };
}
