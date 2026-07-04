// Cria/garante o admin local. Uso:
//   SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=... \
//   ADMIN_EMAIL=admin@rtx.local ADMIN_PASSWORD=... node scripts/seed-admin.mjs
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

const url = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const dbUrl = process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const email = process.env.ADMIN_EMAIL ?? "admin@rtx.local";
const generatedPassword = !process.env.ADMIN_PASSWORD;
const password = process.env.ADMIN_PASSWORD ?? crypto.randomUUID().slice(0, 12);
if (!key) { console.error("SUPABASE_SERVICE_ROLE_KEY obrigatório"); process.exit(1); }

const admin = createClient(url, key);
const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
let userId = created?.user?.id;
if (error) {
  if (!/already/i.test(error.message)) { console.error(error.message); process.exit(1); }
  const { data } = await admin.auth.admin.listUsers();
  userId = data.users.find((u) => u.email === email)?.id;
}
const sql = postgres(dbUrl, { max: 1 });
const [role] = await sql`select id from public.roles where name = 'admin'`;
await sql`insert into public.profiles (id, name, email, role_id)
          values (${userId}, 'Administrador Geral', ${email}, ${role.id})
          on conflict (id) do update set role_id = ${role.id}, status = 'active'`;
await sql.end();
// Segurança: nunca ecoar senha vinda do ambiente (só a gerada, que o operador precisa conhecer).
console.log(
  generatedPassword
    ? `Admin pronto: ${email} / senha gerada: ${password}`
    : `Admin pronto: ${email} (senha definida via ADMIN_PASSWORD — não exibida)`,
);
