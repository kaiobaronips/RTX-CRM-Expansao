"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { logAudit } from "@/lib/data/audit";
import { LEAD_STATUS_LABELS, FUNNEL_STAGE_LABELS, TEMPERATURE_LABELS } from "./status";

export type LeadFormState = { ok?: true; error?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UFS = new Set([
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
  "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
]);
const PERSON_TYPES = new Set(["pf", "pj"]);
const FUNNEL_STAGE_VALUES = new Set(Object.keys(FUNNEL_STAGE_LABELS));
const LEAD_STATUS_VALUES = new Set(Object.keys(LEAD_STATUS_LABELS));
const TEMPERATURE_VALUES = new Set(Object.keys(TEMPERATURE_LABELS));

function optionalText(formData: FormData, field: string): string | null {
  const value = String(formData.get(field) ?? "").trim();
  return value === "" ? null : value;
}

function parseUuidOptional(formData: FormData, field: string): string | null | "invalid" {
  const value = String(formData.get(field) ?? "").trim();
  if (value === "") return null;
  if (!UUID_RE.test(value)) return "invalid";
  return value;
}

function parseDate(raw: FormDataEntryValue | null): string | null | "invalid" {
  const value = String(raw ?? "").trim();
  if (value === "") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) return "invalid";
  return value;
}

function parseTicket(raw: FormDataEntryValue | null): number | null | "invalid" {
  const value = String(raw ?? "").trim();
  if (value === "") return null;
  const n = Number(value);
  if (Number.isNaN(n) || n < 0) return "invalid";
  return n;
}

type ParsedLeadInput = {
  fullName: string;
  personType: string;
  documentNumber: string | null;
  city: string | null;
  state: string | null;
  branchId: string;
  origin: string | null;
  channel: string | null;
  profile: string | null;
  estimatedCapacity: string | null;
  potentialTicket: number | null;
  declaredInterest: string | null;
  productId: string | null;
  advisorId: string | null;
  executiveId: string | null;
  funnelStage: string;
  leadStatus: string;
  temperature: string;
  nextAction: string | null;
  nextActionDate: string | null;
  commercialNotes: string | null;
  complianceNotes: string | null;
};

function parseInput(formData: FormData): ParsedLeadInput | { error: string } {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const personType = String(formData.get("personType") ?? "pf").trim();
  const branchId = String(formData.get("branchId") ?? "").trim();
  const stateRaw = String(formData.get("state") ?? "").trim().toUpperCase();
  const funnelStage = String(formData.get("funnelStage") ?? "").trim();
  const leadStatus = String(formData.get("leadStatus") ?? "").trim();
  const temperature = String(formData.get("temperature") ?? "").trim();

  if (!fullName) return { error: "Informe o nome do lead." };
  if (!PERSON_TYPES.has(personType)) return { error: "Tipo de pessoa inválido." };
  if (!branchId || !UUID_RE.test(branchId)) return { error: "Selecione a praça." };
  if (stateRaw && !UFS.has(stateRaw)) return { error: "Estado inválido." };
  if (!FUNNEL_STAGE_VALUES.has(funnelStage)) return { error: "Selecione uma etapa do funil válida." };
  if (!LEAD_STATUS_VALUES.has(leadStatus)) return { error: "Selecione um status válido." };
  if (!TEMPERATURE_VALUES.has(temperature)) return { error: "Selecione uma temperatura válida." };

  const productId = parseUuidOptional(formData, "productId");
  if (productId === "invalid") return { error: "Produto inválido." };
  const advisorId = parseUuidOptional(formData, "advisorId");
  if (advisorId === "invalid") return { error: "Assessor inválido." };
  const executiveId = parseUuidOptional(formData, "executiveId");
  if (executiveId === "invalid") return { error: "Executivo inválido." };

  const potentialTicket = parseTicket(formData.get("potentialTicket"));
  if (potentialTicket === "invalid") return { error: "Ticket potencial inválido." };

  const nextActionDate = parseDate(formData.get("nextActionDate"));
  if (nextActionDate === "invalid") return { error: "Data da próxima ação inválida." };

  return {
    fullName,
    personType,
    documentNumber: optionalText(formData, "documentNumber"),
    city: optionalText(formData, "city"),
    state: stateRaw || null,
    branchId,
    origin: optionalText(formData, "origin"),
    channel: optionalText(formData, "channel"),
    profile: optionalText(formData, "profile"),
    estimatedCapacity: optionalText(formData, "estimatedCapacity"),
    potentialTicket,
    declaredInterest: optionalText(formData, "declaredInterest"),
    productId,
    advisorId,
    executiveId,
    funnelStage,
    leadStatus,
    temperature,
    nextAction: optionalText(formData, "nextAction"),
    nextActionDate,
    commercialNotes: optionalText(formData, "commercialNotes"),
    complianceNotes: optionalText(formData, "complianceNotes"),
  };
}

/**
 * `42501` é o código Postgres para violação de RLS/permissão insuficiente.
 * As actions de lead não fazem `requireRole` rígido (deixamos a policy
 * `leads_rw_exec` decidir), esse é o caso esperado quando um executivo tenta
 * mexer em lead de outra praça.
 */
function isPermissionError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42501" || /row-level security|permission denied/i.test(error.message ?? "");
}

function toInsertRow(parsed: ParsedLeadInput) {
  return {
    full_name: parsed.fullName,
    person_type: parsed.personType,
    document_number: parsed.documentNumber,
    city: parsed.city,
    state: parsed.state,
    branch_id: parsed.branchId,
    origin: parsed.origin,
    channel: parsed.channel,
    profile: parsed.profile,
    estimated_capacity: parsed.estimatedCapacity,
    potential_ticket: parsed.potentialTicket,
    declared_interest: parsed.declaredInterest,
    product_id: parsed.productId,
    advisor_id: parsed.advisorId,
    executive_id: parsed.executiveId,
    funnel_stage: parsed.funnelStage,
    lead_status: parsed.leadStatus,
    temperature: parsed.temperature,
    next_action: parsed.nextAction,
    next_action_date: parsed.nextActionDate,
    commercial_notes: parsed.commercialNotes,
    compliance_notes: parsed.complianceNotes,
  };
}

export async function createLead(
  _prev: LeadFormState,
  formData: FormData,
): Promise<LeadFormState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sem permissão." };

  const parsed = parseInput(formData);
  if ("error" in parsed) return parsed;

  const supabase = await createServerSupabase();

  const { data, error } = await supabase
    .from("leads")
    .insert(toInsertRow(parsed))
    .select("id")
    .single();

  if (error || !data) {
    console.error("createLead falhou:", error);
    if (isPermissionError(error)) return { error: "Sem permissão para esta praça." };
    return { error: "Não foi possível criar o lead. Tente novamente." };
  }

  await logAudit(supabase, {
    resource: "leads",
    resourceId: data.id,
    action: "create",
    newValue: { full_name: parsed.fullName, branch_id: parsed.branchId, lead_status: parsed.leadStatus },
  });

  revalidatePath("/leads");
  return { ok: true };
}

export async function updateLead(
  _prev: LeadFormState,
  formData: FormData,
): Promise<LeadFormState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sem permissão." };

  const id = String(formData.get("id") ?? "").trim();
  if (!id || !UUID_RE.test(id)) return { error: "Lead inválido." };

  const parsed = parseInput(formData);
  if ("error" in parsed) return parsed;

  const supabase = await createServerSupabase();

  const { data: oldRow } = await supabase
    .from("leads")
    .select("full_name,branch_id,lead_status,funnel_stage")
    .eq("id", id)
    .single();

  const { data: updated, error } = await supabase
    .from("leads")
    .update(toInsertRow(parsed))
    .eq("id", id)
    .select("id");

  if (error) {
    console.error("updateLead falhou:", error);
    if (isPermissionError(error)) return { error: "Sem permissão para esta praça." };
    return { error: "Não foi possível atualizar o lead. Tente novamente." };
  }

  // RLS em UPDATE filtra silenciosamente pelo USING da policy (retorna zero
  // linhas SEM erro — o 42501 só dispara em WITH CHECK/INSERT). Zero linhas
  // atualizadas = sem permissão sobre este lead: não registrar auditoria nem
  // revalidar/retornar sucesso.
  if ((updated ?? []).length === 0) {
    return { error: "Sem permissão para esta praça." };
  }

  await logAudit(supabase, {
    resource: "leads",
    resourceId: id,
    action: "update",
    oldValue: oldRow ?? null,
    newValue: { full_name: parsed.fullName, branch_id: parsed.branchId, lead_status: parsed.leadStatus },
  });

  revalidatePath("/leads");
  return { ok: true };
}
