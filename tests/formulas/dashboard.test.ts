import { describe, it, expect } from "vitest";
import { buildDashboardKpis } from "@/lib/formulas/dashboard";
import type { InvestorLike, ContributionLike } from "@/lib/formulas/crm";

const base = {
  branches: [{ status: "active" }, { status: "planning" }],
  executives: [{ status: "active" }, { status: "attention" }], // attention NÃO conta (decisão Kaio)
  advisors: [{ status: "active" }, { status: "attention" }, { status: "dismissed" }], // attention conta
  goalsByBranch: [
    [{ periodStart: "2026-07-01", targetAmount: 100000 }],
    [{ periodStart: "2026-07-01", targetAmount: 50000 }],
  ],
  investors: [] as InvestorLike[],
  contributions: [] as ContributionLike[],
};

describe("buildDashboardKpis", () => {
  it("consolida contagens e meta do mês; financeiros zerados quando não há investors/contribuições", () => {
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

  it("calcula aum/investors/ticket a partir de investors ativos+redeemed e capta o mês de referência", () => {
    const investors: InvestorLike[] = [
      { currentBalance: 100000, status: "active" },
      { currentBalance: 50000, status: "active" },
      { currentBalance: 30000, status: "redeemed" },
    ];
    const contributions: ContributionLike[] = [
      { amount: 10000, contributionDate: "2026-07-05" }, // dentro do mês de ref
      { amount: 20000, contributionDate: "2026-07-20" }, // dentro do mês de ref
      { amount: 999, contributionDate: "2026-06-30" }, // fora (mês anterior)
    ];
    const k = buildDashboardKpis(
      { ...base, investors, contributions },
      new Date("2026-07-15"),
    );
    expect(k.aum).toBe(150000);
    expect(k.investors).toBe(2);
    expect(k.avgTicket).toBe(75000);
    expect(k.monthCaptation).toBe(30000);
    expect(k.goalPct).toBe(20); // 30000 / 150000 * 100
  });
});
