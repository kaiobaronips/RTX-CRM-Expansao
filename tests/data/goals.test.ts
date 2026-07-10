import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { upsertDimensionGoals } from "@/lib/data/goals";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

let actorId: string;
let branchId: string;
let executiveId: string;

beforeAll(async () => {
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'goals-actor@rtx.test') returning id`;
  actorId = au.id;
  const [role] = await sql`select id from public.roles where name='admin'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${actorId},'Actor','goals-actor@rtx.test',${role.id})`;

  const [branch] = await sql`
    insert into public.branches (name, state, tier, status, start_date)
    values ('Praça Goals Teste', 'PR', 'A', 'planning', '2026-08-01')
    returning id`;
  branchId = branch.id;

  const [executive] = await sql`
    insert into public.executives (branch_id, name)
    values (${branchId}, 'Executivo Goals Teste')
    returning id`;
  executiveId = executive.id;
});

afterAll(async () => {
  await sql`delete from public.goals where branch_id = ${branchId}`;
  await sql`delete from public.executives where branch_id = ${branchId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from public.profiles where id = ${actorId}`;
  await sql`delete from auth.users where id = ${actorId}`;
  await sql.end();
});

describe("upsertDimensionGoals", () => {
  it("cria 24 metas mensais para a dimensão praça (exec/adv null)", async () => {
    const res = await upsertDimensionGoals(sql, {
      branchId,
      startDate: "2026-08-01",
      monthlyTargets: Array(24).fill(10000),
      actorId,
    });
    expect(res.goalsCreated).toBe(24);

    const rows = await sql`
      select target_amount from public.goals
      where branch_id = ${branchId} and period_type = 'month'
        and executive_id is null and advisor_id is null`;
    expect(rows.length).toBe(24);
    expect(Number(rows[0].target_amount)).toBe(10000);

    const [audit] = await sql`
      select user_id from public.audit_logs
      where resource = 'goals' and resource_id = ${branchId}
      order by created_at desc limit 1`;
    expect(audit.user_id).toBe(actorId);
  });

  it("reescrita idempotente: chamar duas vezes deixa 24 linhas, não 48", async () => {
    await upsertDimensionGoals(sql, {
      branchId,
      startDate: "2026-08-01",
      monthlyTargets: Array(24).fill(20000),
      actorId,
    });

    const rows = await sql`
      select target_amount from public.goals
      where branch_id = ${branchId} and period_type = 'month'
        and executive_id is null and advisor_id is null`;
    expect(rows.length).toBe(24);
    expect(Number(rows[0].target_amount)).toBe(20000);
  });

  it("isolamento de dimensão: gravar metas de executivo não apaga as metas de praça da mesma janela", async () => {
    // garante que a praça tem metas na janela (da rodada anterior)
    const [{ count: pracaBefore }] = await sql`
      select count(*)::int as count from public.goals
      where branch_id = ${branchId} and period_type = 'month'
        and executive_id is null and advisor_id is null`;
    expect(pracaBefore).toBe(24);

    const res = await upsertDimensionGoals(sql, {
      branchId,
      executiveId,
      startDate: "2026-08-01",
      monthlyTargets: Array(24).fill(5000),
      actorId,
    });
    expect(res.goalsCreated).toBe(24);

    const [{ count: pracaAfter }] = await sql`
      select count(*)::int as count from public.goals
      where branch_id = ${branchId} and period_type = 'month'
        and executive_id is null and advisor_id is null`;
    expect(pracaAfter).toBe(24);

    const execRows = await sql`
      select target_amount from public.goals
      where branch_id = ${branchId} and period_type = 'month' and executive_id = ${executiveId}`;
    expect(execRows.length).toBe(24);
    expect(Number(execRows[0].target_amount)).toBe(5000);
  });

  it("rejeita monthlyTargets com tamanho diferente de 24", async () => {
    await expect(upsertDimensionGoals(sql, {
      branchId,
      startDate: "2026-08-01",
      monthlyTargets: Array(12).fill(1000),
      actorId,
    })).rejects.toThrow(/24/);
  });

  it("rejeita executiveId e advisorId setados ao mesmo tempo (dimensão ambígua)", async () => {
    await expect(upsertDimensionGoals(sql, {
      branchId,
      executiveId,
      advisorId: executiveId, // valor qualquer só para exercitar a validação
      startDate: "2026-08-01",
      monthlyTargets: Array(24).fill(1000),
      actorId,
    })).rejects.toThrow();
  });
});
