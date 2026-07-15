import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

// helper: roda um bloco como um usuário autenticado (uid) com RLS ativa
async function asUser<T>(uid: string, fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    await tx.unsafe(`set local role authenticated`);
    await tx.unsafe(`set local request.jwt.claims = '${JSON.stringify({ sub: uid, role: "authenticated" })}'`);
    return fn(tx);
  }) as unknown as Promise<T>;
}

let adminId: string, dirUserId: string, execAId: string, execBId: string;
let branchA: string, branchB: string;
let executiveA: string;

beforeAll(async () => {
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'wr-admin@rtx.test') returning id`;
  const [du] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'wr-dir@rtx.test') returning id`;
  const [ea] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'wr-execA@rtx.test') returning id`;
  const [eb] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'wr-execB@rtx.test') returning id`;
  adminId = au.id; dirUserId = du.id; execAId = ea.id; execBId = eb.id;

  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  const [dirRole] = await sql`select id from public.roles where name='direction'`;
  const [execRole] = await sql`select id from public.roles where name='executive'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminId},'WR Admin','wr-admin@rtx.test',${adminRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${dirUserId},'WR Dir','wr-dir@rtx.test',${dirRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execAId},'WR Exec A','wr-execA@rtx.test',${execRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execBId},'WR Exec B','wr-execB@rtx.test',${execRole.id})`;

  const [ba] = await sql`insert into public.branches (name, tier) values ('WR Praça A','A') returning id`;
  const [bb] = await sql`insert into public.branches (name, tier) values ('WR Praça B','A') returning id`;
  branchA = ba.id; branchB = bb.id;

  const [xa] = await sql`insert into public.executives (branch_id, name, user_id) values (${branchA},'Exec WR A',${execAId}) returning id`;
  executiveA = xa.id;
  await sql`insert into public.executives (branch_id, name, user_id) values (${branchB},'Exec WR B',${execBId})`;
});

afterAll(async () => {
  await sql`delete from public.weekly_reports where branch_id in (${branchA}, ${branchB})`;
  await sql`delete from auth.users where email in ('wr-admin@rtx.test','wr-dir@rtx.test','wr-execA@rtx.test','wr-execB@rtx.test')`;
  await sql`delete from public.branches where name in ('WR Praça A','WR Praça B')`;
  await sql.end();
});

describe("migration 0011 weekly_reports — tabela existe com as colunas esperadas", () => {
  it("colunas presentes", async () => {
    const rows = await sql`
      select column_name from information_schema.columns
      where table_schema='public' and table_name='weekly_reports'
      order by column_name`;
    const cols = rows.map((r) => r.column_name);
    expect(cols).toEqual(
      expect.arrayContaining([
        "id",
        "branch_id",
        "executive_id",
        "week_start",
        "week_end",
        "monthly_goal",
        "weekly_target",
        "realized_amount",
        "achievement_percentage",
        "open_pipeline",
        "weighted_pipeline",
        "pipeline_coverage",
        "qualified_leads",
        "meetings_done",
        "contributions_done",
        "below_weekly_meta",
        "traffic_light_status",
        "notes",
        "created_at",
        "updated_at",
      ])
    );
  });
});

describe("migration 0011 weekly_reports — índice único (branch_id, week_start)", () => {
  it("rejeita linha duplicada de (branch_id, week_start)", async () => {
    const [row] = await sql`
      insert into public.weekly_reports (branch_id, week_start, week_end, traffic_light_status)
      values (${branchA}, '2026-07-06', '2026-07-12', 'green') returning id`;
    try {
      await expect(
        sql`
          insert into public.weekly_reports (branch_id, week_start, week_end, traffic_light_status)
          values (${branchA}, '2026-07-06', '2026-07-19', 'yellow')`
      ).rejects.toThrow();
    } finally {
      await sql`delete from public.weekly_reports where id=${row.id}`;
    }
  });
});

describe("migration 0011 weekly_reports — CHECK traffic_light_status", () => {
  it("rejeita valor fora de green/yellow/red", async () => {
    await expect(
      sql`
        insert into public.weekly_reports (branch_id, week_start, week_end, traffic_light_status)
        values (${branchA}, '2026-07-13', '2026-07-19', 'blue')`
    ).rejects.toThrow();
  });

  it("aceita valores válidos", async () => {
    const [row] = await sql`
      insert into public.weekly_reports (branch_id, week_start, week_end, traffic_light_status)
      values (${branchA}, '2026-07-20', '2026-07-26', 'red') returning id`;
    expect(row.id).toBeTruthy();
    await sql`delete from public.weekly_reports where id=${row.id}`;
  });
});

describe("RLS weekly_reports — escrita só direção/admin, leitura por praça", () => {
  it("admin INSERE e LÊ weekly_report", async () => {
    const rows = await asUser(adminId, (tx) =>
      tx`
        insert into public.weekly_reports (branch_id, week_start, week_end, traffic_light_status)
        values (${branchA}, '2026-07-27', '2026-08-02', 'green') returning id`);
    expect(rows.length).toBe(1);
    const read = await asUser(adminId, (tx) => tx`select id from public.weekly_reports where id=${rows[0].id}`);
    expect(read.length).toBe(1);
    await sql`delete from public.weekly_reports where id=${rows[0].id}`;
  });

  it("diretoria LÊ weekly_reports de todas as praças", async () => {
    const [wa] = await sql`insert into public.weekly_reports (branch_id, week_start, week_end, traffic_light_status)
      values (${branchA}, '2026-08-03', '2026-08-09', 'green') returning id`;
    const [wb] = await sql`insert into public.weekly_reports (branch_id, week_start, week_end, traffic_light_status)
      values (${branchB}, '2026-08-03', '2026-08-09', 'green') returning id`;
    const rows = await asUser(dirUserId, (tx) => tx`select id from public.weekly_reports`);
    const ids = rows.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining([wa.id, wb.id]));
    await sql`delete from public.weekly_reports where id in (${wa.id}, ${wb.id})`;
  });

  it("executivo lê weekly_report da sua praça, não de outra", async () => {
    // seed via owner (bypass RLS): 1 report na praça A, 1 na praça B
    const [wa] = await sql`insert into public.weekly_reports (branch_id, week_start, week_end, traffic_light_status)
      values (${branchA}, '2026-07-13', '2026-07-19', 'green') returning id`;
    const [wb] = await sql`insert into public.weekly_reports (branch_id, week_start, week_end, traffic_light_status)
      values (${branchB}, '2026-07-13', '2026-07-19', 'green') returning id`;
    const rows = await asUser(execAId, (tx) => tx`select id from public.weekly_reports`);
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(wa.id);
    expect(ids).not.toContain(wb.id);
    await sql`delete from public.weekly_reports where id in (${wa.id}, ${wb.id})`;
  });

  it("executivo NÃO escreve weekly_report (zero linhas ou 42501)", async () => {
    try {
      const res = await asUser(execAId, (tx) =>
        tx`
          insert into public.weekly_reports (branch_id, week_start, week_end, traffic_light_status)
          values (${branchA}, '2026-08-10', '2026-08-16', 'green') returning id`);
      expect(res.length).toBe(0);
    } catch (err) {
      expect((err as { code?: string }).code).toBe("42501");
    }
    const [check] = await sql`select count(*)::int as n from public.weekly_reports where branch_id=${branchA} and week_start='2026-08-10'`;
    expect(check.n).toBe(0);
  });
});
