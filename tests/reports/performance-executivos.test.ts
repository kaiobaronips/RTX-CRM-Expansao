import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { performanceExecutivosReport } from "@/lib/reports/performance-executivos";
import { expectedAccumulated, attainmentPct } from "@/lib/formulas/metas";
import { concentration } from "@/lib/formulas/performance";
import { executiveFeeRate, commissionAmount } from "@/lib/formulas/commissions";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const PASSWORD = "perf-executivos-test-pass-1234";

const adminEmail = "perf-executivos-admin@rtx.test";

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
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminUserId},'Perf Executivos Admin',${adminEmail},${adminRole.id})`;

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
    values ('Perf Executivos Teste', 'A', 'active', ${monthStart})
    returning id`;
  branchId = branch.id;

  const [executive] = await sql`
    insert into public.executives (branch_id, name, status)
    values (${branchId}, 'Perf Executivos Exec', 'active')
    returning id`;
  executiveId = executive.id;

  const [advisor] = await sql`
    insert into public.advisors (branch_id, executive_id, name, status)
    values (${branchId}, ${executiveId}, 'Perf Executivos Assessor', 'active')
    returning id`;
  advisorId = advisor.id;

  const [inv1] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Perf Executivos Investidor Um', 800000, 800000, 'active')
    returning id`;
  const [inv2] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Perf Executivos Investidor Dois', 200000, 200000, 'active')
    returning id`;

  // Captação própria do executivo (advisor_id null) — conta na concentração e na captação do mês.
  await sql`
    insert into public.capital_contributions (investor_id, branch_id, executive_id, advisor_id, amount, contribution_date, status)
    values (${inv1.id}, ${branchId}, ${executiveId}, null, 300000, ${monthStart}, 'confirmed')`;
  // Captação via assessor do executivo — conta na captação do mês, mas NÃO na concentração (própria).
  await sql`
    insert into public.capital_contributions (investor_id, branch_id, executive_id, advisor_id, amount, contribution_date, status)
    values (${inv2.id}, ${branchId}, ${executiveId}, ${advisorId}, 200000, ${monthStart}, 'confirmed')`;
  // Captação da praça não atribuída a este executivo — conta só no total da praça (denominador da concentração).
  await sql`
    insert into public.capital_contributions (investor_id, branch_id, amount, contribution_date, status)
    values (${inv2.id}, ${branchId}, 500000, ${monthStart}, 'confirmed')`;

  // Meta do mês do executivo, deliberadamente baixa: garante atingimento >= 1
  // (captação do mês = 500000 sempre supera até a meta cheia do mês, 100000).
  await sql`
    insert into public.goals (branch_id, executive_id, period_type, period_start, period_end, target_amount)
    values (${branchId}, ${executiveId}, 'month', ${monthStart}, ${monthEnd}, 100000)`;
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

describe("performanceExecutivosReport", () => {
  it("retorna colunas exatas e uma linha por executivo com AUM/captação/concentração/atingimento/comissão/semáforo corretos", async () => {
    const result = await performanceExecutivosReport.run(adminClient, { branchId });

    expect(result.columns.map((c) => c.key)).toEqual([
      "executive",
      "branch",
      "aum",
      "captacao",
      "concentracao",
      "atingimento",
      "comissao",
      "semaforo",
    ]);

    expect(result.rows).toHaveLength(1);
    const row = result.rows[0];
    expect(row.executive).toBe("Perf Executivos Exec");
    expect(row.branch).toBe("Perf Executivos Teste");

    // AUM = soma dos current_balance ativos da praça (mesma base de generateMonthlyCommissions).
    expect(row.aum).toBe(1000000);

    // Captação do mês do executivo = própria + via assessor (execContribsAll, não só advisor_id null).
    expect(row.captacao).toBe(500000);

    // Concentração = própria (advisor_id null) / total da praça, ALL-TIME — mesma leitura de executives/[id].
    const expectedConcentracao = concentration(300000, 1000000);
    expect(row.concentracao).toBe(expectedConcentracao);
    expect(row.concentracao).toBe(0.3);

    // Atingimento/comissão: mesma matemática de executives/[id] — expected pró-rata
    // via expectedAccumulated, atingimento via attainmentPct, comissão = AUM × executiveFeeRate(atingimento).
    const expectedTarget = expectedAccumulated(
      [{ periodStart: firstDayOfMonth(ref), targetAmount: 100000 }],
      ref,
    );
    const expectedAtingimento = attainmentPct(500000, expectedTarget);
    expect(row.atingimento).toBe(expectedAtingimento);
    expect(expectedAtingimento).toBeGreaterThanOrEqual(1);

    const expectedComissao = commissionAmount(1000000, executiveFeeRate(expectedAtingimento));
    expect(row.comissao).toBe(expectedComissao);
    expect(row.comissao).toBe(2000);

    expect(typeof row.semaforo).toBe("string");
  });

  it("filtra por executiveId e retorna só a linha do executivo pedido", async () => {
    const result = await performanceExecutivosReport.run(adminClient, { executiveId });

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].executive).toBe("Perf Executivos Exec");
  });
});
