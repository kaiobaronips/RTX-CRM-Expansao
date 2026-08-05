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

let adminId: string, dirUserId: string, execId: string;
let branchA: string, investorA: string;

beforeAll(async () => {
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'ret-admin@rtx.test') returning id`;
  const [du] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'ret-dir@rtx.test') returning id`;
  const [eu] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'ret-exec@rtx.test') returning id`;
  adminId = au.id; dirUserId = du.id; execId = eu.id;

  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  const [dirRole] = await sql`select id from public.roles where name='direction'`;
  const [execRole] = await sql`select id from public.roles where name='executive'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminId},'Ret Admin','ret-admin@rtx.test',${adminRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${dirUserId},'Ret Dir','ret-dir@rtx.test',${dirRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execId},'Ret Exec','ret-exec@rtx.test',${execRole.id})`;

  const [ba] = await sql`insert into public.branches (name, tier) values ('Rentabilidade Praça A','A') returning id`;
  branchA = ba.id;
  await sql`insert into public.executives (branch_id, name, user_id) values (${branchA},'Exec Ret',${execId})`;

  const [inv] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance)
    values (${branchA}, 'Cotista Ret', 100000, 100000) returning id`;
  investorA = inv.id;
});

afterAll(async () => {
  await sql`delete from auth.users where email in ('ret-admin@rtx.test','ret-dir@rtx.test','ret-exec@rtx.test')`;
  await sql`delete from public.branches where name = 'Rentabilidade Praça A'`;
  await sql.end();
});

describe("migration 0013 investor_returns — estrutura", () => {
  it("colunas presentes", async () => {
    const rows = await sql`
      select column_name from information_schema.columns
      where table_schema='public' and table_name='investor_returns'
      order by column_name`;
    const cols = rows.map((r) => r.column_name);
    expect(cols).toEqual(
      expect.arrayContaining([
        "id", "investor_id", "branch_id", "competence",
        "amount", "disposition", "created_at", "updated_at",
      ]),
    );
  });

  it("unique (investor_id, competence) impede dois lançamentos no mesmo mês", async () => {
    await sql`
      insert into public.investor_returns (investor_id, branch_id, competence, amount, disposition)
      values (${investorA}, ${branchA}, '2026-08-01', 1000, 'paid')`;
    await expect(
      sql`insert into public.investor_returns (investor_id, branch_id, competence, amount, disposition)
          values (${investorA}, ${branchA}, '2026-08-01', 2000, 'paid')`,
    ).rejects.toThrow();
    await sql`delete from public.investor_returns where investor_id = ${investorA}`;
  });

  it("CHECK de disposition rejeita valor fora do domínio", async () => {
    await expect(
      sql`insert into public.investor_returns (investor_id, branch_id, competence, amount, disposition)
          values (${investorA}, ${branchA}, '2026-08-01', 1000, 'sacado')`,
    ).rejects.toThrow();
  });

  it("CHECK de amount rejeita valor negativo", async () => {
    await expect(
      sql`insert into public.investor_returns (investor_id, branch_id, competence, amount, disposition)
          values (${investorA}, ${branchA}, '2026-08-01', -1, 'paid')`,
    ).rejects.toThrow();
  });
});

describe("migration 0013 investor_returns — RLS só liderança", () => {
  it("admin insere e lê", async () => {
    const rows = await asUser(adminId, async (tx) => {
      await tx`insert into public.investor_returns (investor_id, branch_id, competence, amount, disposition)
               values (${investorA}, ${branchA}, '2026-07-01', 1500, 'paid')`;
      return tx`select id from public.investor_returns where competence = '2026-07-01'`;
    });
    expect(rows.length).toBe(1);
  });

  it("diretoria lê o lançamento do admin", async () => {
    const rows = await asUser(dirUserId, async (tx) =>
      tx`select id from public.investor_returns where competence = '2026-07-01'`,
    );
    expect(rows.length).toBe(1);
  });

  it("executivo NÃO lê — mesmo sendo o executivo da praça", async () => {
    const rows = await asUser(execId, async (tx) =>
      tx`select id from public.investor_returns where competence = '2026-07-01'`,
    );
    expect(rows.length).toBe(0);
  });

  it("executivo NÃO escreve", async () => {
    await expect(
      asUser(execId, async (tx) =>
        tx`insert into public.investor_returns (investor_id, branch_id, competence, amount, disposition)
           values (${investorA}, ${branchA}, '2026-06-01', 900, 'paid')`,
      ),
    ).rejects.toThrow();
  });
});
