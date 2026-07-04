import { describe, it, expect } from "vitest";
import { monthLabels, goalsProgress } from "@/lib/formulas/branch-goals";

describe("monthLabels", () => {
  it("gera 24 rótulos pt-BR a partir da data de início, virando o ano corretamente", () => {
    const labels = monthLabels("2026-07-15");
    expect(labels).toHaveLength(24);
    expect(labels[0]).toBe("jul/2026");
    expect(labels[5]).toBe("dez/2026");
    expect(labels[6]).toBe("jan/2027");
    expect(labels[23]).toBe("jun/2028");
  });

  it("primeiro rótulo reflete o mês do startDate mesmo iniciando em janeiro", () => {
    const labels = monthLabels("2027-01-01");
    expect(labels[0]).toBe("jan/2027");
    expect(labels[11]).toBe("dez/2027");
    expect(labels[12]).toBe("jan/2028");
  });
});

describe("goalsProgress", () => {
  it("soma target/realized e calcula o percentual", () => {
    const goals = [
      { targetAmount: 100, realizedAmount: 50 },
      { targetAmount: 200, realizedAmount: 150 },
    ];
    const result = goalsProgress(goals);
    expect(result.totalTarget).toBe(300);
    expect(result.totalRealized).toBe(200);
    expect(result.pct).toBeCloseTo((200 / 300) * 100, 5);
  });

  it("retorna pct null quando o alvo total é 0", () => {
    const result = goalsProgress([{ targetAmount: 0, realizedAmount: 0 }]);
    expect(result.totalTarget).toBe(0);
    expect(result.totalRealized).toBe(0);
    expect(result.pct).toBeNull();
  });

  it("lida com lista vazia", () => {
    const result = goalsProgress([]);
    expect(result).toEqual({ totalTarget: 0, totalRealized: 0, pct: null });
  });
});
