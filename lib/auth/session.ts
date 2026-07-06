import { createServerSupabase } from "@/lib/supabase/server";

export type RoleName = "admin" | "direction" | "executive";
export type Profile = {
  id: string;
  name: string;
  email: string;
  status: "active" | "inactive";
  role: RoleName;
};

export function mapProfileRow(
  row: { id: string; name: string; email: string; status: string; role_id: string },
  roleName: string,
): Profile {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    status: row.status as Profile["status"],
    role: roleName as RoleName,
  };
}

export async function getCurrentProfile(): Promise<Profile | null> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id,name,email,status,role_id, roles(name)")
    .eq("id", user.id)
    .single();
  if (!data) return null;
  // Usuário inativado = sem acesso (broken access control corrigido em
  // 2026-07-06): trata como sem sessão. O RLS reforça o mesmo no banco
  // (migration 0006 — current_role_name() só devolve papel para ativos).
  if (data.status !== "active") return null;
  const roleName = (data as unknown as { roles: { name: string } }).roles.name;
  return mapProfileRow(data, roleName);
}

export async function requireRole(roles: RoleName[]): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile || !roles.includes(profile.role)) {
    throw new Error("UNAUTHORIZED");
  }
  return profile;
}
