import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { createBranchWithGoals } from "@/lib/data/branches";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

let actorId: string;

beforeAll(async () => {
  // cria um auth.users + profiles real para usar como ator da auditoria (Fix 1)
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'branches-actor@rtx.test') returning id`;
  actorId = au.id;
  const [role] = await sql`select id from public.roles where name='admin'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${actorId},'Actor','branches-actor@rtx.test',${role.id})`;
});

afterAll(async () => {
  await sql`delete from auth.users where id = ${actorId}`;
  await sql.end();
});

describe("createBranchWithGoals", () => {
  it("cria a praça + 24 metas mensais numa transação", async () => {
    const res = await createBranchWithGoals(sql, {
      name: "Curitiba", state: "PR", tier: "A", status: "planning",
      startDate: "2026-08-01", monthlyTargets: Array(24).fill(50000),
      actorId,
    });
    expect(res.goalsCreated).toBe(24);
    const [{ count }] = await sql`select count(*)::int from public.goals where branch_id = ${res.branchId}`;
    expect(count).toBe(24);
    const [audit] = await sql`select user_id, count(*)::int as count from public.audit_logs where resource='branches' and resource_id = ${res.branchId} group by user_id`;
    expect(audit.count).toBe(1);
    expect(audit.user_id).toBe(actorId);
    await sql`delete from public.branches where id = ${res.branchId}`;
  });

  it("rejeita quantidade de metas diferente de 24", async () => {
    await expect(createBranchWithGoals(sql, {
      name: "X", tier: "A", startDate: "2026-08-01", monthlyTargets: Array(12).fill(1),
      actorId: null,
    })).rejects.toThrow(/24/);
  });

  it("rollback: falha no insert da praça não deixa nada persistido (Fix 2)", async () => {
    const name = "Praça Rollback Teste";
    await expect(createBranchWithGoals(sql, {
      name, tier: "Z" as unknown as "A" | "B" | "C", startDate: "2026-08-01",
      monthlyTargets: Array(24).fill(1000), actorId,
    })).rejects.toThrow();

    const [{ count }] = await sql`select count(*)::int from public.branches where name = ${name}`;
    expect(count).toBe(0);
  });
});
