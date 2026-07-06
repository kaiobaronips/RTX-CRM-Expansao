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

let adminId: string, dirUserId: string, execUserId: string;
let branchA: string, branchB: string;
let leadA: string;
let investorA: string;

beforeAll(async () => {
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'crm-admin@rtx.test') returning id`;
  const [du] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'crm-dir@rtx.test') returning id`;
  const [eu] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'crm-exec@rtx.test') returning id`;
  adminId = au.id; dirUserId = du.id; execUserId = eu.id;
  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  const [dirRole] = await sql`select id from public.roles where name='direction'`;
  const [execRole] = await sql`select id from public.roles where name='executive'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminId},'CRM Admin','crm-admin@rtx.test',${adminRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${dirUserId},'CRM Dir','crm-dir@rtx.test',${dirRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execUserId},'CRM Exec','crm-exec@rtx.test',${execRole.id})`;

  const [ba] = await sql`insert into public.branches (name, tier) values ('CRM Praça A','A') returning id`;
  const [bb] = await sql`insert into public.branches (name, tier) values ('CRM Praça B','A') returning id`;
  branchA = ba.id; branchB = bb.id;

  await sql`insert into public.executives (branch_id, name, user_id) values (${branchA},'Exec CRM A',${execUserId})`;

  const [lead] = await sql`insert into public.leads (full_name, branch_id) values ('Lead Owner A', ${branchA}) returning id`;
  leadA = lead.id;

  const [inv] = await sql`insert into public.investors (branch_id, full_name) values (${branchA}, 'Investor Owner A') returning id`;
  investorA = inv.id;
});

afterAll(async () => {
  await sql`delete from auth.users where email in ('crm-admin@rtx.test','crm-dir@rtx.test','crm-exec@rtx.test')`;
  await sql`delete from public.branches where name in ('CRM Praça A','CRM Praça B')`;
  await sql.end();
});

describe("migration 0007 crm — tabelas existem", () => {
  it("cria as 7 tabelas do funil CRM", async () => {
    const rows = await sql`
      select table_name from information_schema.tables
      where table_schema='public' and table_name in
        ('leads','opportunities','activities','meetings','proposals','investors','capital_contributions')
      order by table_name`;
    expect(rows.map((r) => r.table_name)).toEqual([
      "activities","capital_contributions","investors","leads","meetings","opportunities","proposals",
    ]);
  });
});

describe("RLS leads — escrita e leitura por praça", () => {
  it("executivo INSERE lead na própria praça", async () => {
    const rows = await asUser(execUserId, (tx) =>
      tx`insert into public.leads (full_name, branch_id) values ('Novo Lead A', ${branchA}) returning id`);
    expect(rows.length).toBe(1);
    await sql`delete from public.leads where id=${rows[0].id}`;
  });

  it("executivo NÃO insere lead em praça alheia (rejeitado)", async () => {
    await expect(
      asUser(execUserId, (tx) => tx`insert into public.leads (full_name, branch_id) values ('Lead B', ${branchB}) returning id`)
    ).rejects.toThrow();
  });

  it("executivo lê leads da própria praça e não da alheia", async () => {
    const [leadB] = await sql`insert into public.leads (full_name, branch_id) values ('Lead Owner B', ${branchB}) returning id`;
    try {
      const rows = await asUser(execUserId, (tx) => tx`select id from public.leads`);
      const ids = rows.map((r) => r.id);
      expect(ids).toContain(leadA);
      expect(ids).not.toContain(leadB.id);
    } finally {
      await sql`delete from public.leads where id=${leadB.id}`;
    }
  });

  it("direction lê leads de ambas as praças", async () => {
    const [leadB] = await sql`insert into public.leads (full_name, branch_id) values ('Lead Owner B2', ${branchB}) returning id`;
    try {
      const rows = await asUser(dirUserId, (tx) => tx`select id from public.leads`);
      const ids = rows.map((r) => r.id);
      expect(ids).toEqual(expect.arrayContaining([leadA, leadB.id]));
    } finally {
      await sql`delete from public.leads where id=${leadB.id}`;
    }
  });
});

describe("RLS capital_contributions — aporte é privilégio de admin", () => {
  it("executivo NÃO insere capital_contribution (rejeitado)", async () => {
    await expect(
      asUser(execUserId, (tx) =>
        tx`insert into public.capital_contributions (investor_id, branch_id, amount, contribution_date)
           values (${investorA}, ${branchA}, 1000, '2026-07-01') returning id`)
    ).rejects.toThrow();
  });

  it("admin INSERE capital_contribution em investor da praça A", async () => {
    const rows = await asUser(adminId, (tx) =>
      tx`insert into public.capital_contributions (investor_id, branch_id, amount, contribution_date)
         values (${investorA}, ${branchA}, 1000, '2026-07-01') returning id`);
    expect(rows.length).toBe(1);
    await sql`delete from public.capital_contributions where id=${rows[0].id}`;
  });
});

describe("RLS investors — leitura por praça", () => {
  it("executivo lê investors da própria praça", async () => {
    const rows = await asUser(execUserId, (tx) => tx`select id from public.investors`);
    expect(rows.map((r) => r.id)).toContain(investorA);
  });
});
