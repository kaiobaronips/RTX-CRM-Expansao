import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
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

// helper: roda um bloco como anônimo (sem jwt claims), papel anon
async function asAnon<T>(fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    await tx.unsafe(`set local role anon`);
    return fn(tx);
  }) as unknown as Promise<T>;
}

let adminId: string, dirUserId: string, execUserId: string;
let branchA: string, branchB: string;
let goalId: string;

beforeAll(async () => {
  // cria três usuários auth crus + profiles (via role service, sem RLS aqui usamos postgres owner)
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'admin@rtx.test') returning id`;
  const [du] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'dir@rtx.test') returning id`;
  const [eu] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'exec@rtx.test') returning id`;
  adminId = au.id; dirUserId = du.id; execUserId = eu.id;
  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  const [dirRole] = await sql`select id from public.roles where name='direction'`;
  const [execRole] = await sql`select id from public.roles where name='executive'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminId},'Admin','admin@rtx.test',${adminRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${dirUserId},'Dir','dir@rtx.test',${dirRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execUserId},'Exec','exec@rtx.test',${execRole.id})`;
  const [ba] = await sql`insert into public.branches (name, tier) values ('Praça A','A') returning id`;
  const [bb] = await sql`insert into public.branches (name, tier) values ('Praça B','A') returning id`;
  branchA = ba.id; branchB = bb.id;
  // executivo vinculado à Praça A
  await sql`insert into public.executives (branch_id, name, user_id) values (${branchA},'Exec da A',${execUserId}) returning id`;
  // meta na Praça A (criada como owner, ignora RLS) — usada nos testes de update de goals
  const [g] = await sql`
    insert into public.goals (branch_id, period_type, period_start, period_end, target_amount)
    values (${branchA},'month','2026-07-01','2026-07-31',100) returning id`;
  goalId = g.id;
});

afterAll(async () => {
  await sql`delete from auth.users where email in ('admin@rtx.test','dir@rtx.test','exec@rtx.test')`;
  await sql`delete from public.branches where name in ('Praça A','Praça B')`;
  await sql.end();
});

describe("RLS branches — leitura por papel", () => {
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
  it("direction enxerga todas as praças", async () => {
    const rows = await asUser(dirUserId, (tx) => tx`select id from public.branches`);
    const ids = rows.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining([branchA, branchB]));
  });
});

describe("RLS branches — escrita negada para executivo", () => {
  it("executivo NÃO atualiza a própria praça (0 linhas)", async () => {
    const res = await asUser(execUserId, (tx) => tx`update public.branches set state='XX' where id=${branchA}`);
    expect(res.count).toBe(0);
  });
  it("executivo NÃO insere em executives da própria praça (rejeitado)", async () => {
    await expect(
      asUser(execUserId, (tx) => tx`insert into public.executives (branch_id, name) values (${branchA},'Fake') returning id`)
    ).rejects.toThrow();
  });
  it("executivo NÃO insere goals da própria praça (rejeitado)", async () => {
    await expect(
      asUser(execUserId, (tx) => tx`
        insert into public.goals (branch_id, period_type, period_start, period_end)
        values (${branchA},'month','2026-08-01','2026-08-31') returning id`)
    ).rejects.toThrow();
  });
});

describe("RLS advisors — executivo gere a própria praça, não as outras", () => {
  it("executivo INSERE e ATUALIZA advisor da própria praça; NÃO insere/move para outra praça", async () => {
    // INSERT na própria praça: permitido
    const inserted = await asUser(execUserId, (tx) =>
      tx`insert into public.advisors (branch_id, name) values (${branchA},'Adv A') returning id`);
    expect(inserted.length).toBe(1);
    const advId = inserted[0].id;
    try {
      // UPDATE do próprio advisor: permitido
      const upd = await asUser(execUserId, (tx) =>
        tx`update public.advisors set name='Adv A2' where id=${advId}`);
      expect(upd.count).toBe(1);

      // INSERT em outra praça: rejeitado pelo with check de advisors_rw_exec
      await expect(
        asUser(execUserId, (tx) => tx`insert into public.advisors (branch_id, name) values (${branchB},'Adv B') returning id`)
      ).rejects.toThrow();

      // MOVER advisor da própria praça para outra: rejeitado pelo with check
      await expect(
        asUser(execUserId, (tx) => tx`update public.advisors set branch_id=${branchB} where id=${advId}`)
      ).rejects.toThrow();
    } finally {
      await sql`delete from public.advisors where id=${advId}`;
    }
  });
});

describe("RLS goals — update só para direction/admin", () => {
  it("direction ATUALIZA goals (1 linha)", async () => {
    const res = await asUser(dirUserId, (tx) => tx`update public.goals set target_amount=999 where id=${goalId}`);
    expect(res.count).toBe(1);
  });
  it("executivo NÃO atualiza goals (0 linhas)", async () => {
    const res = await asUser(execUserId, (tx) => tx`update public.goals set target_amount=1 where id=${goalId}`);
    expect(res.count).toBe(0);
  });
});

describe("RLS produtos — CUD só admin", () => {
  it("executivo NÃO insere produto (rejeitado)", async () => {
    await expect(
      asUser(execUserId, (tx) => tx`
        insert into public.products (name, code, term_label, min_investment, monthly_return_min, monthly_return_max)
        values ('Hack','HACK','x',1,0.0100,0.0200) returning id`)
    ).rejects.toThrow();
  });
});

describe("RLS anon — negado sem jwt", () => {
  it("anon não enxerga praças (negado ou 0 linhas)", async () => {
    let rows: { id: string }[] = [];
    let denied = false;
    try {
      rows = await asAnon((tx) => tx`select id from public.branches`);
    } catch {
      denied = true;
    }
    expect(denied || rows.length === 0).toBe(true);
  });
});

describe("RLS Diretoria — leitura de audit_logs e profiles (Fix 3)", () => {
  it("direction lê audit_logs; executivo NÃO lê audit_logs", async () => {
    const marker = randomUUID();
    try {
      await sql`insert into public.audit_logs (user_id, resource, resource_id, action) values (${dirUserId},'branches',${marker},'create')`;

      const asDirection = await asUser(dirUserId, (tx) => tx`select id from public.audit_logs where resource_id=${marker}`);
      expect(asDirection.length).toBe(1);

      const asExec = await asUser(execUserId, (tx) => tx`select id from public.audit_logs where resource_id=${marker}`);
      expect(asExec.length).toBe(0);
    } finally {
      await sql`delete from public.audit_logs where resource_id=${marker}`;
    }
  });

  it("direction lê profiles de outro usuário; executivo NÃO lê profiles de outro usuário", async () => {
    const asDirection = await asUser(dirUserId, (tx) => tx`select id from public.profiles where id=${execUserId}`);
    expect(asDirection.length).toBe(1);

    const asExec = await asUser(execUserId, (tx) => tx`select id from public.profiles where id=${dirUserId}`);
    expect(asExec.length).toBe(0);
  });
});

describe("RLS audit_logs — forja bloqueada (Fix 1)", () => {
  it("executivo NÃO grava log com user_id de outro usuário; grava com o próprio uid", async () => {
    // Sem RETURNING: audit_logs é write-only para não-admin (SELECT só admin);
    // RETURNING forçaria a checagem da policy de SELECT e falharia por outro motivo.
    const markerForge = randomUUID();
    const markerSelf = randomUUID();
    try {
      // forja: user_id = admin (outro usuário) -> rejeitado pelo with check (user_id = auth.uid())
      await expect(
        asUser(execUserId, (tx) =>
          tx`insert into public.audit_logs (user_id, resource, resource_id, action) values (${adminId},'branches',${markerForge},'update')`)
      ).rejects.toThrow();

      // legítimo: user_id = próprio uid -> permitido
      const res = await asUser(execUserId, (tx) =>
        tx`insert into public.audit_logs (user_id, resource, resource_id, action) values (${execUserId},'branches',${markerSelf},'update')`);
      expect(res.count).toBe(1);

      // confirma que a forja não gravou nada e o legítimo gravou (leitura como owner/superuser)
      const [forged] = await sql`select count(*)::int as n from public.audit_logs where resource_id=${markerForge}`;
      const [legit] = await sql`select count(*)::int as n from public.audit_logs where resource_id=${markerSelf}`;
      expect(forged.n).toBe(0);
      expect(legit.n).toBe(1);
    } finally {
      await sql`delete from public.audit_logs where resource_id in (${markerForge}, ${markerSelf})`;
    }
  });
});

describe("RLS status — usuário inativado perde acesso (migration 0006)", () => {
  it("executivo inativado deixa de enxergar a própria praça; reativado volta", async () => {
    try {
      // inativa o perfil do executivo (como owner, ignora RLS)
      await sql`update public.profiles set status='inactive' where id=${execUserId}`;
      const rows = await asUser(execUserId, (tx) => tx`select id from public.branches`);
      expect(rows.map((r) => r.id)).not.toContain(branchA); // acesso revogado
    } finally {
      await sql`update public.profiles set status='active' where id=${execUserId}`;
    }
    // reativado: volta a enxergar
    const rows = await asUser(execUserId, (tx) => tx`select id from public.branches`);
    expect(rows.map((r) => r.id)).toContain(branchA);
  });

  it("admin inativado perde TODO acesso (nem lê branches)", async () => {
    try {
      await sql`update public.profiles set status='inactive' where id=${adminId}`;
      const rows = await asUser(adminId, (tx) => tx`select id from public.branches`);
      expect(rows.length).toBe(0);
    } finally {
      await sql`update public.profiles set status='active' where id=${adminId}`;
    }
  });
});
