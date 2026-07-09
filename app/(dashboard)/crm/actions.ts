"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile, requireRole } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { getDb } from "@/lib/db";
import { logAudit } from "@/lib/data/audit";
import { registerContribution } from "@/lib/data/contributions";
import { ACTIVE_FUNNEL_STAGES, stageProbability, type FunnelStage } from "@/lib/formulas/pipeline";

export type CrmActionState = { ok?: true; error?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * `42501` é o código Postgres para violação de RLS/permissão insuficiente
 * (mesmo padrão de app/(dashboard)/leads/actions.ts).
 */
function isPermissionError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42501" || /row-level security|permission denied/i.test(error.message ?? "");
}

function parseAmount(raw: FormDataEntryValue | null): number | "invalid" {
  const value = Number(String(raw ?? "").trim());
  if (Number.isNaN(value) || value <= 0) return "invalid";
  return value;
}

function parseDateStrict(raw: FormDataEntryValue | null): string | "invalid" {
  const value = String(raw ?? "").trim();
  if (!DATE_RE.test(value) || Number.isNaN(Date.parse(value))) return "invalid";
  return value;
}

function parseDateOptional(raw: FormDataEntryValue | null): string | null | "invalid" {
  const value = String(raw ?? "").trim();
  if (value === "") return null;
  if (!DATE_RE.test(value) || Number.isNaN(Date.parse(value))) return "invalid";
  return value;
}

export async function createOpportunity(
  _prev: CrmActionState,
  formData: FormData,
): Promise<CrmActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sem permissão." };

  const leadId = String(formData.get("leadId") ?? "").trim();
  if (!leadId || !UUID_RE.test(leadId)) return { error: "Selecione o lead." };

  const potentialValue = parseAmount(formData.get("potentialValue"));
  if (potentialValue === "invalid") {
    return { error: "Informe um valor potencial maior que zero." };
  }

  const expectedCloseDate = parseDateOptional(formData.get("expectedCloseDate"));
  if (expectedCloseDate === "invalid") return { error: "Data prevista inválida." };

  const supabase = await createServerSupabase();

  const { data: lead, error: leadError } = await supabase
    .from("leads")
    .select("branch_id,executive_id,advisor_id")
    .eq("id", leadId)
    .single();

  if (leadError || !lead) {
    return { error: "Sem permissão." };
  }

  const { data, error } = await supabase
    .from("opportunities")
    .insert({
      lead_id: leadId,
      branch_id: lead.branch_id,
      executive_id: lead.executive_id,
      advisor_id: lead.advisor_id,
      potential_value: potentialValue,
      expected_close_date: expectedCloseDate,
      stage: "lead_generated",
      probability: stageProbability("lead_generated"),
      status: "open",
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("createOpportunity falhou:", error);
    if (isPermissionError(error)) return { error: "Sem permissão para esta praça." };
    return { error: "Não foi possível criar a oportunidade. Tente novamente." };
  }

  await logAudit(supabase, {
    resource: "opportunities",
    resourceId: data.id,
    action: "create",
    newValue: { lead_id: leadId, branch_id: lead.branch_id, potential_value: potentialValue },
  });

  revalidatePath("/crm");
  return { ok: true };
}

export async function moveOpportunityStage(
  _prev: CrmActionState,
  formData: FormData,
): Promise<CrmActionState> {
  const id = String(formData.get("id") ?? "").trim();
  const direction = String(formData.get("direction") ?? "").trim();
  if (!id || !UUID_RE.test(id)) return { error: "Oportunidade inválida." };
  if (direction !== "next" && direction !== "prev") return { error: "Direção inválida." };

  const supabase = await createServerSupabase();

  const { data: opportunity, error: fetchError } = await supabase
    .from("opportunities")
    .select("stage")
    .eq("id", id)
    .single();

  if (fetchError || !opportunity) {
    return { error: "Oportunidade não encontrada ou sem permissão." };
  }

  const currentIndex = ACTIVE_FUNNEL_STAGES.indexOf(opportunity.stage as FunnelStage);
  if (currentIndex === -1) {
    return { error: "Oportunidade já encerrada." };
  }

  const nextIndex =
    direction === "next"
      ? Math.min(currentIndex + 1, ACTIVE_FUNNEL_STAGES.length - 1)
      : Math.max(currentIndex - 1, 0);

  if (nextIndex === currentIndex) {
    return { ok: true }; // já está na ponta do funil ativo — nada a fazer
  }

  const newStage = ACTIVE_FUNNEL_STAGES[nextIndex];

  const { data: updated, error } = await supabase
    .from("opportunities")
    .update({ stage: newStage, probability: stageProbability(newStage) })
    .eq("id", id)
    .select("id");

  if (error) {
    console.error("moveOpportunityStage falhou:", error);
    return { error: "Não foi possível mover a oportunidade." };
  }
  // RLS em UPDATE filtra silenciosamente pelo USING da policy (zero linhas,
  // sem erro) — mesmo padrão de app/(dashboard)/leads/actions.ts.
  if ((updated ?? []).length === 0) {
    return { error: "Sem permissão para esta praça." };
  }

  await logAudit(supabase, {
    resource: "opportunities",
    resourceId: id,
    action: "update",
    oldValue: { stage: opportunity.stage },
    newValue: { stage: newStage },
  });

  revalidatePath("/crm");
  return { ok: true };
}

export async function winOpportunity(
  _prev: CrmActionState,
  formData: FormData,
): Promise<CrmActionState> {
  let actorId: string;
  try {
    const profile = await requireRole(["admin"]);
    actorId = profile.id;
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return { error: "Registro de aporte é feito pelo Administrador." };
    }
    throw err;
  }

  const opportunityId = String(formData.get("opportunityId") ?? "").trim();
  const branchId = String(formData.get("branchId") ?? "").trim();
  if (!opportunityId || !UUID_RE.test(opportunityId)) return { error: "Oportunidade inválida." };
  if (!branchId || !UUID_RE.test(branchId)) return { error: "Praça inválida." };

  const amount = parseAmount(formData.get("amount"));
  if (amount === "invalid") return { error: "Informe um valor de aporte maior que zero." };

  const contributionDate = parseDateStrict(formData.get("contributionDate"));
  if (contributionDate === "invalid") return { error: "Informe a data do aporte." };

  const productIdRaw = String(formData.get("productId") ?? "").trim();
  if (productIdRaw && !UUID_RE.test(productIdRaw)) return { error: "Produto inválido." };
  const productId = productIdRaw || null;

  const advisorIdRaw = String(formData.get("advisorId") ?? "").trim();
  if (advisorIdRaw && !UUID_RE.test(advisorIdRaw)) return { error: "Assessor inválido." };
  const advisorIdFromForm = advisorIdRaw || null;

  // Session client: o ator já é admin (requireRole acima) e a policy
  // `opportunities_admin`/`leads_admin` libera leitura total — não precisa de
  // service role para este fetch.
  const supabase = await createServerSupabase();

  const { data: opportunity, error: fetchError } = await supabase
    .from("opportunities")
    .select("lead_id,branch_id,status,executive_id,advisor_id")
    .eq("id", opportunityId)
    .single();

  if (fetchError || !opportunity) {
    return { error: "Oportunidade não encontrada." };
  }

  // Idempotência do dinheiro: só integraliza oportunidade ABERTA. Um segundo
  // submit (duplo clique, retry da server action, reenvio pelo histórico) numa
  // oportunidade já ganha criaria um novo cotista + aporte e somaria a meta de
  // novo. `registerContribution` não é idempotente, então o guard fica aqui.
  if (opportunity.status !== "open") {
    return { error: "Esta oportunidade já foi encerrada." };
  }

  try {
    await registerContribution(getDb(), {
      leadId: opportunity.lead_id,
      opportunityId,
      branchId: opportunity.branch_id,
      productId,
      amount,
      contributionDate,
      actorId,
      executiveId: opportunity.executive_id,
      advisorId: advisorIdFromForm ?? opportunity.advisor_id,
    });
  } catch (err) {
    console.error("winOpportunity falhou:", err);
    return { error: "Não foi possível registrar a integralização. Tente novamente." };
  }

  revalidatePath("/crm");
  revalidatePath("/dashboard");
  revalidatePath("/branches");
  return { ok: true };
}

export async function loseOpportunity(
  _prev: CrmActionState,
  formData: FormData,
): Promise<CrmActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sem permissão." };

  const id = String(formData.get("id") ?? "").trim();
  if (!id || !UUID_RE.test(id)) return { error: "Oportunidade inválida." };

  const lostReason = String(formData.get("lostReason") ?? "").trim() || null;

  const supabase = await createServerSupabase();

  const { data: updated, error } = await supabase
    .from("opportunities")
    .update({ stage: "closed_lost", status: "lost", probability: 0, lost_reason: lostReason })
    .eq("id", id)
    .select("id");

  if (error) {
    console.error("loseOpportunity falhou:", error);
    if (isPermissionError(error)) return { error: "Sem permissão para esta praça." };
    return { error: "Não foi possível registrar a perda. Tente novamente." };
  }
  if ((updated ?? []).length === 0) {
    return { error: "Sem permissão para esta praça." };
  }

  await logAudit(supabase, {
    resource: "opportunities",
    resourceId: id,
    action: "update",
    newValue: { stage: "closed_lost", status: "lost", lost_reason: lostReason },
  });

  revalidatePath("/crm");
  return { ok: true };
}
