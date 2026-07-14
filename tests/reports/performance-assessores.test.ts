import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { performanceAssessoresReport } from "@/lib/reports/performance-assessores";
import { expectedAccumulated, attainmentPct } from "@/lib/formulas/metas";
import { advisorCommissionRate, commissionAmount } from "@/lib/formulas/commissions";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const PASSWORD = "perf-assessores-test-pass-1234";

const adminEmail = "perf-assessores-admin@rtx.test";

let adminClient: SupabaseClient<Database>;
let adminUserId: string;
let branchId: string;
let executiveId: string;
let advisorId: string;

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

const ref = new Date();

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
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminUserId},'Perf Assessores Admin',${adminEmail},${adminRole.id})`;

  adminClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const adminSignIn = await adminClient.auth.signInWithPassword({
    email: adminEmail,
    password: PASSWORD,
  });
  if (adminSignIn.error) throw adminSignIn.error;

  const monthStart = firstDayOfMonth(ref);
  const monthEnd = lastDayOfMonth(ref);

  const [branch] = await sql`
    insert into public.branches (name, tier, status, start_date)
    values ('Perf Assessores Teste', 'A', 'active', ${monthStart})
    returning id`;
  branchId = branch.id;

  const [executive] = await sql`
    insert into public.executives (branch_id, name, status)
    values (${branchId}, 'Perf Assessores Exec', 'active')
    returning id`;
  executiveId = executive.id;

  const [advisor] = await sql`
    insert into public.advisors (branch_id, executive_id, name, status)
    values (${branchId}, ${executiveId}, 'Perf Assessores Assessor', 'active')
    returning id`;
  advisorId = advisor.id;

  const [inv1] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Perf Assessores Investidor Um', 150000, 150000, 'active')
    returning id`;
  const [inv2] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Perf Assessores Investidor Dois', 150000, 150000, 'active')
    returning id`;

  // Duas integralizações do assessor no mês corrente: captação do mês = 300000, integralizações = 2, ticket = 150000.
  await sql`
    insert into public.capital_contributions (investor_id, branch_id, executive_id, advisor_id, amount, contribution_date, status)
    values (${inv1.id}, ${branchId}, ${executiveId}, ${advisorId}, 150000, ${monthStart}, 'confirmed')`;
  await sql`
    insert into public.capital_contributions (investor_id, branch_id, executive_id, advisor_id, amount, contribution_date, status)
    values (${inv2.id}, ${branchId}, ${executiveId}, ${advisorId}, 150000, ${monthStart}, 'confirmed')`;

  // Meta do mês do assessor, deliberadamente baixa: garante atingimento >= 1
  // (captação do mês = 300000 sempre supera até a meta cheia do mês, 100000).
  await sql`
    insert into public.goals (branch_id, advisor_id, period_type, period_start, period_end, target_amount)
    values (${branchId}, ${advisorId}, 'month', ${monthStart}, ${monthEnd}, 100000)`;
});

afterAll(async () => {
  await sql`delete from public.capital_contributions where branch_id = ${branchId}`;
  await sql`delete from public.goals where branch_id = ${branchId}`;
  await sql`delete from public.investors where branch_id = ${branchId}`;
  await sql`delete from public.advisors where id = ${advisorId}`;
  await sql`delete from public.executives where id = ${executiveId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from auth.users where id = ${adminUserId}`;
  await sql.end();
});

describe("performanceAssessoresReport", () => {
  it("retorna colunas exatas e uma linha por assessor com captação/meta/atingimento/integralizações/ticket/comissão corretos", async () => {
    const result = await performanceAssessoresReport.run(adminClient, { branchId });

    expect(result.columns.map((c) => c.key)).toEqual([
      "advisor",
      "branch",
      "executive",
      "captacao",
      "meta",
      "atingimento",
      "integralizacoes",
      "ticket",
      "comissao",
    ]);

    expect(result.rows).toHaveLength(1);
    const row = result.rows[0];
    expect(row.advisor).toBe("Perf Assessores Assessor");
    expect(row.branch).toBe("Perf Assessores Teste");
    expect(row.executive).toBe("Perf Assessores Exec");

    // Captação do mês = base da comissão do assessor (mesma leitura de advisors/[id]).
    expect(row.captacao).toBe(300000);
    expect(row.meta).toBe(100000);
    expect(row.integralizacoes).toBe(2);
    expect(row.ticket).toBe(150000);

    // Atingimento/comissão: mesma matemática de advisors/[id] — expected pró-rata
    // via expectedAccumulated, atingimento via attainmentPct, comissão = captação × advisorCommissionRate(atingimento).
    const expectedTarget = expectedAccumulated(
      [{ periodStart: firstDayOfMonth(ref), targetAmount: 100000 }],
      ref,
    );
    const expectedAtingimento = attainmentPct(300000, expectedTarget);
    expect(row.atingimento).toBe(expectedAtingimento);
    expect(expectedAtingimento).toBeGreaterThanOrEqual(1);

    const expectedComissao = commissionAmount(300000, advisorCommissionRate(expectedAtingimento));
    expect(row.comissao).toBe(expectedComissao);
    expect(row.comissao).toBe(2400);
  });

  it("integralizações = 0 → ticket = 0 (sem divisão por zero)", async () => {
    const [otherBranch] = await sql`
      insert into public.branches (name, tier, status, start_date)
      values ('Perf Assessores Sem Aporte', 'B', 'active', ${firstDayOfMonth(ref)})
      returning id`;
    const [otherAdvisor] = await sql`
      insert into public.advisors (branch_id, name, status)
      values (${otherBranch.id}, 'Perf Assessores Sem Aporte Assessor', 'active')
      returning id`;

    const result = await performanceAssessoresReport.run(adminClient, {
      branchId: otherBranch.id,
    });

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].integralizacoes).toBe(0);
    expect(result.rows[0].ticket).toBe(0);
    expect(result.rows[0].captacao).toBe(0);

    await sql`delete from public.advisors where id = ${otherAdvisor.id}`;
    await sql`delete from public.branches where id = ${otherBranch.id}`;
  });
});
