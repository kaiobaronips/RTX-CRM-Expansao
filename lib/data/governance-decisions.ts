import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/types";
import { logAudit } from "./audit";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = ["open", "done", "canceled"];

/** `42501` é o código Postgres para violação de RLS/permissão insuficiente. */
function isPermissionError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42501" || /row-level security|permission denied/i.test(error.message ?? "");
}

export type CreateDecisionInput = {
  weekStart: string;
  branchId: string | null;
  decision: string;
  responsibleUserId: string | null;
  nextStep: string | null;
  dueDate: string | null;
};

export type UpdateDecisionInput = {
  id: string;
  decision?: string;
  branchId?: string | null;
  responsibleUserId?: string | null;
  nextStep?: string | null;
  dueDate?: string | null;
  status?: string;
};

/**
 * Escrita RLS-delegada: recebe o cliente de sessão (NÃO `getDb()`) — a
 * policy `governance_decisions_write`/`is_direction_or_admin()` decide quem
 * pode gravar. Validação de forma acontece aqui antes de bater no banco; a
 * permissão real é sempre reforçada pelo RLS (zero linhas = negado).
 */
export async function createDecision(
  supabase: SupabaseClient<Database>,
  input: CreateDecisionInput,
): Promise<{ ok: true; id: string } | { error: string }> {
  if (!DATE_RE.test(input.weekStart)) {
    return { error: "Semana inválida." };
  }
  if (input.decision.trim() === "") {
    return { error: "Descreva a decisão." };
  }
  if (input.dueDate !== null && !DATE_RE.test(input.dueDate)) {
    return { error: "Prazo inválido." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("governance_decisions")
    .insert({
      week_start: input.weekStart,
      branch_id: input.branchId,
      decision: input.decision.trim(),
      responsible_user_id: input.responsibleUserId,
      next_step: input.nextStep,
      due_date: input.dueDate,
      status: "open",
      created_by: user?.id ?? null,
    })
    .select("id")
    .single();

  if (error && !isPermissionError(error)) {
    console.error("createDecision falhou:", error);
  }

  if (error || !data) {
    return { error: "Sem permissão." };
  }

  await logAudit(supabase, {
    resource: "governance_decisions",
    resourceId: data.id,
    action: "create",
    newValue: {
      week_start: input.weekStart,
      branch_id: input.branchId,
      decision: input.decision.trim(),
    },
  });

  return { ok: true, id: data.id };
}

export async function updateDecision(
  supabase: SupabaseClient<Database>,
  input: UpdateDecisionInput,
): Promise<{ ok: true } | { error: string }> {
  if (input.status !== undefined && !STATUSES.includes(input.status)) {
    return { error: "Status inválido." };
  }
  if (input.dueDate !== undefined && input.dueDate !== null && !DATE_RE.test(input.dueDate)) {
    return { error: "Prazo inválido." };
  }
  if (input.decision !== undefined && input.decision.trim() === "") {
    return { error: "Descreva a decisão." };
  }

  const patch: Database["public"]["Tables"]["governance_decisions"]["Update"] = {
    updated_at: new Date().toISOString(),
  };
  if (input.decision !== undefined) patch.decision = input.decision.trim();
  if (input.branchId !== undefined) patch.branch_id = input.branchId;
  if (input.responsibleUserId !== undefined) patch.responsible_user_id = input.responsibleUserId;
  if (input.nextStep !== undefined) patch.next_step = input.nextStep;
  if (input.dueDate !== undefined) patch.due_date = input.dueDate;
  if (input.status !== undefined) patch.status = input.status;

  const { data, error } = await supabase
    .from("governance_decisions")
    .update(patch)
    .eq("id", input.id)
    .select("id");

  if (error && !isPermissionError(error)) {
    console.error("updateDecision falhou:", error);
  }

  if (error || (data ?? []).length === 0) {
    return { error: "Sem permissão." };
  }

  await logAudit(supabase, {
    resource: "governance_decisions",
    resourceId: input.id,
    action: "update",
    newValue: patch as unknown as Json,
  });

  return { ok: true };
}
