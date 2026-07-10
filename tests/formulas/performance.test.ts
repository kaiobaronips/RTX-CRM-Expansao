import { describe, it, expect } from "vitest";
import {
  CONCENTRATION_THRESHOLD,
  concentration,
  executiveAlerts,
  advisorAlerts,
} from "@/lib/formulas/performance";

describe("CONCENTRATION_THRESHOLD", () => {
  it("é 0.6", () => {
    expect(CONCENTRATION_THRESHOLD).toBe(0.6);
  });
});

describe("concentration", () => {
  it("total zero → 0 (evita divisão por zero)", () => {
    expect(concentration(0, 0)).toBe(0);
  });

  it("60/100 → 0.6", () => {
    expect(concentration(60, 100)).toBe(0.6);
  });

  it("80/100 → 0.8", () => {
    expect(concentration(80, 100)).toBe(0.8);
  });
});

describe("executiveAlerts", () => {
  it("concentração exatamente 0.6 (borda) NÃO dispara", () => {
    expect(executiveAlerts({ concentration: 0.6 })).toEqual([]);
  });

  it("concentração 0.601 (acima da borda) dispara alerta de recrutamento", () => {
    expect(executiveAlerts({ concentration: 0.601 })).toEqual([
      "Concentração acima de 60% — recrutar assessor",
    ]);
  });

  it("concentração baixa → sem alertas", () => {
    expect(executiveAlerts({ concentration: 0.1 })).toEqual([]);
  });
});

describe("advisorAlerts", () => {
  it("atingimento abaixo da meta (ligado), com integralização → só alerta de meta", () => {
    expect(
      advisorAlerts({ attainmentPct: 0.5, integralizationsThisMonth: 3 }),
    ).toEqual(["Abaixo da meta do mês"]);
  });

  it("sem integralização no mês (ligado), meta batida → só alerta de integralização", () => {
    expect(
      advisorAlerts({ attainmentPct: 1.0, integralizationsThisMonth: 0 }),
    ).toEqual(["Sem integralização no mês"]);
  });

  it("ambos ligados: abaixo da meta e sem integralização → meta primeiro, depois integralização", () => {
    expect(
      advisorAlerts({ attainmentPct: 0.5, integralizationsThisMonth: 0 }),
    ).toEqual(["Abaixo da meta do mês", "Sem integralização no mês"]);
  });

  it("caso limpo: atingimento 1.0 e integralizações 3 → sem alertas", () => {
    expect(
      advisorAlerts({ attainmentPct: 1.0, integralizationsThisMonth: 3 }),
    ).toEqual([]);
  });

  it("atingimento null → não dispara alerta de meta (trata como neutro, não abaixo)", () => {
    expect(
      advisorAlerts({ attainmentPct: null, integralizationsThisMonth: 5 }),
    ).toEqual([]);
  });
});
