import { describe, it, expect } from "vitest";
import { buildDashboardKpis } from "@/lib/formulas/dashboard";

const base = {
  branches: [{ status: "active" }, { status: "planning" }],
  executives: [{ status: "active" }, { status: "attention" }], // attention NÃO conta (decisão Kaio)
  advisors: [{ status: "active" }, { status: "attention" }, { status: "dismissed" }], // attention conta
  goalsByBranch: [
    [{ periodStart: "2026-07-01", targetAmount: 100000 }],
    [{ periodStart: "2026-07-01", targetAmount: 50000 }],
  ],
  realizedMonth: 0,
};

describe("buildDashboardKpis", () => {
  it("consolida contagens e meta do mês; financeiros zerados no M1", () => {
    const k = buildDashboardKpis(base, new Date("2026-07-15"));
    expect(k.activeBranches).toBe(1);
    expect(k.activeExecutives).toBe(1);
    expect(k.activeAdvisors).toBe(2);
    expect(k.monthlyGoal).toBe(150000);
    expect(k.goalPct).toBe(0);            // meta > 0 e realizado 0
    expect(k.aum).toBe(0); expect(k.monthCaptation).toBe(0);
    expect(k.investors).toBe(0); expect(k.avgTicket).toBe(0);
  });
  it("goalPct é null quando não há meta no mês", () => {
    const k = buildDashboardKpis({ ...base, goalsByBranch: [] }, new Date("2026-07-15"));
    expect(k.monthlyGoal).toBe(0);
    expect(k.goalPct).toBeNull();
  });
});
