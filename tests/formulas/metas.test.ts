import { describe, it, expect } from "vitest";
import {
  realizedAccumulated,
  expectedAccumulated,
  attainmentPct,
  gap,
  metaRestante,
} from "@/lib/formulas/metas";
import type { ContribAttr } from "@/lib/formulas/metas";

describe("realizedAccumulated", () => {
  it("retorna 0 para array vazio", () => {
    expect(realizedAccumulated([], "2026-01", "2026-01")).toBe(0);
  });

  it("retorna 0 quando nenhum aporte cai no período", () => {
    const contribs: ContribAttr[] = [
      { amount: 100, contributionDate: "2025-12-31", branchId: "b1", executiveId: null, advisorId: null },
      { amount: 200, contributionDate: "2026-03-01", branchId: "b1", executiveId: null, advisorId: null },
    ];
    expect(realizedAccumulated(contribs, "2026-01", "2026-01")).toBe(0);
  });

  it("soma aportes cujo mês (YYYY-MM) está dentro do intervalo [start,end] inclusive", () => {
    const contribs: ContribAttr[] = [
      { amount: 100, contributionDate: "2026-01-31", branchId: "b1", executiveId: null, advisorId: null }, // dentro
      { amount: 200, contributionDate: "2026-02-01", branchId: "b1", executiveId: null, advisorId: null }, // dentro
      { amount: 300, contributionDate: "2026-02-28", branchId: "b1", executiveId: null, advisorId: null }, // dentro
      { amount: 400, contributionDate: "2026-03-01", branchId: "b1", executiveId: null, advisorId: null }, // fora
    ];
    expect(realizedAccumulated(contribs, "2026-01", "2026-02")).toBe(600);
  });

  it("aporte no último dia do mês conta nesse mês, não no seguinte (virada de mês)", () => {
    const contribs: ContribAttr[] = [
      { amount: 999, contributionDate: "2026-01-31", branchId: "b1", executiveId: null, advisorId: null },
    ];
    // período é só janeiro: deve entrar
    expect(realizedAccumulated(contribs, "2026-01", "2026-01")).toBe(999);
    // período é só fevereiro: não deve entrar
    expect(realizedAccumulated(contribs, "2026-02", "2026-02")).toBe(0);
  });
});

describe("expectedAccumulated", () => {
  it("soma metas de meses passados por completo e ignora meses futuros", () => {
    const monthlyTargets = [
      { periodStart: "2026-01-01", targetAmount: 1000 },
      { periodStart: "2026-02-01", targetAmount: 2000 },
      { periodStart: "2026-03-01", targetAmount: 3000 }, // futuro, ignorado
    ];
    const ref = new Date(2026, 1, 15); // 15/fev/2026 (fev/2026 tem 28 dias)
    // 1000 (jan completo) + 2000 * 15/28 (pró-rata fev)
    const expected = 1000 + 2000 * (15 / 28);
    expect(expectedAccumulated(monthlyTargets, ref)).toBeCloseTo(expected, 6);
  });

  it("pró-rata linear no meio do mês corrente (sem meses passados)", () => {
    const monthlyTargets = [{ periodStart: "2026-02-01", targetAmount: 2800 }];
    const ref = new Date(2026, 1, 14); // dia 14 de fev/2026 (28 dias no mês)
    expect(expectedAccumulated(monthlyTargets, ref)).toBeCloseTo(2800 * (14 / 28), 6);
  });

  it("retorna 0 quando não há metas (monthlyTargets vazio)", () => {
    expect(expectedAccumulated([], new Date(2026, 1, 15))).toBe(0);
  });

  it("ignora meses futuros mesmo quando há apenas metas futuras", () => {
    const monthlyTargets = [{ periodStart: "2026-05-01", targetAmount: 5000 }];
    const ref = new Date(2026, 1, 15); // fev, meta é de maio
    expect(expectedAccumulated(monthlyTargets, ref)).toBe(0);
  });
});

describe("attainmentPct", () => {
  it("retorna null quando expected === 0", () => {
    expect(attainmentPct(500, 0)).toBeNull();
  });

  it("calcula realized / expected", () => {
    expect(attainmentPct(950, 1000)).toBeCloseTo(0.95, 6);
    expect(attainmentPct(0, 1000)).toBe(0);
  });
});

describe("gap", () => {
  it("pode ser negativo quando realizado supera a meta", () => {
    expect(gap(1000, 1200)).toBe(-200);
  });

  it("é positivo quando falta bater a meta", () => {
    expect(gap(1000, 400)).toBe(600);
  });
});

describe("metaRestante", () => {
  it("nunca é negativo (piso 0) mesmo com realizado acima da meta", () => {
    expect(metaRestante(1000, 1200)).toBe(0);
  });

  it("calcula target - realizado quando positivo", () => {
    expect(metaRestante(1000, 400)).toBe(600);
  });

  it("é 0 quando realizado bate a meta exatamente", () => {
    expect(metaRestante(1000, 1000)).toBe(0);
  });
});
