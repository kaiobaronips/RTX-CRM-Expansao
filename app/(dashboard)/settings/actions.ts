"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile, requireRole } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/data/audit";
import { EDITABLE_STAGES, updateStageProbabilities } from "@/lib/data/stage-probabilities";

export type CreateUserState = { ok?: true; error?: string };
export type ToggleUserState = { ok?: true; error?: string };
export type UpdateProbabilitiesState = { ok?: true; error?: string };

const ROLE_VALUES = new Set(["admin", "direction", "executive"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Cria um usuário via Admin API (auth.users) e o respectivo `profiles`.
 *
 * O insert em `profiles` usa o cliente admin (bypassa RLS) porque esta action
 * já é admin-gated pelo `requireRole` acima — não há caminho para chamar este
 * insert sem passar antes pela checagem de papel.
 */
export async function createUser(
  _prev: CreateUserState,
  formData: FormData,
): Promise<CreateUserState> {
  try {
    await requireRole(["admin"]);
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return { error: "Sem permissão." };
    }
    throw err;
  }

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "").trim();

  if (!name) return { error: "Informe o nome." };
  if (!email || !EMAIL_RE.test(email)) return { error: "E-mail inválido." };
  if (password.length < 8) return { error: "A senha temporária deve ter ao menos 8 caracteres." };
  if (!ROLE_VALUES.has(role)) return { error: "Selecione um papel válido." };

  const admin = createAdminSupabase();

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (createError || !created?.user) {
    console.error("createUser (admin API) falhou:", createError);
    if (/already/i.test(createError?.message ?? "")) {
      return { error: "E-mail já cadastrado." };
    }
    return { error: "Não foi possível criar o usuário. Tente novamente." };
  }

  // Desfaz o usuário de auth criado para não deixar uma conta órfã sem
  // profile. Best-effort: se o rollback também falhar, loga para o órfão
  // ficar visível e ser removido manualmente.
  async function rollbackAuthUser(userId: string) {
    try {
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) console.error("createUser: rollback deleteUser falhou:", error);
    } catch (err) {
      console.error("createUser: rollback deleteUser falhou:", err);
    }
  }

  const { data: roleRow } = await admin.from("roles").select("id").eq("name", role).single();
  if (!roleRow) {
    console.error("createUser: papel não encontrado no banco:", role);
    await rollbackAuthUser(created.user.id);
    return { error: "Papel inválido." };
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: created.user.id,
    name,
    email,
    role_id: roleRow.id,
    status: "active",
  });

  if (profileError) {
    console.error("createUser: insert em profiles falhou:", profileError);
    await rollbackAuthUser(created.user.id);
    return { error: "Não foi possível criar o usuário. Tente novamente." };
  }

  const supabase = await createServerSupabase();
  await logAudit(supabase, {
    resource: "users",
    resourceId: created.user.id,
    action: "create",
    newValue: { email, role },
  });

  revalidatePath("/settings");
  return { ok: true };
}

export async function toggleUserStatus(
  _prev: ToggleUserState,
  formData: FormData,
): Promise<ToggleUserState> {
  let profile;
  try {
    profile = await requireRole(["admin"]);
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return { error: "Sem permissão." };
    }
    throw err;
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id || !UUID_RE.test(id)) return { error: "Usuário inválido." };

  if (id === profile.id) {
    return { error: "Você não pode inativar a si mesmo." };
  }

  const supabase = await createServerSupabase();

  const { data: current } = await supabase.from("profiles").select("status").eq("id", id).single();
  if (!current) return { error: "Usuário não encontrado." };

  const nextStatus = current.status === "active" ? "inactive" : "active";

  const { data: updated, error } = await supabase
    .from("profiles")
    .update({ status: nextStatus })
    .eq("id", id)
    .select("id");

  // Padrão anti-silent-RLS do projeto: UPDATE sob RLS filtra silenciosamente
  // pelo USING da policy (zero linhas, sem erro) quando não há permissão.
  if (error || (updated ?? []).length === 0) {
    console.error("toggleUserStatus falhou:", error);
    return { error: "Não foi possível atualizar o status. Tente novamente." };
  }

  await logAudit(supabase, {
    resource: "users",
    resourceId: id,
    action: nextStatus === "active" ? "activate" : "deactivate",
    oldValue: { status: current.status },
    newValue: { status: nextStatus },
  });

  revalidatePath("/settings");
  return { ok: true };
}

/**
 * Governança de probabilidades do funil: Admin/Diretoria. A checagem de papel
 * aqui é só a primeira camada — a escrita real em `updateStageProbabilities`
 * é RLS-delegada (`stage_prob_write`/`is_direction_or_admin()`), então mesmo
 * que este early-return seja contornado a policy do banco barra a escrita.
 */
export async function updateProbabilitiesAction(
  _prev: UpdateProbabilitiesState,
  formData: FormData,
): Promise<UpdateProbabilitiesState> {
  const profile = await getCurrentProfile();
  if (!profile || (profile.role !== "admin" && profile.role !== "direction")) {
    return { error: "Sem permissão." };
  }

  const rows = EDITABLE_STAGES.map((stage) => ({
    stage,
    probability: Number(formData.get(`prob_${stage}`)),
  }));

  if (rows.some((r) => Number.isNaN(r.probability))) {
    return { error: "Informe um número válido para cada etapa." };
  }

  const supabase = await createServerSupabase();
  const result = await updateStageProbabilities(supabase, rows);
  if ("error" in result) return result;

  revalidatePath("/settings");
  revalidatePath("/pipeline");
  return { ok: true };
}
