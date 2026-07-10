import { describe, it, expect } from "vitest";
import { advisorCommissionRate, executiveFeeRate, commissionAmount } from "@/lib/formulas/commissions";

describe("advisorCommissionRate", () => {
  it("atingimento 1.0 (borda exata) → alíquota cheia 0.008", () => {
    expect(advisorCommissionRate(1.0)).toBe(0.008);
  });

  it("atingimento acima de 1.0 → alíquota cheia 0.008", () => {
    expect(advisorCommissionRate(1.5)).toBe(0.008);
  });

  it("atingimento 0.999 (abaixo da borda) → alíquota reduzida 0.0065", () => {
    expect(advisorCommissionRate(0.999)).toBe(0.0065);
  });

  it("atingimento null → trata como abaixo → alíquota reduzida 0.0065", () => {
    expect(advisorCommissionRate(null)).toBe(0.0065);
  });
});

describe("executiveFeeRate", () => {
  it("atingimento 1.0 (borda exata) → fee cheio 0.002", () => {
    expect(executiveFeeRate(1.0)).toBe(0.002);
  });

  it("atingimento acima de 1.0 → fee cheio 0.002", () => {
    expect(executiveFeeRate(1.5)).toBe(0.002);
  });

  it("atingimento 0.999 (abaixo da borda) → fee reduzido 0.001", () => {
    expect(executiveFeeRate(0.999)).toBe(0.001);
  });

  it("atingimento null → trata como abaixo → fee reduzido 0.001", () => {
    expect(executiveFeeRate(null)).toBe(0.001);
  });
});

describe("commissionAmount", () => {
  it("caso simples sem arredondamento", () => {
    expect(commissionAmount(1000, 0.008)).toBe(8);
  });

  it("arredonda para centavos quando base*rate tem mais de 2 casas decimais", () => {
    // 333.33 * 0.0065 = 2.166645 → Math.round(216.6645)/100 = 2.17
    expect(commissionAmount(333.33, 0.0065)).toBe(2.17);
  });

  it("base zero → comissão zero", () => {
    expect(commissionAmount(0, 0.008)).toBe(0);
  });
});
