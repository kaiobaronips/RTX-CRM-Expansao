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
let commissionA: string, commissionB: string;

beforeAll(async () => {
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'comm-admin@rtx.test') returning id`;
  const [du] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'comm-dir@rtx.test') returning id`;
  const [ea] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'comm-execA@rtx.test') returning id`;
  const [eb] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'comm-execB@rtx.test') returning id`;
  adminId = au.id; dirUserId = du.id; execAId = ea.id; execBId = eb.id;

  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  const [dirRole] = await sql`select id from public.roles where name='direction'`;
  const [execRole] = await sql`select id from public.roles where name='executive'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminId},'Comm Admin','comm-admin@rtx.test',${adminRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${dirUserId},'Comm Dir','comm-dir@rtx.test',${dirRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execAId},'Comm Exec A','comm-execA@rtx.test',${execRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execBId},'Comm Exec B','comm-execB@rtx.test',${execRole.id})`;

  const [ba] = await sql`insert into public.branches (name, tier) values ('Comissões Praça A','A') returning id`;
  const [bb] = await sql`insert into public.branches (name, tier) values ('Comissões Praça B','A') returning id`;
  branchA = ba.id; branchB = bb.id;

  const [xa] = await sql`insert into public.executives (branch_id, name, user_id) values (${branchA},'Exec Comissões A',${execAId}) returning id`;
  executiveA = xa.id;
  await sql`insert into public.executives (branch_id, name, user_id) values (${branchB},'Exec Comissões B',${execBId})`;

  // uma comissão em cada praça, criadas como owner (bypass RLS) para os testes de leitura
  const [ca] = await sql`
    insert into public.commissions (branch_id, executive_id, base_amount, commission_rate, commission_amount, period_start, period_end)
    values (${branchA}, ${executiveA}, 1000, 0.002, 2, '2026-07-01', '2026-07-31') returning id`;
  commissionA = ca.id;
  const [cb] = await sql`
    insert into public.commissions (branch_id, executive_id, base_amount, commission_rate, commission_amount, period_start, period_end)
    values (${branchB}, (select id from public.executives where branch_id=${branchB}), 1000, 0.002, 2, '2026-07-01', '2026-07-31') returning id`;
  commissionB = cb.id;
});

afterAll(async () => {
  await sql`delete from public.commissions where id in (${commissionA}, ${commissionB})`;
  await sql`delete from auth.users where email in ('comm-admin@rtx.test','comm-dir@rtx.test','comm-execA@rtx.test','comm-execB@rtx.test')`;
  await sql`delete from public.branches where name in ('Comissões Praça A','Comissões Praça B')`;
  await sql.end();
});

describe("migration 0009 commissions — tabela existe com as colunas esperadas", () => {
  it("colunas presentes", async () => {
    const rows = await sql`
      select column_name from information_schema.columns
      where table_schema='public' and table_name='commissions'
      order by column_name`;
    const cols = rows.map((r) => r.column_name);
    expect(cols).toEqual(
      expect.arrayContaining([
        "id",
        "user_id",
        "branch_id",
        "advisor_id",
        "executive_id",
        "base_amount",
        "commission_rate",
        "commission_amount",
        "period_start",
        "period_end",
        "status",
        "created_at",
        "updated_at",
      ])
    );
  });
});

describe("migration 0009 commissions — CHECK commissions_one_beneficiary", () => {
  it("rejeita linha com advisor_id e executive_id ambos nulos", async () => {
    await expect(
      sql`
        insert into public.commissions (branch_id, base_amount, commission_rate, commission_amount, period_start, period_end)
        values (${branchA}, 100, 0.01, 1, '2026-07-01', '2026-07-31')`
    ).rejects.toThrow();
  });

  it("rejeita linha com advisor_id e executive_id ambos preenchidos", async () => {
    const [adv] = await sql`insert into public.advisors (branch_id, name) values (${branchA}, 'Adv Comissões') returning id`;
    try {
      await expect(
        sql`
          insert into public.commissions (branch_id, advisor_id, executive_id, base_amount, commission_rate, commission_amount, period_start, period_end)
          values (${branchA}, ${adv.id}, ${executiveA}, 100, 0.01, 1, '2026-07-01', '2026-07-31')`
      ).rejects.toThrow();
    } finally {
      await sql`delete from public.advisors where id=${adv.id}`;
    }
  });

  it("aceita linha com exatamente um beneficiário preenchido", async () => {
    const [row] = await sql`
      insert into public.commissions (branch_id, executive_id, base_amount, commission_rate, commission_amount, period_start, period_end)
      values (${branchA}, ${executiveA}, 100, 0.01, 1, '2026-07-01', '2026-07-31') returning id`;
    expect(row.id).toBeTruthy();
    await sql`delete from public.commissions where id=${row.id}`;
  });
});

describe("RLS commissions — escrita só admin, leitura por papel", () => {
  it("admin INSERE comissão", async () => {
    const rows = await asUser(adminId, (tx) =>
      tx`
        insert into public.commissions (branch_id, executive_id, base_amount, commission_rate, commission_amount, period_start, period_end)
        values (${branchA}, ${executiveA}, 500, 0.002, 1, '2026-07-01', '2026-07-31') returning id`);
    expect(rows.length).toBe(1);
    await sql`delete from public.commissions where id=${rows[0].id}`;
  });

  it("executivo NÃO insere comissão (zero linhas ou 42501)", async () => {
    try {
      const res = await asUser(execAId, (tx) =>
        tx`
          insert into public.commissions (branch_id, executive_id, base_amount, commission_rate, commission_amount, period_start, period_end)
          values (${branchA}, ${executiveA}, 500, 0.002, 1, '2026-07-01', '2026-07-31') returning id`);
      expect(res.length).toBe(0);
    } catch (err) {
      expect((err as { code?: string }).code).toBe("42501");
    }
    const [check] = await sql`select count(*)::int as n from public.commissions where branch_id=${branchA} and base_amount=500`;
    expect(check.n).toBe(0);
  });

  it("executivo LÊ comissão da própria praça e NÃO lê a de outra praça", async () => {
    const rows = await asUser(execAId, (tx) => tx`select id from public.commissions`);
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(commissionA);
    expect(ids).not.toContain(commissionB);
  });

  it("diretoria LÊ todas as comissões", async () => {
    const rows = await asUser(dirUserId, (tx) => tx`select id from public.commissions`);
    const ids = rows.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining([commissionA, commissionB]));
  });
});
