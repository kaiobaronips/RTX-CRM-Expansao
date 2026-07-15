import { describe, it, expect } from "vitest";
import { isoWeekRange, weeklyTarget, belowWeeklyStreak } from "@/lib/formulas/weekly";

describe("isoWeekRange", () => {
  it("segunda a domingo da semana ISO de uma quarta", () => {
    // 2026-07-15 é uma quarta; a semana ISO vai de 2026-07-13 (seg) a 2026-07-19 (dom)
    expect(isoWeekRange(new Date(2026, 6, 15))).toEqual({ weekStart: "2026-07-13", weekEnd: "2026-07-19" });
  });
  it("domingo pertence à semana que começa na segunda anterior", () => {
    expect(isoWeekRange(new Date(2026, 6, 19))).toEqual({ weekStart: "2026-07-13", weekEnd: "2026-07-19" });
  });
  it("segunda é o próprio início", () => {
    expect(isoWeekRange(new Date(2026, 6, 13))).toEqual({ weekStart: "2026-07-13", weekEnd: "2026-07-19" });
  });
  it("cruza virada de ano", () => {
    // 2026-12-31 é quinta; semana 2026-12-28 (seg) a 2027-01-03 (dom)
    expect(isoWeekRange(new Date(2026, 11, 31))).toEqual({ weekStart: "2026-12-28", weekEnd: "2027-01-03" });
  });
});

describe("weeklyTarget", () => {
  it("semana inteira dentro de um mês de 31 dias, meta 31000 → 7000", () => {
    const t = weeklyTarget([{ periodStart: "2026-07-01", targetAmount: 31000 }], "2026-07-13", "2026-07-19");
    expect(t).toBeCloseTo(7000, 6); // 7 dias * (31000/31)
  });
  it("semana que cruza a virada de mês soma pró-rata de cada mês", () => {
    // 2026-06-29(seg)..2026-07-05(dom): 2 dias em junho (30d, meta 30000→1000/dia) + 5 em julho (31d, 31000→1000/dia)
    const t = weeklyTarget(
      [{ periodStart: "2026-06-01", targetAmount: 30000 }, { periodStart: "2026-07-01", targetAmount: 31000 }],
      "2026-06-29", "2026-07-05",
    );
    expect(t).toBeCloseTo(7000, 6); // 2*1000 + 5*1000
  });
  it("dias sem meta contribuem 0", () => {
    expect(weeklyTarget([], "2026-07-13", "2026-07-19")).toBe(0);
  });
});

describe("belowWeeklyStreak", () => {
  const w = (weekStart: string, below: boolean) => ({ weekStart, belowWeeklyMeta: below });
  it("zero quando a semana mais recente não está abaixo", () => {
    expect(belowWeeklyStreak([w("2026-07-13", false), w("2026-07-06", true)])).toBe(0);
  });
  it("conta 2 consecutivas mais recentes", () => {
    expect(belowWeeklyStreak([w("2026-07-13", true), w("2026-07-06", true), w("2026-06-29", false)])).toBe(2);
  });
  it("quebra em semana não contígua (gap > 7 dias)", () => {
    expect(belowWeeklyStreak([w("2026-07-13", true), w("2026-06-29", true)])).toBe(1);
  });
  it("array vazio → 0", () => {
    expect(belowWeeklyStreak([])).toBe(0);
  });
});
