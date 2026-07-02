import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

// helper: roda um bloco como um usuário autenticado (uid) com RLS ativa
async function asUser<T>(uid: string, fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    await tx.unsafe(`set local role authenticated`);
    await tx.unsafe(`set local request.jwt.claims = '${JSON.stringify({ sub: uid, role: "authenticated" })}'`);
    return fn(tx);
  });
}

let adminId: string, execId: string, execUserId: string;
let branchA: string, branchB: string;

beforeAll(async () => {
  // cria dois usuários auth crus + profiles (via role service, sem RLS aqui usamos postgres owner)
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'admin@rtx.test') returning id`;
  const [eu] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'exec@rtx.test') returning id`;
  adminId = au.id; execUserId = eu.id;
  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  const [execRole] = await sql`select id from public.roles where name='executive'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminId},'Admin','admin@rtx.test',${adminRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execUserId},'Exec','exec@rtx.test',${execRole.id})`;
  const [ba] = await sql`insert into public.branches (name, tier) values ('Praça A','A') returning id`;
  const [bb] = await sql`insert into public.branches (name, tier) values ('Praça B','A') returning id`;
  branchA = ba.id; branchB = bb.id;
  const [ex] = await sql`insert into public.executives (branch_id, name, user_id) values (${branchA},'Exec da A',${execUserId}) returning id`;
  execId = ex.id;
});

afterAll(async () => {
  await sql`delete from auth.users where email in ('admin@rtx.test','exec@rtx.test')`;
  await sql`delete from public.branches where name in ('Praça A','Praça B')`;
  await sql.end();
});

describe("RLS branches", () => {
  it("executivo enxerga só a própria praça", async () => {
    const rows = await asUser(execUserId, (tx) => tx`select id from public.branches`);
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(branchA);
    expect(ids).not.toContain(branchB);
  });
  it("admin enxerga todas as praças", async () => {
    const rows = await asUser(adminId, (tx) => tx`select id from public.branches`);
    const ids = rows.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining([branchA, branchB]));
  });
});
