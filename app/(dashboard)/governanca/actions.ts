"use server";

import { revalidatePath } from "next/cache";
import { requireRole, getCurrentProfile } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { generateWeeklyReports } from "@/lib/data/weekly-reports";
import { sendWeeklyDigest } from "@/lib/data/weekly-digest";
import { isoWeekRange } from "@/lib/formulas/weekly";
import { createServerSupabase } from "@/lib/supabase/server";
import { getEmailSender } from "@/lib/email/resend";
import { createDecision, updateDecision } from "@/lib/data/governance-decisions";

export type WeeklyActionState = { ok?: true; error?: string; generated?: number };
export type DecisionActionState = { ok?: true; error?: string };
export type SendDigestState = { ok?: true; error?: string; recipients?: number };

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

/**
 * Envio do digest é caminho privilegiado (envia email para admin/diretoria):
 * requireRole ANTES de qualquer leitura/envio.
 */
export async function sendDigestAction(
  _prev: SendDigestState,
  formData: FormData,
): Promise<SendDigestState> {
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

  const sender = getEmailSender();
  if (!sender) return { error: "Email não configurado (defina RESEND_API_KEY e RESEND_FROM)." };

  const supabase = await createServerSupabase();
  const r = await sendWeeklyDigest({ supabase, sender, week: weekStart, weekEnd, actorId });

  revalidatePath("/governanca");
  return "error" in r ? { error: r.error } : { ok: true, recipients: r.recipients };
}

export async function createDecisionAction(
  _prev: DecisionActionState,
  formData: FormData,
): Promise<DecisionActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sem permissão." };

  const weekStart = String(formData.get("weekStart") ?? "");
  const branchIdRaw = String(formData.get("branchId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const responsibleUserIdRaw = String(formData.get("responsibleUserId") ?? "");
  const nextStepRaw = String(formData.get("nextStep") ?? "");
  const dueDateRaw = String(formData.get("dueDate") ?? "");

  const supabase = await createServerSupabase();
  const r = await createDecision(supabase, {
    weekStart,
    branchId: branchIdRaw === "" ? null : branchIdRaw,
    decision,
    responsibleUserId: responsibleUserIdRaw === "" ? null : responsibleUserIdRaw,
    nextStep: nextStepRaw === "" ? null : nextStepRaw,
    dueDate: dueDateRaw === "" ? null : dueDateRaw,
  });

  revalidatePath("/governanca");
  return "error" in r ? { error: r.error } : { ok: true };
}

export async function updateDecisionAction(
  _prev: DecisionActionState,
  formData: FormData,
): Promise<DecisionActionState> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Sem permissão." };

  const id = String(formData.get("id") ?? "");
  const branchIdRaw = String(formData.get("branchId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const responsibleUserIdRaw = String(formData.get("responsibleUserId") ?? "");
  const nextStepRaw = String(formData.get("nextStep") ?? "");
  const dueDateRaw = String(formData.get("dueDate") ?? "");
  const status = String(formData.get("status") ?? "");

  const supabase = await createServerSupabase();
  const r = await updateDecision(supabase, {
    id,
    decision,
    branchId: branchIdRaw === "" ? null : branchIdRaw,
    responsibleUserId: responsibleUserIdRaw === "" ? null : responsibleUserIdRaw,
    nextStep: nextStepRaw === "" ? null : nextStepRaw,
    dueDate: dueDateRaw === "" ? null : dueDateRaw,
    ...(status !== "" ? { status } : {}),
  });

  revalidatePath("/governanca");
  return "error" in r ? { error: r.error } : { ok: true };
}
