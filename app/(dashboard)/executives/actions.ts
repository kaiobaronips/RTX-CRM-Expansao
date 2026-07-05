"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { logAudit } from "@/lib/data/audit";

export type ExecutiveFormState = { ok?: true; error?: string };

const STATUS_VALUES = new Set(["hiring", "active", "attention", "replacement", "dismissed"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Os campos de taxa no formulário são preenchidos como "% ao mês" (ex.: 0,2
 * para 0,2%). O banco (numeric(5,4)) guarda a taxa decimal correspondente
 * (0,2% -> 0.002), então dividimos por 100 antes de gravar.
 */
function parseRate(raw: FormDataEntryValue | null): number | null | "invalid" {
  const value = String(raw ?? "").trim();
  if (value === "") return null;
  const n = Number(value);
  if (Number.isNaN(n) || n < 0) return "invalid";
  return n / 100;
}

function parseDate(raw: FormDataEntryValue | null): string | null | "invalid" {
  const value = String(raw ?? "").trim();
  if (value === "") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) return "invalid";
  return value;
}

type ParsedExecutiveInput = {
  name: string;
  branchId: string;
  status: string;
  startDate: string | null;
  managementFeeRate: number | null;
  commissionRate: number | null;
  makeResponsible: boolean;
};

function parseInput(formData: FormData): ParsedExecutiveInput | { error: string } {
  const name = String(formData.get("name") ?? "").trim();
  const branchId = String(formData.get("branchId") ?? "").trim();
  const status = String(formData.get("status") ?? "").trim();
  const makeResponsible = formData.get("makeResponsible") === "on";

  if (!name) return { error: "Informe o nome do executivo." };
  if (!branchId || !UUID_RE.test(branchId)) return { error: "Selecione a praça." };
  if (!STATUS_VALUES.has(status)) return { error: "Selecione um status válido." };

  const startDate = parseDate(formData.get("startDate"));
  if (startDate === "invalid") return { error: "Data de início inválida." };

  const managementFeeRate = parseRate(formData.get("managementFeeRate"));
  if (managementFeeRate === "invalid") return { error: "Fee de gestão inválido." };

  const commissionRate = parseRate(formData.get("commissionRate"));
  if (commissionRate === "invalid") return { error: "Comissão inválida." };

  return { name, branchId, status, startDate, managementFeeRate, commissionRate, makeResponsible };
}

/**
 * Se marcado, vincula o executivo como responsável pela praça — apenas
 * quando a praça ainda não tem um executivo responsável (não sobrescreve).
 */
async function maybeLinkAsResponsible(
  supabase: Awaited<ReturnType<typeof createServerSupabase>>,
  branchId: string,
  executiveId: string,
) {
  const { data: branch } = await supabase
    .from("branches")
    .select("executive_id")
    .eq("id", branchId)
    .single();
  if (branch && !branch.executive_id) {
    await supabase.from("branches").update({ executive_id: executiveId }).eq("id", branchId);
  }
}

export async function createExecutive(
  _prev: ExecutiveFormState,
  formData: FormData,
): Promise<ExecutiveFormState> {
  try {
    await requireRole(["admin"]);
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return { error: "Sem permissão." };
    }
    throw err;
  }

  const parsed = parseInput(formData);
  if ("error" in parsed) return parsed;

  const supabase = await createServerSupabase();

  const { data, error } = await supabase
    .from("executives")
    .insert({
      name: parsed.name,
      branch_id: parsed.branchId,
      status: parsed.status,
      start_date: parsed.startDate,
      management_fee_rate: parsed.managementFeeRate,
      commission_rate: parsed.commissionRate,
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("createExecutive falhou:", error);
    return { error: "Não foi possível criar o executivo. Tente novamente." };
  }

  if (parsed.makeResponsible) {
    await maybeLinkAsResponsible(supabase, parsed.branchId, data.id);
  }

  await logAudit(supabase, {
    resource: "executives",
    resourceId: data.id,
    action: "create",
    newValue: { name: parsed.name, branch_id: parsed.branchId, status: parsed.status },
  });

  revalidatePath("/executives");
  revalidatePath("/branches");
  return { ok: true };
}

export async function updateExecutive(
  _prev: ExecutiveFormState,
  formData: FormData,
): Promise<ExecutiveFormState> {
  try {
    await requireRole(["admin"]);
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return { error: "Sem permissão." };
    }
    throw err;
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id || !UUID_RE.test(id)) return { error: "Executivo inválido." };

  const parsed = parseInput(formData);
  if ("error" in parsed) return parsed;

  const supabase = await createServerSupabase();

  const { data: oldRow } = await supabase
    .from("executives")
    .select("name,branch_id,status,start_date,management_fee_rate,commission_rate")
    .eq("id", id)
    .single();

  const { error } = await supabase
    .from("executives")
    .update({
      name: parsed.name,
      branch_id: parsed.branchId,
      status: parsed.status,
      start_date: parsed.startDate,
      management_fee_rate: parsed.managementFeeRate,
      commission_rate: parsed.commissionRate,
    })
    .eq("id", id);

  if (error) {
    console.error("updateExecutive falhou:", error);
    return { error: "Não foi possível atualizar o executivo. Tente novamente." };
  }

  if (parsed.makeResponsible) {
    await maybeLinkAsResponsible(supabase, parsed.branchId, id);
  }

  await logAudit(supabase, {
    resource: "executives",
    resourceId: id,
    action: "update",
    oldValue: oldRow ?? null,
    newValue: { name: parsed.name, branch_id: parsed.branchId, status: parsed.status },
  });

  revalidatePath("/executives");
  revalidatePath("/branches");
  return { ok: true };
}
