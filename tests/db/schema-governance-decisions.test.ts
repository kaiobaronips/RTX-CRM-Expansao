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

beforeAll(async () => {
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'gov-admin@rtx.test') returning id`;
  const [du] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'gov-dir@rtx.test') returning id`;
  const [ea] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'gov-execA@rtx.test') returning id`;
  const [eb] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'gov-execB@rtx.test') returning id`;
  adminId = au.id; dirUserId = du.id; execAId = ea.id; execBId = eb.id;

  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  const [dirRole] = await sql`select id from public.roles where name='direction'`;
  const [execRole] = await sql`select id from public.roles where name='executive'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminId},'Gov Admin','gov-admin@rtx.test',${adminRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${dirUserId},'Gov Dir','gov-dir@rtx.test',${dirRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execAId},'Gov Exec A','gov-execA@rtx.test',${execRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execBId},'Gov Exec B','gov-execB@rtx.test',${execRole.id})`;

  const [ba] = await sql`insert into public.branches (name, tier) values ('Governança Praça A','A') returning id`;
  const [bb] = await sql`insert into public.branches (name, tier) values ('Governança Praça B','A') returning id`;
  branchA = ba.id; branchB = bb.id;

  await sql`insert into public.executives (branch_id, name, user_id) values (${branchA},'Exec Gov A',${execAId})`;
  await sql`insert into public.executives (branch_id, name, user_id) values (${branchB},'Exec Gov B',${execBId})`;
});

afterAll(async () => {
  await sql`delete from auth.users where email in ('gov-admin@rtx.test','gov-dir@rtx.test','gov-execA@rtx.test','gov-execB@rtx.test')`;
  await sql`delete from public.branches where name in ('Governança Praça A','Governança Praça B')`;
  await sql.end();
});

describe("migration 0012 governance_decisions — tabela existe com as colunas esperadas", () => {
  it("colunas presentes", async () => {
    const rows = await sql`
      select column_name from information_schema.columns
      where table_schema='public' and table_name='governance_decisions'
      order by column_name`;
    const cols = rows.map((r) => r.column_name);
    expect(cols).toEqual(
      expect.arrayContaining([
        "id",
        "week_start",
        "branch_id",
        "decision",
        "responsible_user_id",
        "next_step",
        "due_date",
        "status",
        "created_by",
        "created_at",
        "updated_at",
      ])
    );
  });
});

describe("migration 0012 governance_decisions — CHECK status", () => {
  it("rejeita valor de status inválido", async () => {
    await expect(
      sql`
        insert into public.governance_decisions (week_start, decision, status)
        values ('2026-07-13', 'Dec inválida', 'invalid_status')`
    ).rejects.toThrow();
  });

  it("aceita valores válidos de status", async () => {
    const [row] = await sql`
      insert into public.governance_decisions (week_start, decision, status)
      values ('2026-07-13', 'Dec válida', 'done') returning id`;
    expect(row.id).toBeTruthy();
    await sql`delete from public.governance_decisions where id=${row.id}`;
  });
});

describe("RLS governance_decisions — escrita só direção/admin, leitura por papel e praça", () => {
  it("admin INSERE e LÊ decisão", async () => {
    const rows = await asUser(adminId, (tx) =>
      tx`
        insert into public.governance_decisions (week_start, branch_id, decision)
        values ('2026-07-13', ${branchA}, 'Dec admin') returning id`);
    expect(rows.length).toBe(1);
    const read = await asUser(adminId, (tx) => tx`select id from public.governance_decisions where id=${rows[0].id}`);
    expect(read.length).toBe(1);
    await sql`delete from public.governance_decisions where id=${rows[0].id}`;
  });

  it("diretoria LÊ decisões", async () => {
    const [d] = await sql`insert into public.governance_decisions (week_start, branch_id, decision) values ('2026-07-13', ${branchA}, 'Dec p/ diretoria') returning id`;
    const rows = await asUser(dirUserId, (tx) => tx`select id from public.governance_decisions`);
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(d.id);
    await sql`delete from public.governance_decisions where id=${d.id}`;
  });

  it("executivo lê decisão da sua praça e as consolidadas, não de outra praça", async () => {
    const [dA] = await sql`insert into public.governance_decisions (week_start, branch_id, decision) values ('2026-07-13', ${branchA}, 'Dec A') returning id`;
    const [dNull] = await sql`insert into public.governance_decisions (week_start, branch_id, decision) values ('2026-07-13', null, 'Dec Consolidada') returning id`;
    const [dB] = await sql`insert into public.governance_decisions (week_start, branch_id, decision) values ('2026-07-13', ${branchB}, 'Dec B') returning id`;
    const rows = await asUser(execAId, (tx) => tx`select id from public.governance_decisions`);
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(dA.id);
    expect(ids).toContain(dNull.id);
    expect(ids).not.toContain(dB.id);
    await sql`delete from public.governance_decisions where id in (${dA.id}, ${dNull.id}, ${dB.id})`;
  });

  it("executivo NÃO insere decisão (zero linhas ou 42501)", async () => {
    try {
      const res = await asUser(execAId, (tx) =>
        tx`
          insert into public.governance_decisions (week_start, branch_id, decision)
          values ('2026-07-13', ${branchA}, 'Dec proibida') returning id`);
      expect(res.length).toBe(0);
    } catch (err) {
      expect((err as { code?: string }).code).toBe("42501");
    }
    const [check] = await sql`select count(*)::int as n from public.governance_decisions where branch_id=${branchA} and decision='Dec proibida'`;
    expect(check.n).toBe(0);
  });
});
