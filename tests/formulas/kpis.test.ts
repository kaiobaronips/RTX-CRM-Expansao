import { describe, it, expect } from "vitest";
import { activeCounts, consolidatedMonthlyGoal } from "@/lib/formulas/kpis";

describe("activeCounts", () => {
  it("conta entidades ativas", () => {
    const r = activeCounts({
      branches: [{ status: "active" }, { status: "planning" }],
      executives: [{ status: "active" }, { status: "dismissed" }],
      advisors: [{ status: "active" }, { status: "active" }, { status: "attention" }],
    });
    expect(r).toEqual({ branches: 1, executives: 1, advisors: 3 });
  });
});

describe("consolidatedMonthlyGoal", () => {
  it("soma a meta do mês de todas as praças", () => {
    const p1 = [{ periodStart: "2026-03-01", targetAmount: 100 }];
    const p2 = [{ periodStart: "2026-03-01", targetAmount: 250 }];
    expect(consolidatedMonthlyGoal([p1, p2], new Date("2026-03-05"))).toBe(350);
  });
});
