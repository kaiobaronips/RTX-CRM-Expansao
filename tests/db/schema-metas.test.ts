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

let adminId: string, execUserId: string;
let branchA: string;

beforeAll(async () => {
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'metas-admin@rtx.test') returning id`;
  const [eu] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'metas-exec@rtx.test') returning id`;
  adminId = au.id; execUserId = eu.id;
  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  const [execRole] = await sql`select id from public.roles where name='executive'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminId},'Metas Admin','metas-admin@rtx.test',${adminRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execUserId},'Metas Exec','metas-exec@rtx.test',${execRole.id})`;

  const [ba] = await sql`insert into public.branches (name, tier) values ('Metas Praça A','A') returning id`;
  branchA = ba.id;
  await sql`insert into public.executives (branch_id, name, user_id) values (${branchA},'Exec Metas A',${execUserId})`;
});

afterAll(async () => {
  await sql`delete from auth.users where email in ('metas-admin@rtx.test','metas-exec@rtx.test')`;
  await sql`delete from public.branches where name in ('Metas Praça A')`;
  await sql.end();
});

describe("migration 0008 metas/pipeline — colunas de atribuição em capital_contributions", () => {
  it("colunas executive_id e advisor_id existem", async () => {
    const rows = await sql`
      select column_name from information_schema.columns
      where table_schema='public' and table_name='capital_contributions'
        and column_name in ('executive_id','advisor_id')
      order by column_name`;
    expect(rows.map((r) => r.column_name)).toEqual(["advisor_id", "executive_id"]);
  });
});

describe("migration 0008 metas/pipeline — stage_probabilities existe e seedada", () => {
  it("tabela stage_probabilities existe", async () => {
    const rows = await sql`
      select table_name from information_schema.tables
      where table_schema='public' and table_name='stage_probabilities'`;
    expect(rows.length).toBe(1);
  });

  it("contém os 5 defaults seedados", async () => {
    const rows = await sql`select stage, probability from public.stage_probabilities order by stage`;
    const asMap = Object.fromEntries(rows.map((r) => [r.stage, Number(r.probability)]));
    expect(asMap).toEqual({
      lead_generated: 0.05,
      qualified: 0.15,
      meeting_done: 0.3,
      proposal_sent: 0.6,
      closed_won: 1,
    });
  });
});

describe("RLS stage_probabilities — leitura liberada, escrita só Admin/Diretoria", () => {
  it("executivo (não-admin/diretoria) LÊ stage_probabilities", async () => {
    const rows = await asUser(execUserId, (tx) => tx`select stage, probability from public.stage_probabilities`);
    expect(rows.length).toBe(5);
  });

  it("executivo NÃO atualiza stage_probabilities (zero linhas)", async () => {
    const res = await asUser(execUserId, (tx) =>
      tx`update public.stage_probabilities set probability = 0.99 where stage = 'qualified'`);
    expect(res.count).toBe(0);
    const [row] = await sql`select probability from public.stage_probabilities where stage='qualified'`;
    expect(Number(row.probability)).toBe(0.15);
  });

  it("admin ATUALIZA stage_probabilities (1 linha)", async () => {
    const res = await asUser(adminId, (tx) =>
      tx`update public.stage_probabilities set probability = 0.20 where stage = 'qualified'`);
    expect(res.count).toBe(1);
    const [row] = await sql`select probability from public.stage_probabilities where stage='qualified'`;
    expect(Number(row.probability)).toBe(0.2);
    // restaura o default para não vazar estado entre testes
    await sql`update public.stage_probabilities set probability = 0.15 where stage = 'qualified'`;
  });
});
