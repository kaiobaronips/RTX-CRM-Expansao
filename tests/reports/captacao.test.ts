import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { captacaoReport } from "@/lib/reports/captacao";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const PASSWORD = "captacao-report-test-pass-1234";

const adminEmail = "captacao-report-admin@rtx.test";

let adminClient: SupabaseClient<Database>;
let adminUserId: string;
let branchId: string;
let executiveId: string;
let advisorId: string;
let investorId: string;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}
function firstDayOfMonth(ref: Date): string {
  return `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}-01`;
}
function midMonth(ref: Date): string {
  return `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}-15`;
}
function firstDayPrevMonth(ref: Date): string {
  const prev = new Date(ref.getFullYear(), ref.getMonth() - 1, 1);
  return `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-01`;
}

const ref = new Date();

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
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminUserId},'Captação Report Admin',${adminEmail},${adminRole.id})`;

  adminClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const adminSignIn = await adminClient.auth.signInWithPassword({ email: adminEmail, password: PASSWORD });
  if (adminSignIn.error) throw adminSignIn.error;

  const [branch] = await sql`
    insert into public.branches (name, tier, status, start_date)
    values ('Captação Report Teste', 'A', 'active', '2026-01-01')
    returning id`;
  branchId = branch.id;

  const [executive] = await sql`
    insert into public.executives (branch_id, name)
    values (${branchId}, 'Captação Report Exec')
    returning id`;
  executiveId = executive.id;

  const [advisor] = await sql`
    insert into public.advisors (branch_id, name)
    values (${branchId}, 'Captação Report Assessor')
    returning id`;
  advisorId = advisor.id;

  const [investor] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Captação Report Cotista', 0, 0, 'active')
    returning id`;
  investorId = investor.id;

  const monthStart = firstDayOfMonth(ref);
  const monthMid = midMonth(ref);
  const prevMonth = firstDayPrevMonth(ref);

  // 2 aportes no mês corrente (dentro do período padrão)
  await sql`
    insert into public.capital_contributions (investor_id, branch_id, executive_id, advisor_id, amount, contribution_date, status)
    values (${investorId}, ${branchId}, ${executiveId}, ${advisorId}, 300000, ${monthStart}, 'confirmed')`;
  await sql`
    insert into public.capital_contributions (investor_id, branch_id, executive_id, advisor_id, amount, contribution_date, status)
    values (${investorId}, ${branchId}, ${executiveId}, ${advisorId}, 200000, ${monthMid}, 'confirmed')`;

  // 1 aporte FORA do período (mês anterior) — deve ser excluído
  await sql`
    insert into public.capital_contributions (investor_id, branch_id, executive_id, advisor_id, amount, contribution_date, status)
    values (${investorId}, ${branchId}, ${executiveId}, ${advisorId}, 999999, ${prevMonth}, 'confirmed')`;
});

afterAll(async () => {
  await sql`delete from public.capital_contributions where branch_id = ${branchId}`;
  await sql`delete from public.investors where branch_id = ${branchId}`;
  await sql`delete from public.advisors where branch_id = ${branchId}`;
  await sql`delete from public.executives where branch_id = ${branchId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from auth.users where id = ${adminUserId}`;
  await sql.end();
});

describe("captacaoReport", () => {
  it("uma linha por aporte no período (mês corrente), exclui aportes fora e soma meta.totals.amount", async () => {
    const result = await captacaoReport.run(adminClient, { branchId });

    expect(result.columns.map((c) => c.key)).toEqual([
      "date",
      "branch",
      "executive",
      "advisor",
      "investor",
      "product",
      "amount",
    ]);

    // 2 aportes no período; o do mês anterior fica de fora
    expect(result.rows).toHaveLength(2);
    expect(result.rows.map((r) => r.amount)).not.toContain(999999);

    const amounts = result.rows.map((r) => Number(r.amount));
    expect(amounts.reduce((a, b) => a + b, 0)).toBe(500000);
    expect(result.meta?.totals?.amount).toBe(500000);

    // ordenação por data desc
    const dates = result.rows.map((r) => String(r.date));
    expect([...dates]).toEqual([...dates].sort((a, b) => b.localeCompare(a)));

    const row = result.rows[0];
    expect(row.branch).toBe("Captação Report Teste");
    expect(row.executive).toBe("Captação Report Exec");
    expect(row.advisor).toBe("Captação Report Assessor");
    expect(row.investor).toBe("Captação Report Cotista");
  });

  it("exclui aporte fora do período explícito e mantém somente o do período informado", async () => {
    const prevMonthKey = firstDayPrevMonth(ref);
    const result = await captacaoReport.run(adminClient, {
      branchId,
      periodStart: prevMonthKey,
      periodEnd: prevMonthKey,
    });

    // apenas o aporte do mês anterior
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].amount).toBe(999999);
    expect(result.meta?.totals?.amount).toBe(999999);
  });
});
