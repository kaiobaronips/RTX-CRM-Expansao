import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { porPracaReport } from "@/lib/reports/por-praca";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const PASSWORD = "por-praca-test-pass-1234";

const adminEmail = "por-praca-admin@rtx.test";
const execAEmail = "por-praca-exec-a@rtx.test";
const execBEmail = "por-praca-exec-b@rtx.test";

let adminClient: SupabaseClient<Database>;
let execAClient: SupabaseClient<Database>;
let adminUserId: string;
let execAUserId: string;
let execBUserId: string;
let branchAId: string;
let branchBId: string;
let executiveAId: string;
let executiveBId: string;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function firstDayOfMonth(ref: Date): string {
  return `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}-01`;
}

function lastDayOfMonth(ref: Date): string {
  const lastDate = new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate();
  return `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}-${pad(lastDate)}`;
}

beforeAll(async () => {
  const admin = createAdminSupabase();
  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  const [execRole] = await sql`select id from public.roles where name='executive'`;

  const { data: adminUser, error: adminErr } = await admin.auth.admin.createUser({
    email: adminEmail,
    password: PASSWORD,
    email_confirm: true,
  });
  if (adminErr || !adminUser.user) {
    throw adminErr ?? new Error("falha ao criar usuário admin de teste");
  }
  adminUserId = adminUser.user.id;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminUserId},'Por Praça Admin',${adminEmail},${adminRole.id})`;

  const { data: execAUser, error: execAErr } = await admin.auth.admin.createUser({
    email: execAEmail,
    password: PASSWORD,
    email_confirm: true,
  });
  if (execAErr || !execAUser.user) {
    throw execAErr ?? new Error("falha ao criar usuário executivo A de teste");
  }
  execAUserId = execAUser.user.id;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execAUserId},'Por Praça Exec A',${execAEmail},${execRole.id})`;

  const { data: execBUser, error: execBErr } = await admin.auth.admin.createUser({
    email: execBEmail,
    password: PASSWORD,
    email_confirm: true,
  });
  if (execBErr || !execBUser.user) {
    throw execBErr ?? new Error("falha ao criar usuário executivo B de teste");
  }
  execBUserId = execBUser.user.id;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execBUserId},'Por Praça Exec B',${execBEmail},${execRole.id})`;

  adminClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const adminSignIn = await adminClient.auth.signInWithPassword({
    email: adminEmail,
    password: PASSWORD,
  });
  if (adminSignIn.error) throw adminSignIn.error;

  execAClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const execASignIn = await execAClient.auth.signInWithPassword({
    email: execAEmail,
    password: PASSWORD,
  });
  if (execASignIn.error) throw execASignIn.error;

  const ref = new Date();
  const monthStart = firstDayOfMonth(ref);
  const monthEnd = lastDayOfMonth(ref);

  const [branchA] = await sql`
    insert into public.branches (name, tier, status, start_date)
    values ('Por Praça Teste A', 'A', 'active', ${monthStart})
    returning id`;
  branchAId = branchA.id;

  const [branchB] = await sql`
    insert into public.branches (name, tier, status, start_date)
    values ('Por Praça Teste B', 'B', 'active', ${monthStart})
    returning id`;
  branchBId = branchB.id;

  const [execA] = await sql`
    insert into public.executives (user_id, branch_id, name, status)
    values (${execAUserId}, ${branchAId}, 'Por Praça Exec A', 'active')
    returning id`;
  executiveAId = execA.id;

  const [execB] = await sql`
    insert into public.executives (user_id, branch_id, name, status)
    values (${execBUserId}, ${branchBId}, 'Por Praça Exec B', 'active')
    returning id`;
  executiveBId = execB.id;

  const [inv1] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchAId}, 'Investidor Um', 800000, 800000, 'active')
    returning id`;
  const [inv2] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchAId}, 'Investidor Dois', 200000, 200000, 'active')
    returning id`;

  await sql`
    insert into public.capital_contributions (investor_id, branch_id, amount, contribution_date, status)
    values (${inv1.id}, ${branchAId}, 700000, ${monthStart}, 'confirmed')`;
  await sql`
    insert into public.capital_contributions (investor_id, branch_id, amount, contribution_date, status)
    values (${inv2.id}, ${branchAId}, 300000, ${monthEnd}, 'confirmed')`;

  await sql`
    insert into public.goals (branch_id, period_type, period_start, period_end, target_amount)
    values (${branchAId}, 'month', ${monthStart}, ${monthEnd}, 1000000)`;
});

afterAll(async () => {
  await sql`delete from public.capital_contributions where branch_id in (${branchAId},${branchBId})`;
  await sql`delete from public.goals where branch_id in (${branchAId},${branchBId})`;
  await sql`delete from public.investors where branch_id in (${branchAId},${branchBId})`;
  await sql`delete from public.executives where id in (${executiveAId},${executiveBId})`;
  await sql`delete from public.branches where id in (${branchAId},${branchBId})`;
  await sql`delete from auth.users where id in (${adminUserId},${execAUserId},${execBUserId})`;
  await sql.end();
});

describe("porPracaReport", () => {
  it("retorna colunas exatas e uma linha por praça com tier/status/aum/captação/meta/realizado/cobertura corretos", async () => {
    const result = await porPracaReport.run(adminClient, { branchId: branchAId });

    expect(result.columns.map((c) => c.key)).toEqual([
      "branch",
      "tier",
      "status",
      "aum",
      "captacao",
      "meta",
      "realizado",
      "atingimento",
      "cobertura",
      "semaforo",
    ]);

    expect(result.rows).toHaveLength(1);
    const row = result.rows[0];
    expect(row.branch).toBe("Por Praça Teste A");
    expect(row.tier).toBe("A");
    expect(row.status).toBe("active");
    expect(row.aum).toBe(1000000);
    expect(row.captacao).toBe(1000000);
    expect(row.meta).toBe(1000000);
    expect(row.realizado).toBe(1000000);
    expect(typeof row.semaforo).toBe("string");
  });

  it("RLS: executivo de outra praça não vê a linha da praça alheia", async () => {
    const result = await porPracaReport.run(execAClient, {});

    const branchNames = result.rows.map((r) => r.branch);
    expect(branchNames).not.toContain("Por Praça Teste B");
    // deve enxergar apenas a própria praça (branch A)
    expect(branchNames).toEqual(["Por Praça Teste A"]);
  });
});
