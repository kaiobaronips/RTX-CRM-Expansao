import { describe, it, expect } from "vitest";
import {
  capitalRaised,
  sumAmounts,
  totalCapitalCost,
  costOverAum,
  suggestedReturn,
  monthlySeries,
} from "@/lib/formulas/financial";
import { monthKeyToCompetence, monthShortLabel } from "@/lib/formulas/months";

describe("capitalRaised", () => {
  it("soma invested_amount só dos cotistas ativos", () => {
    expect(
      capitalRaised([
        { investedAmount: 100000, status: "active" },
        { investedAmount: 50000, status: "active" },
        { investedAmount: 999999, status: "redeemed" },
        { investedAmount: 888888, status: "inactive" },
      ]),
    ).toBe(150000);
  });

  it("lista vazia → 0", () => {
    expect(capitalRaised([])).toBe(0);
  });
});

describe("sumAmounts / totalCapitalCost", () => {
  it("soma amounts", () => {
    expect(sumAmounts([{ amount: 10.5 }, { amount: 4.5 }])).toBe(15);
  });

  it("custo total é a soma de rentabilidade e comissões", () => {
    expect(totalCapitalCost(131800, 26300)).toBe(158100);
  });
});

describe("costOverAum", () => {
  it("razão do custo sobre o AUM", () => {
    expect(costOverAum(158100, 13180000)).toBeCloseTo(0.011995, 6);
  });

  it("AUM zero → null (não existe base para o percentual)", () => {
    expect(costOverAum(1000, 0)).toBeNull();
  });
});

describe("suggestedReturn", () => {
  it("aplica a taxa percentual sobre o saldo, arredondando a 2 casas", () => {
    expect(suggestedReturn(500000, 1.05)).toBe(5250);
  });

  it("arredonda meio centavo para cima", () => {
    expect(suggestedReturn(333.33, 1)).toBe(3.33);
  });

  it("saldo zero → 0", () => {
    expect(suggestedReturn(0, 1.05)).toBe(0);
  });
});

describe("monthlySeries", () => {
  const contributions = [
    { amount: 100000, contributionDate: "2026-06-10" },
    { amount: 50000, contributionDate: "2026-07-05" },
    { amount: 25000, contributionDate: "2026-08-02" },
  ];
  const returns = [
    { amount: 1000, competence: "2026-07-01", disposition: "reinvested" as const },
    { amount: 500, competence: "2026-07-01", disposition: "paid" as const },
    { amount: 2000, competence: "2026-08-01", disposition: "paid" as const },
  ];
  const ref = new Date(2026, 7, 15); // agosto/2026

  it("devolve sempre 12 pontos, do mais antigo ao mais recente", () => {
    const series = monthlySeries(contributions, returns, ref);
    expect(series.length).toBe(12);
    expect(series[0].monthKey).toBe("2025-09");
    expect(series[11].monthKey).toBe("2026-08");
  });

  it("aumEnd acumula aportes e rentabilidade REINVESTIDA até o fim do mês", () => {
    const series = monthlySeries(contributions, returns, ref);
    const jun = series.find((p) => p.monthKey === "2026-06")!;
    const jul = series.find((p) => p.monthKey === "2026-07")!;
    const ago = series.find((p) => p.monthKey === "2026-08")!;
    expect(jun.aumEnd).toBe(100000);
    expect(jul.aumEnd).toBe(151000); // 150000 de aporte + 1000 reinvestido
    expect(ago.aumEnd).toBe(176000); // 175000 de aporte + 1000 reinvestido
  });

  it("captation é só do mês; cost soma paga + reinvestida do mês", () => {
    const series = monthlySeries(contributions, returns, ref);
    const jul = series.find((p) => p.monthKey === "2026-07")!;
    expect(jul.captation).toBe(50000);
    expect(jul.cost).toBe(1500);
  });

  it("mês sem dado vira ponto zerado (o gráfico não tem buraco)", () => {
    const series = monthlySeries(contributions, returns, ref);
    const out = series.find((p) => p.monthKey === "2025-12")!;
    expect(out).toEqual({ monthKey: "2025-12", aumEnd: 0, captation: 0, cost: 0 });
  });

  it("atravessa a virada de ano corretamente", () => {
    const series = monthlySeries(
      [{ amount: 10000, contributionDate: "2025-12-20" }],
      [],
      new Date(2026, 1, 10), // fevereiro/2026
    );
    expect(series[0].monthKey).toBe("2025-03");
    expect(series[11].monthKey).toBe("2026-02");
    expect(series.find((p) => p.monthKey === "2026-01")!.aumEnd).toBe(10000);
  });
});

describe("helpers de mês", () => {
  it("monthKeyToCompetence normaliza no dia 1", () => {
    expect(monthKeyToCompetence("2026-08")).toBe("2026-08-01");
  });

  it("monthShortLabel devolve o mês abreviado em pt-BR sem ponto", () => {
    expect(monthShortLabel("2026-08")).toBe("ago");
  });
});
