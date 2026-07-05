"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { logAudit } from "@/lib/data/audit";

export type AdvisorFormState = { ok?: true; error?: string };

const STATUS_VALUES = new Set(["active", "attention", "dismissed"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseDate(raw: FormDataEntryValue | null): string | null | "invalid" {
  const value = String(raw ?? "").trim();
  if (value === "") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) return "invalid";
  return value;
}

function parseCommission(raw: FormDataEntryValue | null): number | null | "invalid" {
  const value = String(raw ?? "").trim();
  if (value === "") return null;
  const n = Number(value);
  if (Number.isNaN(n) || n < 0) return "invalid";
  return n;
}

type ParsedAdvisorInput = {
  name: string;
  branchId: string;
  executiveId: string | null;
  status: string;
  onboardingStartDate: string | null;
  commissionRate: number | null;
};

function parseInput(formData: FormData): ParsedAdvisorInput | { error: string } {
  const name = String(formData.get("name") ?? "").trim();
  const branchId = String(formData.get("branchId") ?? "").trim();
  const executiveIdRaw = String(formData.get("executiveId") ?? "").trim();
  const status = String(formData.get("status") ?? "").trim();

  if (!name) return { error: "Informe o nome do assessor." };
  if (!branchId || !UUID_RE.test(branchId)) return { error: "Selecione a praça." };
  if (executiveIdRaw && !UUID_RE.test(executiveIdRaw)) return { error: "Executivo inválido." };
  if (!STATUS_VALUES.has(status)) return { error: "Selecione um status válido." };

  const onboardingStartDate = parseDate(formData.get("onboardingStartDate"));
  if (onboardingStartDate === "invalid") return { error: "Data de entrada inválida." };

  const commissionRate = parseCommission(formData.get("commissionRate"));
  if (commissionRate === "invalid") return { error: "Comissão inválida." };

  return {
    name,
    branchId,
    executiveId: executiveIdRaw || null,
    status,
    onboardingStartDate,
    commissionRate,
  };
}

/**
 * `42501` é o código Postgres para violação de RLS/permissão insuficiente.
 * Como as actions de assessor não fazem `requireRole` rígido (deixamos a
 * policy `advisors_rw_exec` decidir), esse é o caso esperado quando um
 * executivo tenta mexer em assessor de outra praça.
 */
function isPermissionError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42501" || /row-level security|permission denied/i.test(error.message ?? "");
}

export async function createAdvisor(
  _prev: AdvisorFormState,
  formData: FormData,
): Promise<AdvisorFormState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sem permissão." };

  const parsed = parseInput(formData);
  if ("error" in parsed) return parsed;

  const supabase = await createServerSupabase();

  const { data, error } = await supabase
    .from("advisors")
    .insert({
      name: parsed.name,
      branch_id: parsed.branchId,
      executive_id: parsed.executiveId,
      status: parsed.status,
      onboarding_start_date: parsed.onboardingStartDate,
      commission_rate: parsed.commissionRate,
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("createAdvisor falhou:", error);
    if (isPermissionError(error)) return { error: "Sem permissão para esta praça." };
    return { error: "Não foi possível criar o assessor. Tente novamente." };
  }

  await logAudit(supabase, {
    resource: "advisors",
    resourceId: data.id,
    action: "create",
    newValue: { name: parsed.name, branch_id: parsed.branchId, status: parsed.status },
  });

  revalidatePath("/advisors");
  revalidatePath("/branches");
  return { ok: true };
}

export async function updateAdvisor(
  _prev: AdvisorFormState,
  formData: FormData,
): Promise<AdvisorFormState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sem permissão." };

  const id = String(formData.get("id") ?? "").trim();
  if (!id || !UUID_RE.test(id)) return { error: "Assessor inválido." };

  const parsed = parseInput(formData);
  if ("error" in parsed) return parsed;

  const supabase = await createServerSupabase();

  const { data: oldRow } = await supabase
    .from("advisors")
    .select("name,branch_id,executive_id,status,onboarding_start_date,commission_rate")
    .eq("id", id)
    .single();

  const { data: updated, error } = await supabase
    .from("advisors")
    .update({
      name: parsed.name,
      branch_id: parsed.branchId,
      executive_id: parsed.executiveId,
      status: parsed.status,
      onboarding_start_date: parsed.onboardingStartDate,
      commission_rate: parsed.commissionRate,
    })
    .eq("id", id)
    .select("id");

  if (error) {
    console.error("updateAdvisor falhou:", error);
    if (isPermissionError(error)) return { error: "Sem permissão para esta praça." };
    return { error: "Não foi possível atualizar o assessor. Tente novamente." };
  }

  // RLS em UPDATE filtra silenciosamente pelo USING da policy (retorna zero
  // linhas SEM erro — o 42501 só dispara em WITH CHECK/INSERT). Zero linhas
  // atualizadas = sem permissão sobre este assessor: não registrar auditoria
  // nem revalidar/retornar sucesso.
  if ((updated ?? []).length === 0) {
    return { error: "Sem permissão para esta praça." };
  }

  await logAudit(supabase, {
    resource: "advisors",
    resourceId: id,
    action: "update",
    oldValue: oldRow ?? null,
    newValue: { name: parsed.name, branch_id: parsed.branchId, status: parsed.status },
  });

  revalidatePath("/advisors");
  revalidatePath("/branches");
  return { ok: true };
}
