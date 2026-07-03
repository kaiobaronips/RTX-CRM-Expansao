export type NewGoalRow = {
  periodType: "month";
  periodStart: string; // YYYY-MM-01
  periodEnd: string;   // YYYY-MM-último dia
  targetAmount: number;
};
export type MonthlyGoal = { periodStart: string; targetAmount: number };

export function accumulatedTarget(monthly: number[], months: 6 | 12 | 18 | 24): number {
  return monthly.slice(0, months).reduce((a, b) => a + b, 0);
}

function pad(n: number): string { return String(n).padStart(2, "0"); }

export function buildMonthlyGoalRows(startDate: string, targets: number[]): NewGoalRow[] {
  const [y0, m0] = startDate.split("-").map(Number); // ano, mês
  return targets.map((targetAmount, i) => {
    const monthIndex = m0 - 1 + i;
    const year = y0 + Math.floor(monthIndex / 12);
    const month = (monthIndex % 12) + 1;
    const lastDay = new Date(year, month, 0).getDate();
    return {
      periodType: "month" as const,
      periodStart: `${year}-${pad(month)}-01`,
      periodEnd: `${year}-${pad(month)}-${pad(lastDay)}`,
      targetAmount,
    };
  });
}

export function currentMonthTarget(goals: MonthlyGoal[], ref: Date): number {
  const key = `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}`;
  const hit = goals.find((g) => g.periodStart.startsWith(key));
  return hit ? hit.targetAmount : 0;
}
