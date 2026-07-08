import { describe, it, expect } from "vitest";
import { attainmentStatus, coverageStatus, worstOf, semaforo } from "@/lib/formulas/semaforo";

describe("attainmentStatus", () => {
  it("null (expected===0) → green", () => {
    expect(attainmentStatus(null)).toBe("green");
  });

  it(">= 0.95 → green (borda exata inclusa)", () => {
    expect(attainmentStatus(0.95)).toBe("green");
    expect(attainmentStatus(1.2)).toBe("green");
  });

  it(">= 0.80 e < 0.95 → yellow", () => {
    expect(attainmentStatus(0.94)).toBe("yellow");
    expect(attainmentStatus(0.8)).toBe("yellow");
  });

  it("< 0.80 → red", () => {
    expect(attainmentStatus(0.79)).toBe("red");
    expect(attainmentStatus(0)).toBe("red");
  });
});

describe("coverageStatus", () => {
  it("metaRestante <= 0 → green independente da cobertura", () => {
    expect(coverageStatus(null, 0)).toBe("green");
    expect(coverageStatus(null, -500)).toBe("green");
    expect(coverageStatus(0.1, 0)).toBe("green");
  });

  it("coverage === null com meta em aberto (metaRestante > 0) → red", () => {
    expect(coverageStatus(null, 1000)).toBe("red");
  });

  it(">= 3 → green (borda exata inclusa)", () => {
    expect(coverageStatus(3, 1000)).toBe("green");
    expect(coverageStatus(5, 1000)).toBe("green");
  });

  it(">= 2 e < 3 → yellow", () => {
    expect(coverageStatus(2.99, 1000)).toBe("yellow");
    expect(coverageStatus(2, 1000)).toBe("yellow");
  });

  it("< 2 → red", () => {
    expect(coverageStatus(1.99, 1000)).toBe("red");
    expect(coverageStatus(0, 1000)).toBe("red");
  });
});

describe("worstOf", () => {
  it("red é sempre o pior", () => {
    expect(worstOf("green", "red")).toBe("red");
    expect(worstOf("red", "green")).toBe("red");
    expect(worstOf("yellow", "red")).toBe("red");
    expect(worstOf("red", "red")).toBe("red");
  });

  it("yellow é pior que green", () => {
    expect(worstOf("green", "yellow")).toBe("yellow");
    expect(worstOf("yellow", "green")).toBe("yellow");
  });

  it("green + green → green", () => {
    expect(worstOf("green", "green")).toBe("green");
  });
});

describe("semaforo", () => {
  it("pior-dos-dois: atingimento verde + cobertura vermelha → vermelho", () => {
    // pct alto (>=0.95) mas coverage null com meta em aberto
    expect(semaforo(0.98, null, 1000)).toBe("red");
  });

  it("pior-dos-dois: atingimento vermelho + cobertura verde → vermelho", () => {
    expect(semaforo(0.5, 5, 1000)).toBe("red");
  });

  it("ambos verdes → verde", () => {
    expect(semaforo(0.97, 4, 1000)).toBe("green");
  });

  it("meta batida (metaRestante <= 0) → verde independente da cobertura, mesmo com atingimento baixo", () => {
    expect(semaforo(0.5, null, 0)).toBe("red"); // atingimento ainda pesa: 0.5 é red, coverageStatus é green → worst = red
    expect(semaforo(1.0, null, 0)).toBe("green"); // atingimento green + coverage green (meta batida) → green
  });

  it("atingimento null (expected===0) → green nesse componente, resultado depende só da cobertura", () => {
    expect(semaforo(null, null, 1000)).toBe("red"); // attainment green, coverage red → red
    expect(semaforo(null, 4, 1000)).toBe("green"); // attainment green, coverage green → green
  });
});
