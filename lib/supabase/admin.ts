import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

/**
 * Cliente Supabase com a service_role key — bypassa RLS. Uso restrito a
 * Server Actions gated por `requireRole(["admin"])` (nunca em Server/Client
 * Components regulares, e nunca no browser).
 */
export function createAdminSupabase() {
  if (typeof window !== "undefined") {
    throw new Error("createAdminSupabase não pode ser usado no browser.");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY (ou NEXT_PUBLIC_SUPABASE_URL) ausente no ambiente.",
    );
  }

  return createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
