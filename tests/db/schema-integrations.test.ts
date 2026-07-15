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
let runA: string;

beforeAll(async () => {
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'integ-admin@rtx.test') returning id`;
  const [du] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'integ-dir@rtx.test') returning id`;
  const [eu] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'integ-exec@rtx.test') returning id`;
  adminId = au.id; dirUserId = du.id; execId = eu.id;

  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  const [dirRole] = await sql`select id from public.roles where name='direction'`;
  const [execRole] = await sql`select id from public.roles where name='executive'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminId},'Integ Admin','integ-admin@rtx.test',${adminRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${dirUserId},'Integ Dir','integ-dir@rtx.test',${dirRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execId},'Integ Exec','integ-exec@rtx.test',${execRole.id})`;
});

afterAll(async () => {
  if (runA) await sql`delete from public.integration_runs where id=${runA}`;
  await sql`delete from auth.users where email in ('integ-admin@rtx.test','integ-dir@rtx.test','integ-exec@rtx.test')`;
  await sql.end();
});

describe("migration 0010 — colunas de proveniência em leads", () => {
  it("colunas source e last_synced_at existem em leads", async () => {
    const rows = await sql`
      select column_name from information_schema.columns
      where table_schema='public' and table_name='leads'
      order by column_name`;
    const cols = rows.map((r) => r.column_name);
    expect(cols).toEqual(expect.arrayContaining(["source", "last_synced_at", "external_crm_id"]));
  });

  it("índice único rejeita (source, external_crm_id) duplicado", async () => {
    const [b] = await sql`insert into public.branches (name, tier) values ('Integr Praça','A') returning id`;
    await sql`insert into public.leads (full_name, person_type, branch_id, funnel_stage, lead_status, temperature, source, external_crm_id)
              values ('Lead A','pf',${b.id},'lead_generated','new','warm','csv','EXT-1')`;
    await expect(
      sql`insert into public.leads (full_name, person_type, branch_id, funnel_stage, lead_status, temperature, source, external_crm_id)
          values ('Lead A2','pf',${b.id},'lead_generated','new','warm','csv','EXT-1')`
    ).rejects.toThrow();
    await sql`delete from public.leads where branch_id=${b.id}`;
    await sql`delete from public.branches where id=${b.id}`;
  });
});

describe("migration 0010 — tabela integration_runs existe com as colunas esperadas", () => {
  it("colunas presentes", async () => {
    const rows = await sql`
      select column_name from information_schema.columns
      where table_schema='public' and table_name='integration_runs'
      order by column_name`;
    const cols = rows.map((r) => r.column_name);
    expect(cols).toEqual(
      expect.arrayContaining([
        "id",
        "source",
        "kind",
        "status",
        "rows_total",
        "rows_created",
        "rows_updated",
        "rows_skipped",
        "errors",
        "started_at",
        "finished_at",
        "user_id",
        "created_at",
      ])
    );
  });

  it("CHECK status rejeita valor fora do enum", async () => {
    await expect(
      sql`insert into public.integration_runs (source, status) values ('csv', 'bogus')`
    ).rejects.toThrow();
  });
});

describe("RLS integration_runs — só admin/diretoria acessam", () => {
  it("admin INSERE e LÊ run", async () => {
    const rows = await asUser(adminId, (tx) =>
      tx`insert into public.integration_runs (source, status) values ('csv', 'success') returning id`);
    expect(rows.length).toBe(1);
    runA = rows[0].id;

    const readRows = await asUser(adminId, (tx) => tx`select id from public.integration_runs where id=${runA}`);
    expect(readRows.map((r) => r.id)).toContain(runA);
  });

  it("diretoria LÊ run", async () => {
    const rows = await asUser(dirUserId, (tx) => tx`select id from public.integration_runs where id=${runA}`);
    expect(rows.map((r) => r.id)).toContain(runA);
  });

  it("executivo NÃO lê run (zero linhas ou 42501)", async () => {
    try {
      const rows = await asUser(execId, (tx) => tx`select id from public.integration_runs where id=${runA}`);
      expect(rows.length).toBe(0);
    } catch (err) {
      expect((err as { code?: string }).code).toBe("42501");
    }
  });

  it("executivo NÃO insere run (zero linhas ou 42501)", async () => {
    try {
      const res = await asUser(execId, (tx) =>
        tx`insert into public.integration_runs (source, status) values ('csv', 'success') returning id`);
      expect(res.length).toBe(0);
    } catch (err) {
      expect((err as { code?: string }).code).toBe("42501");
    }
    const [check] = await sql`select count(*)::int as n from public.integration_runs where source='csv' and id<>${runA}`;
    expect(check.n).toBe(0);
  });
});
