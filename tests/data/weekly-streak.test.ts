import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { weeklyStreakByBranch } from "@/lib/data/weekly-streak";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const PASSWORD = "weeklystreak-test-pass-1234";
const adminEmail = "weeklystreak-admin@rtx.test";

let adminClient: SupabaseClient<Database>;
let adminUserId: string;
let branchId: string;
let emptyBranchId: string;

// Semanas 7 dias apart: 2 mais recentes contíguas below=true, a 3ª (mais antiga) false.
const W_CURR = "2026-07-13";
const W_PREV = "2026-07-06";
const W_OLDER = "2026-06-29";

beforeAll(async () => {
  const admin = createAdminSupabase();

  const [adminRole] = await sql`select id from public.roles where name='admin'`;

  const { data: adminUser, error: adminErr } = await admin.auth.admin.createUser({
    email: adminEmail,
    password: PASSWORD,
    email_confirm: true,
  });
  if (adminErr || !adminUser.user) throw adminErr ?? new Error("falha ao criar usuário admin de teste");
  adminUserId = adminUser.user.id;

  await sql`insert into public.profiles (id, name, email, role_id) values (${adminUserId},'Weeklystreak Admin',${adminEmail},${adminRole.id})`;

  adminClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const adminSignIn = await adminClient.auth.signInWithPassword({ email: adminEmail, password: PASSWORD });
  if (adminSignIn.error) throw adminSignIn.error;

  const [branch] = await sql`
    insert into public.branches (name, tier) values ('Weeklystreak Praça A','A') returning id`;
  branchId = branch.id;

  const [emptyBranch] = await sql`
    insert into public.branches (name, tier) values ('Weeklystreak Praça B','A') returning id`;
  emptyBranchId = emptyBranch.id;

  await sql`
    insert into public.weekly_reports
      (branch_id, week_start, week_end, below_weekly_meta, traffic_light_status)
    values
      (${branchId}, ${W_CURR}, ${W_CURR}, true, 'green'),
      (${branchId}, ${W_PREV}, ${W_PREV}, true, 'green'),
      (${branchId}, ${W_OLDER}, ${W_OLDER}, false, 'green')`;
});

afterAll(async () => {
  await sql`delete from public.weekly_reports where branch_id in (${branchId}, ${emptyBranchId})`;
  await sql`delete from public.branches where id in (${branchId}, ${emptyBranchId})`;
  await sql`delete from auth.users where id = ${adminUserId}`;
  await sql.end();
});

describe("weeklyStreakByBranch", () => {
  it("retorna streak=2 para praça com 2 semanas contíguas abaixo da meta seguidas de 1 acima", async () => {
    const result = await weeklyStreakByBranch(adminClient, [branchId]);
    expect(result.get(branchId)).toBe(2);
  });

  it("praça sem reports fica ausente do map (ou 0)", async () => {
    const result = await weeklyStreakByBranch(adminClient, [emptyBranchId]);
    expect(result.get(emptyBranchId) ?? 0).toBe(0);
  });

  it("branchIds vazio retorna map vazio sem chamar o banco", async () => {
    const result = await weeklyStreakByBranch(adminClient, []);
    expect(result.size).toBe(0);
  });
});
