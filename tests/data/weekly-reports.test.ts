import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { weeklyTarget } from "@/lib/formulas/weekly";
import { generateWeeklyReports } from "@/lib/data/weekly-reports";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

let actorId: string;
let branchId: string;
let planningBranchId: string;
let investorId: string;

// Mês inteiro usado por todos os casos: agosto/2026 — meta de 310000 (=31*10000/dia),
// o que deixa `weeklyTarget` de uma semana cheia (7 dias) em 70000 (número redondo).
const GOAL_PERIOD_START = "2026-08-01";
const GOAL_PERIOD_END = "2026-08-31";
const MONTH_TARGET = 310000;

// Semana 1 (Aug 3–9): usada nos casos "gera 1 report" e "idempotência".
const W1_START = "2026-08-03";
const W1_END = "2026-08-09";
const W1_APORTE = 50000; // < weekly_target (70000) → below_weekly_meta = true

// Semana anterior à semana corrente do caso de streak (Aug 10–16, exatamente
// 7 dias após W1 e 7 dias antes de W_CURR): inserida diretamente (via owner,
// bypass RLS) com below_weekly_meta=true para fechar a cadeia de 2+ ciclos.
const W_PREV_START = "2026-08-10";
const W_PREV_END = "2026-08-16";

// Semana corrente do caso de streak (Aug 17–23): gerada de verdade.
const W_CURR_START = "2026-08-17";
const W_CURR_END = "2026-08-23";
const W_CURR_APORTE = 50000; // também < weekly_target → below=true

// Aporte "de enchimento" no início do mês para o atingimento mensal ficar
// verde (>=0.95) mesmo com as semanas acima abaixo da meta semanal.
const PADDING_APORTE_DATE = "2026-08-01";
const PADDING_APORTE = 200000;

beforeAll(async () => {
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'weekly-reports-actor@rtx.test') returning id`;
  actorId = au.id;
  const [role] = await sql`select id from public.roles where name='admin'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${actorId},'Actor Governança Semanal','weekly-reports-actor@rtx.test',${role.id})`;

  const [branch] = await sql`
    insert into public.branches (name, state, tier, status, start_date)
    values ('Gov Praça', 'PR', 'A', 'active', '2026-01-01')
    returning id`;
  branchId = branch.id;

  const [planningBranch] = await sql`
    insert into public.branches (name, state, tier, status, start_date)
    values ('Gov Praça Planejamento', 'SP', 'B', 'planning', '2026-01-01')
    returning id`;
  planningBranchId = planningBranch.id;

  await sql`
    insert into public.goals (branch_id, period_type, period_start, period_end, target_amount)
    values (${branchId}, 'month', ${GOAL_PERIOD_START}, ${GOAL_PERIOD_END}, ${MONTH_TARGET})`;

  const [investor] = await sql`
    insert into public.investors (branch_id, full_name, entry_date, invested_amount, current_balance, status)
    values (${branchId}, 'Cotista Governança Semanal', '2026-08-01', 0, 0, 'active')
    returning id`;
  investorId = investor.id;
});

afterAll(async () => {
  await sql`delete from public.weekly_reports where branch_id in (${branchId}, ${planningBranchId})`;
  await sql`delete from public.capital_contributions where branch_id = ${branchId}`;
  await sql`delete from public.investors where branch_id = ${branchId}`;
  await sql`delete from public.goals where branch_id = ${branchId}`;
  await sql`delete from public.branches where id in (${branchId}, ${planningBranchId})`;
  await sql`delete from public.audit_logs where resource = 'weekly_reports' and (new_value->>'week_start') in (${W1_START}, ${W_CURR_START})`;
  await sql`delete from auth.users where id = ${actorId}`;
  await sql.end();
});

describe("generateWeeklyReports", () => {
  it("gera 1 report para a praça ativa com weekly_target/realized/below/status coerentes", async () => {
    await sql`
      insert into public.capital_contributions (investor_id, branch_id, amount, contribution_date, status)
      values (${investorId}, ${branchId}, ${W1_APORTE}, '2026-08-05', 'confirmed')`;

    const res = await generateWeeklyReports(sql, { weekStart: W1_START, weekEnd: W1_END, actorId });
    expect(res.generated).toBe(1);
    expect(res.weekStart).toBe(W1_START);
    expect(res.weekEnd).toBe(W1_END);

    const [report] = await sql`
      select * from public.weekly_reports where branch_id = ${branchId} and week_start = ${W1_START}`;
    expect(report).toBeTruthy();

    const expectedWeeklyTarget = weeklyTarget(
      [{ periodStart: GOAL_PERIOD_START, targetAmount: MONTH_TARGET }],
      W1_START,
      W1_END,
    );
    expect(Number(report.weekly_target)).toBe(expectedWeeklyTarget);
    expect(Number(report.weekly_target)).toBe(70000);
    expect(Number(report.realized_amount)).toBe(W1_APORTE);
    expect(Number(report.monthly_goal)).toBe(MONTH_TARGET);
    expect(report.below_weekly_meta).toBe(W1_APORTE < expectedWeeklyTarget);
    expect(report.below_weekly_meta).toBe(true);
    expect(["green", "yellow", "red"]).toContain(report.traffic_light_status);
  });

  it("idempotência: regenerar a mesma semana atualiza campos numéricos e preserva notes", async () => {
    const [before] = await sql`
      select id from public.weekly_reports where branch_id = ${branchId} and week_start = ${W1_START}`;
    expect(before).toBeTruthy();

    await sql`update public.weekly_reports set notes = 'reunião X' where id = ${before.id}`;

    // altera o realized_amount da semana antes de regerar, para provar que o
    // campo numérico é de fato recalculado (não apenas preservado)
    await sql`
      insert into public.capital_contributions (investor_id, branch_id, amount, contribution_date, status)
      values (${investorId}, ${branchId}, 10000, '2026-08-06', 'confirmed')`;

    const res = await generateWeeklyReports(sql, { weekStart: W1_START, weekEnd: W1_END, actorId });
    expect(res.generated).toBe(1);

    const rows = await sql`
      select * from public.weekly_reports where branch_id = ${branchId} and week_start = ${W1_START}`;
    expect(rows.length).toBe(1);
    expect(rows[0].id).toBe(before.id);
    expect(Number(rows[0].realized_amount)).toBe(W1_APORTE + 10000);
    expect(rows[0].notes).toBe("reunião X");
  });

  it("streak amarelo: 2+ ciclos abaixo da meta semanal força yellow mesmo com atingimento do mês verde", async () => {
    // aporte de enchimento para o mês fechar com atingimento >= 0.95 mesmo com
    // as semanas abaixo da meta semanal
    await sql`
      insert into public.capital_contributions (investor_id, branch_id, amount, contribution_date, status)
      values (${investorId}, ${branchId}, ${PADDING_APORTE}, ${PADDING_APORTE_DATE}, 'confirmed')`;

    // semana anterior (Aug 10–16) inserida diretamente via owner, já abaixo da meta
    await sql`
      insert into public.weekly_reports
        (branch_id, week_start, week_end, monthly_goal, weekly_target, realized_amount,
         below_weekly_meta, traffic_light_status)
      values
        (${branchId}, ${W_PREV_START}, ${W_PREV_END}, ${MONTH_TARGET}, 70000, 0, true, 'red')`;

    await sql`
      insert into public.capital_contributions (investor_id, branch_id, amount, contribution_date, status)
      values (${investorId}, ${branchId}, ${W_CURR_APORTE}, '2026-08-20', 'confirmed')`;

    const res = await generateWeeklyReports(sql, { weekStart: W_CURR_START, weekEnd: W_CURR_END, actorId });
    expect(res.generated).toBe(1);

    const [report] = await sql`
      select * from public.weekly_reports where branch_id = ${branchId} and week_start = ${W_CURR_START}`;
    expect(report).toBeTruthy();
    expect(Number(report.realized_amount)).toBe(W_CURR_APORTE);
    expect(report.below_weekly_meta).toBe(true);
    expect(Number(report.achievement_percentage)).toBeGreaterThanOrEqual(0.95);
    expect(report.traffic_light_status).toBe("yellow");
  });

  it("audit_logs gravado com user_id=actorId e action='generate'", async () => {
    const [audit] = await sql`
      select * from public.audit_logs
      where resource = 'weekly_reports' and action = 'generate' and (new_value->>'week_start') = ${W_CURR_START}
      order by created_at desc limit 1`;
    expect(audit).toBeTruthy();
    expect(audit.user_id).toBe(actorId);
    expect(audit.resource_id).toBeNull();
    expect(audit.new_value.generated).toBeGreaterThanOrEqual(1);
  });

  it("praça planning/deployment não gera report", async () => {
    await generateWeeklyReports(sql, { weekStart: W1_START, weekEnd: W1_END, actorId });
    const rows = await sql`select id from public.weekly_reports where branch_id = ${planningBranchId}`;
    expect(rows.length).toBe(0);
  });

  it("weekStart/weekEnd fora do formato YYYY-MM-DD rejeita", async () => {
    await expect(
      generateWeeklyReports(sql, { weekStart: "2026-8-3", weekEnd: W1_END, actorId }),
    ).rejects.toThrow(/weekStart\/weekEnd/);
    await expect(
      generateWeeklyReports(sql, { weekStart: W1_START, weekEnd: "20260809", actorId }),
    ).rejects.toThrow(/weekStart\/weekEnd/);
  });
});
