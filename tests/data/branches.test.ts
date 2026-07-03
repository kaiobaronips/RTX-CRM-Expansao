import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";
import { createBranchWithGoals } from "@/lib/data/branches";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });
afterAll(async () => { await sql.end(); });

describe("createBranchWithGoals", () => {
  it("cria a praça + 24 metas mensais numa transação", async () => {
    const res = await createBranchWithGoals(sql, {
      name: "Curitiba", state: "PR", tier: "A", status: "planning",
      startDate: "2026-08-01", monthlyTargets: Array(24).fill(50000),
    });
    expect(res.goalsCreated).toBe(24);
    const [{ count }] = await sql`select count(*)::int from public.goals where branch_id = ${res.branchId}`;
    expect(count).toBe(24);
    const [{ count: audit }] = await sql`select count(*)::int from public.audit_logs where resource='branches' and resource_id = ${res.branchId}`;
    expect(audit).toBe(1);
    await sql`delete from public.branches where id = ${res.branchId}`;
  });

  it("rejeita quantidade de metas diferente de 24", async () => {
    await expect(createBranchWithGoals(sql, {
      name: "X", tier: "A", startDate: "2026-08-01", monthlyTargets: Array(12).fill(1),
    })).rejects.toThrow(/24/);
  });
});
