import { describe, it, expect } from "vitest";
import { aumTotal, monthCaptation, avgTicket, rankBy } from "@/lib/formulas/crm";
import type { InvestorLike, ContributionLike } from "@/lib/formulas/crm";

describe("aumTotal", () => {
  it("retorna 0 para array vazio", () => {
    expect(aumTotal([])).toBe(0);
  });

  it("soma apenas investors com status active; redeemed/inactive ficam de fora", () => {
    const investors: InvestorLike[] = [
      { currentBalance: 1000, status: "active" },
      { currentBalance: 500, status: "redeemed" },
      { currentBalance: 300, status: "inactive" },
      { currentBalance: 2000, status: "active" },
    ];
    expect(aumTotal(investors)).toBe(3000);
  });
});

describe("monthCaptation", () => {
  it("retorna 0 para array vazio", () => {
    expect(monthCaptation([], new Date(2027, 0, 15))).toBe(0);
  });

  it("soma apenas aportes do ano-mês de referência; virada de ano fica de fora", () => {
    const contribs: ContributionLike[] = [
      { amount: 100, contributionDate: "2026-12-31" }, // fora (mês anterior)
      { amount: 200, contributionDate: "2027-01-01" }, // dentro
      { amount: 300, contributionDate: "2027-01-15" }, // dentro
    ];
    expect(monthCaptation(contribs, new Date(2027, 0, 10))).toBe(500);
  });

  it("aporte no último dia do mês anterior não entra na captação do mês seguinte", () => {
    const contribs: ContributionLike[] = [{ amount: 999, contributionDate: "2026-12-31" }];
    expect(monthCaptation(contribs, new Date(2027, 0, 1))).toBe(0);
  });

  it("não sofre shift de timezone: aporte 2026-08-01 conta no mês 8 mesmo com ref à meia-noite local", () => {
    const contribs: ContributionLike[] = [{ amount: 700, contributionDate: "2026-08-01" }];
    const ref = new Date(2026, 7, 1, 0, 0, 0); // meia-noite local, mês 8 (index 7)
    expect(monthCaptation(contribs, ref)).toBe(700);
  });
});

describe("avgTicket", () => {
  it("retorna 0 quando não há investors ativos (array vazio ou só inativos)", () => {
    expect(avgTicket([])).toBe(0);
    expect(avgTicket([{ currentBalance: 500, status: "redeemed" }])).toBe(0);
  });

  it("calcula AUM / nº de investors ativos", () => {
    const investors: InvestorLike[] = [
      { currentBalance: 1000, status: "active" },
      { currentBalance: 3000, status: "active" },
      { currentBalance: 999, status: "inactive" },
    ];
    expect(avgTicket(investors)).toBe(2000);
  });
});

describe("rankBy", () => {
  it("retorna [] para array vazio", () => {
    expect(rankBy([] as { branch: string }[], (i) => i.branch, () => 1)).toEqual([]);
  });

  it("agrupa por chave, soma valores, ordena desc e ignora chaves nulas/undefined/vazias", () => {
    const items: { branch: string | null | undefined; amount: number }[] = [
      { branch: "Curitiba", amount: 100 },
      { branch: "Maringá", amount: 500 },
      { branch: "Curitiba", amount: 50 },
      { branch: null, amount: 999 },
      { branch: "", amount: 999 },
      { branch: undefined, amount: 999 },
    ];
    expect(rankBy(items, (i) => i.branch, (i) => i.amount)).toEqual([
      { key: "Maringá", total: 500 },
      { key: "Curitiba", total: 150 },
    ]);
  });

  it("em caso de empate, ordena alfabeticamente pela chave (determinístico)", () => {
    const items = [
      { name: "Bruno", amount: 100 },
      { name: "Ana", amount: 100 },
      { name: "Carla", amount: 100 },
    ];
    expect(rankBy(items, (i) => i.name, (i) => i.amount)).toEqual([
      { key: "Ana", total: 100 },
      { key: "Bruno", total: 100 },
      { key: "Carla", total: 100 },
    ]);
  });
});
