import { currentMonthTarget, type MonthlyGoal } from "./goals";

export function activeCounts(input: {
  branches: { status: string }[];
  executives: { status: string }[];
  advisors: { status: string }[];
}): { branches: number; executives: number; advisors: number } {
  return {
    branches: input.branches.filter((b) => b.status === "active").length,
    executives: input.executives.filter((e) => e.status === "active").length,
    advisors: input.advisors.filter((a) => a.status !== "dismissed").length,
  };
}

export function consolidatedMonthlyGoal(branchGoals: MonthlyGoal[][], ref: Date): number {
  return branchGoals.reduce((sum, goals) => sum + currentMonthTarget(goals, ref), 0);
}
