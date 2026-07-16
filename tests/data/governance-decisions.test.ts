import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createDecision, updateDecision } from "@/lib/data/governance-decisions";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const PASSWORD = "govdecisions-test-pass-1234";

const execEmail = "govdecisions-exec@rtx.test";
const adminEmail = "govdecisions-admin@rtx.test";

let execClient: SupabaseClient<Database>;
let adminClient: SupabaseClient<Database>;
let execUserId: string;
let adminUserId: string;
let branchId: string;
let executiveRowId: string;

beforeAll(async () => {
  const admin = createAdminSupabase();

  const [execRole] = await sql`select id from public.roles where name='executive'`;
  const [adminRole] = await sql`select id from public.roles where name='admin'`;

  const { data: execUser, error: execErr } = await admin.auth.admin.createUser({
    email: execEmail,
    password: PASSWORD,
    email_confirm: true,
  });
  if (execErr || !execUser.user) throw execErr ?? new Error("falha ao criar usuário executivo de teste");
  execUserId = execUser.user.id;

  const { data: adminUser, error: adminErr } = await admin.auth.admin.createUser({
    email: adminEmail,
    password: PASSWORD,
    email_confirm: true,
  });
  if (adminErr || !adminUser.user) throw adminErr ?? new Error("falha ao criar usuário admin de teste");
  adminUserId = adminUser.user.id;

  await sql`insert into public.profiles (id, name, email, role_id) values (${execUserId},'Govdecisions Exec',${execEmail},${execRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminUserId},'Govdecisions Admin',${adminEmail},${adminRole.id})`;

  const [branch] = await sql`
    insert into public.branches (name, tier, status)
    values ('Gov Data Praça', 'A', 'active')
    returning id`;
  branchId = branch.id;

  const [executiveRow] = await sql`
    insert into public.executives (branch_id, name, user_id)
    values (${branchId}, 'Govdecisions Exec', ${execUserId})
    returning id`;
  executiveRowId = executiveRow.id;

  execClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const execSignIn = await execClient.auth.signInWithPassword({ email: execEmail, password: PASSWORD });
  if (execSignIn.error) throw execSignIn.error;

  adminClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const adminSignIn = await adminClient.auth.signInWithPassword({ email: adminEmail, password: PASSWORD });
  if (adminSignIn.error) throw adminSignIn.error;
});

afterAll(async () => {
  await sql`delete from public.audit_logs where resource = 'governance_decisions' and user_id in (${execUserId},${adminUserId})`;
  await sql`delete from public.governance_decisions where branch_id = ${branchId}`;
  await sql`delete from public.executives where id = ${executiveRowId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from auth.users where id in (${execUserId},${adminUserId})`;
  await sql.end();
});

describe("createDecision", () => {
  it("admin cria decisão com sucesso: linha persistida com status 'open', created_by preenchido, e audita 'create'", async () => {
    const res = await createDecision(adminClient, {
      weekStart: "2026-07-13",
      branchId,
      decision: "X",
      responsibleUserId: adminUserId,
      nextStep: "Y",
      dueDate: "2026-07-20",
    });
    expect(res).toHaveProperty("id");
    if (!("id" in res)) throw new Error("esperava sucesso");

    const [row] = await sql`select * from public.governance_decisions where id = ${res.id}`;
    expect(row.status).toBe("open");
    expect(row.created_by).toBe(adminUserId);
    expect(row.decision).toBe("X");
    expect(row.next_step).toBe("Y");

    const [audit] = await sql`
      select * from public.audit_logs
      where resource = 'governance_decisions' and resource_id = ${res.id}
      order by created_at desc limit 1`;
    expect(audit.action).toBe("create");
  });

  it("executivo (não-privilegiado) recebe erro de permissão e não persiste (RLS write nega)", async () => {
    const [{ count: before }] = await sql`select count(*)::int as count from public.governance_decisions where branch_id = ${branchId}`;

    const res = await createDecision(execClient, {
      weekStart: "2026-07-13",
      branchId,
      decision: "Tentativa executivo",
      responsibleUserId: null,
      nextStep: null,
      dueDate: null,
    });
    expect(res).toEqual({ error: "Sem permissão." });

    const [{ count: after }] = await sql`select count(*)::int as count from public.governance_decisions where branch_id = ${branchId}`;
    expect(after).toBe(before);
  });

  it("rejeita decision vazio/whitespace antes de tocar o banco", async () => {
    const [{ count: before }] = await sql`select count(*)::int as count from public.governance_decisions where branch_id = ${branchId}`;

    const res = await createDecision(adminClient, {
      weekStart: "2026-07-13",
      branchId,
      decision: "   ",
      responsibleUserId: null,
      nextStep: null,
      dueDate: null,
    });
    expect(res).toEqual({ error: "Descreva a decisão." });

    const [{ count: after }] = await sql`select count(*)::int as count from public.governance_decisions where branch_id = ${branchId}`;
    expect(after).toBe(before);
  });

  it("rejeita weekStart em formato inválido", async () => {
    const res = await createDecision(adminClient, {
      weekStart: "13-07-2026",
      branchId,
      decision: "X",
      responsibleUserId: null,
      nextStep: null,
      dueDate: null,
    });
    expect(res).toEqual({ error: "Semana inválida." });
  });

  it("rejeita dueDate em formato inválido", async () => {
    const res = await createDecision(adminClient, {
      weekStart: "2026-07-13",
      branchId,
      decision: "X",
      responsibleUserId: null,
      nextStep: null,
      dueDate: "20-07-2026",
    });
    expect(res).toEqual({ error: "Prazo inválido." });
  });
});

describe("updateDecision", () => {
  it("admin atualiza status e next_step com sucesso e audita 'update'", async () => {
    const created = await createDecision(adminClient, {
      weekStart: "2026-07-13",
      branchId,
      decision: "Para atualizar",
      responsibleUserId: adminUserId,
      nextStep: "Y",
      dueDate: "2026-07-20",
    });
    if (!("id" in created)) throw new Error("esperava sucesso na criação");

    const res = await updateDecision(adminClient, { id: created.id, status: "done", nextStep: "Z" });
    expect(res).toEqual({ ok: true });

    const [row] = await sql`select * from public.governance_decisions where id = ${created.id}`;
    expect(row.status).toBe("done");
    expect(row.next_step).toBe("Z");

    const [audit] = await sql`
      select * from public.audit_logs
      where resource = 'governance_decisions' and resource_id = ${created.id} and action = 'update'
      order by created_at desc limit 1`;
    expect(audit.action).toBe("update");
  });

  it("rejeita status inválido", async () => {
    const created = await createDecision(adminClient, {
      weekStart: "2026-07-13",
      branchId,
      decision: "Para status inválido",
      responsibleUserId: null,
      nextStep: null,
      dueDate: null,
    });
    if (!("id" in created)) throw new Error("esperava sucesso na criação");

    const res = await updateDecision(adminClient, { id: created.id, status: "bogus" });
    expect(res).toEqual({ error: "Status inválido." });
  });
});
