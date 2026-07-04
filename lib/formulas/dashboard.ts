import { activeCounts, consolidatedMonthlyGoal } from "./kpis";
import type { MonthlyGoal } from "./goals";

export type DashboardKpis = {
  aum: number; monthCaptation: number; monthlyGoal: number; goalPct: number | null;
  investors: number; avgTicket: number;
  activeExecutives: number; activeAdvisors: number; activeBranches: number;
};

export function buildDashboardKpis(
  input: {
    branches: { status: string }[]; executives: { status: string }[]; advisors: { status: string }[];
    goalsByBranch: MonthlyGoal[][]; realizedMonth: number;
  },
  ref: Date,
): DashboardKpis {
  const counts = activeCounts(input);
  const monthlyGoal = consolidatedMonthlyGoal(input.goalsByBranch, ref);
  return {
    aum: 0, monthCaptation: input.realizedMonth, investors: 0, avgTicket: 0, // financeiro real chega no M2
    monthlyGoal,
    goalPct: monthlyGoal > 0 ? (input.realizedMonth / monthlyGoal) * 100 : null,
    activeBranches: counts.branches,
    activeExecutives: counts.executives,
    activeAdvisors: counts.advisors,
  };
}
