import { describe, it, expect } from "vitest";
import { accumulatedTarget, currentMonthTarget, buildMonthlyGoalRows } from "@/lib/formulas/goals";

describe("accumulatedTarget", () => {
  it("soma os primeiros N meses", () => {
    const monthly = Array.from({ length: 24 }, (_, i) => (i + 1) * 100); // 100..2400
    expect(accumulatedTarget(monthly, 6)).toBe(100+200+300+400+500+600);
    expect(accumulatedTarget(monthly, 24)).toBe(monthly.reduce((a, b) => a + b, 0));
  });
});

describe("buildMonthlyGoalRows", () => {
  it("gera 24 linhas mensais a partir da data de início", () => {
    const rows = buildMonthlyGoalRows("2026-01-15", Array(24).fill(1000));
    expect(rows).toHaveLength(24);
    expect(rows[0]).toEqual({ periodType: "month", periodStart: "2026-01-01", periodEnd: "2026-01-31", targetAmount: 1000 });
    expect(rows[1].periodStart).toBe("2026-02-01");
    expect(rows[11].periodStart).toBe("2026-12-01");
    expect(rows[12].periodStart).toBe("2027-01-01");
  });
});

describe("currentMonthTarget", () => {
  it("acha a meta do mês de referência", () => {
    const goals = buildMonthlyGoalRows("2026-01-01", Array.from({ length: 24 }, (_, i) => i + 1))
      .map((g) => ({ periodStart: g.periodStart, targetAmount: g.targetAmount }));
    expect(currentMonthTarget(goals, new Date("2026-03-10"))).toBe(3);
  });
  it("retorna 0 se não houver meta no mês", () => {
    expect(currentMonthTarget([], new Date("2026-03-10"))).toBe(0);
  });
});
