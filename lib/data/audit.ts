import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/types";

export type AuditInput = {
  resource: string;
  resourceId?: string | null;
  action: string;
  oldValue?: Json | null;
  newValue?: Json | null;
};

/**
 * Grava um registro de auditoria via cliente Supabase (RLS-scoped).
 * A policy `audit_insert` exige `user_id = auth.uid()`, por isso buscamos o
 * usuário autenticado e incluímos `user_id` explicitamente no insert.
 */
export async function logAudit(
  supabase: SupabaseClient<Database>,
  input: AuditInput,
): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return; // sem sessão: RLS bloquearia o insert de qualquer forma

  await supabase.from("audit_logs").insert({
    user_id: user.id,
    resource: input.resource,
    resource_id: input.resourceId ?? null,
    action: input.action,
    old_value: input.oldValue ?? null,
    new_value: input.newValue ?? null,
  });
}
