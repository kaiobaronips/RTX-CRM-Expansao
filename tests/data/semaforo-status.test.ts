import { describe, it, expect } from "vitest";
import { computeSemaforo } from "@/lib/data/semaforo-status";
import type { ContribAttr } from "@/lib/formulas/metas";
import type { OppLike } from "@/lib/formulas/forecast";

const BRANCH = "b1";

function contrib(amount: number, contributionDate: string): ContribAttr {
  return { amount, contributionDate, branchId: BRANCH, executiveId: null, advisorId: null };
}

function opp(potentialValue: number, status: "open" | "won" | "lost" = "open"): OppLike {
  return {
    potentialValue,
    stage: "proposal_sent",
    status,
    branchId: BRANCH,
    executiveId: null,
    advisorId: null,
  };
}

// ref fixo: 15 de janeiro/2026 (31 dias no mês) — pró-rata previsível: 15/31.
const REF = new Date(2026, 0, 15);
const MONTHLY_TARGETS = [{ periodStart: "2026-01-01", targetAmount: 3100 }];
// expected = 3100 * 15/31 = 1500

describe("computeSemaforo", () => {
  it("cenário verde: atingimento >= 0.95 e cobertura >= 3x", () => {
    const result = computeSemaforo({
      monthlyTargets: MONTHLY_TARGETS,
      contribs: [contrib(1450, "2026-01-10")], // realized 1450, expected 1500 → pct ~0.9667
      opps: [opp(200)], // metaRestante = 1500-1450 = 50; coverage = 200/50 = 4x
      ref: REF,
    });

    expect(result.attainmentPct).toBeCloseTo(1450 / 1500, 5);
    expect(result.metaRestanteValue).toBe(50);
    expect(result.coverage).toBeCloseTo(4, 5);
    expect(result.status).toBe("green");
  });

  it("cenário vermelho: atingimento baixo (< 0.80) mesmo sem pipeline", () => {
    const result = computeSemaforo({
      monthlyTargets: MONTHLY_TARGETS,
      contribs: [contrib(600, "2026-01-05")], // realized 600, expected 1500 → pct 0.4
      opps: [], // pipelineAberto = 0, metaRestante = 900 → coverage = 0
      ref: REF,
    });

    expect(result.attainmentPct).toBeCloseTo(0.4, 5);
    expect(result.metaRestanteValue).toBe(900);
    expect(result.coverage).toBe(0);
    expect(result.status).toBe("red");
  });

  it("cenário 'meta batida': metaRestante <= 0 → cobertura vira green e status é ditado pelo atingimento", () => {
    const result = computeSemaforo({
      monthlyTargets: MONTHLY_TARGETS,
      contribs: [contrib(5000, "2026-01-20")], // realized 5000 >> expected 1500
      opps: [], // sem pipeline algum — não deveria puxar o status pra baixo
      ref: REF,
    });

    expect(result.metaRestanteValue).toBe(0);
    expect(result.coverage).toBeNull(); // coverage() retorna null quando metaRestante <= 0
    expect(result.attainmentPct).toBeGreaterThanOrEqual(0.95);
    expect(result.status).toBe("green");
  });

  it("sem metas definidas: sem denominador, status green e metaRestante 0", () => {
    const result = computeSemaforo({
      monthlyTargets: [],
      contribs: [],
      opps: [opp(100)],
      ref: REF,
    });

    expect(result.attainmentPct).toBeNull();
    expect(result.metaRestanteValue).toBe(0);
    expect(result.status).toBe("green");
  });
});

describe("computeSemaforo — fator de 2 ciclos (weeklyBelowStreak)", () => {
  // atingimento verde (realizado >= esperado) e cobertura verde; streak deve rebaixar p/ amarelo
  const greenInput = {
    monthlyTargets: [{ periodStart: "2026-07-01", targetAmount: 1000 }],
    contribs: [contrib(5000, "2026-07-05")],
    opps: [opp(100000)],
    ref: new Date(2026, 6, 31),
  };

  it("sem streak: status inalterado (verde)", () => {
    expect(computeSemaforo({ ...greenInput }).status).toBe("green");
  });

  it("streak 1: sem efeito (verde)", () => {
    expect(computeSemaforo({ ...greenInput, weeklyBelowStreak: 1 }).status).toBe("green");
  });

  it("streak >= 2: piso amarelo mesmo com atingimento/cobertura verdes", () => {
    expect(computeSemaforo({ ...greenInput, weeklyBelowStreak: 2 }).status).toBe("yellow");
  });

  it("streak >= 2 não rebaixa um vermelho (pior-dos-três permanece vermelho)", () => {
    const redInput = { ...greenInput, contribs: [], weeklyBelowStreak: 3 };
    expect(computeSemaforo(redInput).status).toBe("red");
  });
});
