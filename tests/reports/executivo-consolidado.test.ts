import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { executivoConsolidadoReport } from "@/lib/reports/executivo-consolidado";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const PASSWORD = "exec-consolidado-test-pass-1234";

const adminEmail = "exec-consolidado-admin@rtx.test";

let adminClient: SupabaseClient<Database>;
let adminUserId: string;
let branchId: string;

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

  const { data: adminUser, error: adminErr } = await admin.auth.admin.createUser({
    email: adminEmail,
    password: PASSWORD,
    email_confirm: true,
  });
  if (adminErr || !adminUser.user) {
    throw adminErr ?? new Error("falha ao criar usuário admin de teste");
  }
  adminUserId = adminUser.user.id;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminUserId},'Exec Consolidado Admin',${adminEmail},${adminRole.id})`;

  adminClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const adminSignIn = await adminClient.auth.signInWithPassword({
    email: adminEmail,
    password: PASSWORD,
  });
  if (adminSignIn.error) throw adminSignIn.error;

  const ref = new Date();
  const monthStart = firstDayOfMonth(ref);
  const monthEnd = lastDayOfMonth(ref);

  const [branch] = await sql`
    insert into public.branches (name, tier, status, start_date)
    values ('Executivo Consolidado Teste', 'A', 'active', ${monthStart})
    returning id`;
  branchId = branch.id;

  const [inv1] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Investidor Um', 800000, 800000, 'active')
    returning id`;
  const [inv2] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Investidor Dois', 200000, 200000, 'active')
    returning id`;

  await sql`
    insert into public.capital_contributions (investor_id, branch_id, amount, contribution_date, status)
    values (${inv1.id}, ${branchId}, 700000, ${monthStart}, 'confirmed')`;
  await sql`
    insert into public.capital_contributions (investor_id, branch_id, amount, contribution_date, status)
    values (${inv2.id}, ${branchId}, 300000, ${monthEnd}, 'confirmed')`;

  await sql`
    insert into public.goals (branch_id, period_type, period_start, period_end, target_amount)
    values (${branchId}, 'month', ${monthStart}, ${monthEnd}, 1000000)`;
});

afterAll(async () => {
  await sql`delete from public.capital_contributions where branch_id = ${branchId}`;
  await sql`delete from public.goals where branch_id = ${branchId}`;
  await sql`delete from public.investors where branch_id = ${branchId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from auth.users where id = ${adminUserId}`;
  await sql.end();
});

describe("executivoConsolidadoReport", () => {
  it("retorna colunas exatas, 1 linha da praça + total, AUM/captação/meta/cotistas corretos", async () => {
    const result = await executivoConsolidadoReport.run(adminClient, { branchId });

    expect(result.columns.map((c) => c.key)).toEqual([
      "branch",
      "aum",
      "captacao",
      "meta",
      "atingimento",
      "cotistas",
      "ticket",
      "semaforo",
    ]);

    const branchRow = result.rows.find((r) => r.branch === "Executivo Consolidado Teste");
    expect(branchRow).toBeDefined();
    expect(branchRow!.aum).toBe(1000000);
    expect(branchRow!.captacao).toBe(1000000);
    expect(branchRow!.meta).toBe(1000000);
    expect(branchRow!.cotistas).toBe(2);
    expect(branchRow!.ticket).toBe(500000);
    expect(typeof branchRow!.semaforo).toBe("string");

    const totalRow = result.rows.find((r) => r.branch === "Total");
    expect(totalRow).toBeDefined();
    expect(totalRow!.aum).toBe(1000000);
    expect(totalRow!.captacao).toBe(1000000);
    expect(totalRow!.meta).toBe(1000000);
    expect(totalRow!.cotistas).toBe(2);

    expect(result.meta?.totals?.aum).toBe(1000000);
    expect(result.meta?.totals?.captacao).toBe(1000000);
    expect(result.meta?.totals?.meta).toBe(1000000);
  });
});
