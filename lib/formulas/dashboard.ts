import { activeCounts, consolidatedMonthlyGoal } from "./kpis";
import { aumTotal, monthCaptation, avgTicket, type InvestorLike, type ContributionLike } from "./crm";
import type { MonthlyGoal } from "./goals";

export type DashboardKpis = {
  aum: number; monthCaptation: number; monthlyGoal: number; goalPct: number | null;
  investors: number; avgTicket: number;
  activeExecutives: number; activeAdvisors: number; activeBranches: number;
};

export function buildDashboardKpis(
  input: {
    branches: { status: string }[]; executives: { status: string }[]; advisors: { status: string }[];
    goalsByBranch: MonthlyGoal[][];
    investors: InvestorLike[]; contributions: ContributionLike[];
  },
  ref: Date,
): DashboardKpis {
  const counts = activeCounts(input);
  const monthlyGoal = consolidatedMonthlyGoal(input.goalsByBranch, ref);
  const aum = aumTotal(input.investors);
  const captation = monthCaptation(input.contributions, ref);
  const investorsCount = input.investors.filter((i) => i.status === "active").length;
  const ticket = avgTicket(input.investors);
  return {
    aum,
    monthCaptation: captation,
    investors: investorsCount,
    avgTicket: ticket,
    monthlyGoal,
    goalPct: monthlyGoal > 0 ? (captation / monthlyGoal) * 100 : null,
    activeBranches: counts.branches,
    activeExecutives: counts.executives,
    activeAdvisors: counts.advisors,
  };
}
