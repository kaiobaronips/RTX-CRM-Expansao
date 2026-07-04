import { buildMonthlyGoalRows } from "@/lib/formulas/goals";

const monthShortFormatter = new Intl.DateTimeFormat("pt-BR", { month: "short" });

/**
 * 24 rótulos pt-BR "jul/2026" derivados de buildMonthlyGoalRows, a partir do
 * mês/ano do startDate. Reusa a mesma lógica de virada de ano/mês das metas.
 */
export function monthLabels(startDate: string): string[] {
  const rows = buildMonthlyGoalRows(startDate, Array(24).fill(0));
  return rows.map((row) => {
    const [year, month] = row.periodStart.split("-").map(Number);
    const monthName = monthShortFormatter.format(new Date(year, month - 1, 1)).replace(/\.$/, "");
    return `${monthName}/${year}`;
  });
}

export type GoalProgressInput = { targetAmount: number; realizedAmount: number };
export type GoalProgress = { totalTarget: number; totalRealized: number; pct: number | null };

/**
 * Soma target/realized de uma lista de metas (ex.: as 24 mensais de uma
 * praça). pct é null quando o alvo total é 0 (evita divisão por zero).
 */
export function goalsProgress(goals: GoalProgressInput[]): GoalProgress {
  const totalTarget = goals.reduce((sum, g) => sum + g.targetAmount, 0);
  const totalRealized = goals.reduce((sum, g) => sum + g.realizedAmount, 0);
  const pct = totalTarget === 0 ? null : (totalRealized / totalTarget) * 100;
  return { totalTarget, totalRealized, pct };
}
