import type { Sql } from "postgres";
import { buildMonthlyGoalRows } from "@/lib/formulas/goals";

export type CreateBranchInput = {
  name: string;
  state?: string | null;
  tier: "A" | "B" | "C";
  status?: "planning" | "deployment" | "active";
  startDate: string; // YYYY-MM-DD
  executiveId?: string | null;
  monthlyTargets: number[]; // deve ter 24 posições
  actorId: string | null; // profiles.id de quem executou a ação (auditoria)
};

export async function createBranchWithGoals(
  db: Sql,
  input: CreateBranchInput,
): Promise<{ branchId: string; goalsCreated: number }> {
  if (input.monthlyTargets.length !== 24) {
    throw new Error("monthlyTargets deve ter exatamente 24 posições");
  }
  const rows = buildMonthlyGoalRows(input.startDate, input.monthlyTargets);

  return db.begin(async (tx) => {
    const [branch] = await tx`
      insert into public.branches (name, state, tier, status, start_date, executive_id)
      values (${input.name}, ${input.state ?? null}, ${input.tier},
              ${input.status ?? "planning"}, ${input.startDate}, ${input.executiveId ?? null})
      returning id`;
    for (const g of rows) {
      await tx`
        insert into public.goals (branch_id, period_type, period_start, period_end, target_amount)
        values (${branch.id}, ${g.periodType}, ${g.periodStart}, ${g.periodEnd}, ${g.targetAmount})`;
    }
    await tx`
      insert into public.audit_logs (user_id, resource, resource_id, action, new_value)
      values (${input.actorId}, 'branches', ${branch.id}, 'create', ${tx.json({ name: input.name, tier: input.tier })})`;
    return { branchId: branch.id, goalsCreated: rows.length };
  });
}
