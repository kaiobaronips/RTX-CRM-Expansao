import { describe, it, expect } from "vitest";
import { parseNumberBR } from "@/lib/format-number";

describe("parseNumberBR", () => {
  it('"1234" → 1234', () => {
    expect(parseNumberBR("1234")).toBe(1234);
  });

  it('"1234,56" → 1234.56', () => {
    expect(parseNumberBR("1234,56")).toBe(1234.56);
  });

  it('"1.234,56" → 1234.56', () => {
    expect(parseNumberBR("1.234,56")).toBe(1234.56);
  });

  it('"1.234.567,89" → 1234567.89', () => {
    expect(parseNumberBR("1.234.567,89")).toBe(1234567.89);
  });

  it('"1,05" → 1.05', () => {
    expect(parseNumberBR("1,05")).toBe(1.05);
  });

  it('"" → NaN', () => {
    expect(Number.isNaN(parseNumberBR(""))).toBe(true);
  });

  it('"abc" → NaN', () => {
    expect(Number.isNaN(parseNumberBR("abc"))).toBe(true);
  });

  it("ponto decimal digitado no teclado numérico NÃO vira erro de 100x", () => {
    expect(parseNumberBR("5000.50")).toBe(5000.5);
    expect(parseNumberBR("1.05")).toBe(1.05);
  });

  it("pontos que agrupam 3 dígitos são separador de milhar", () => {
    expect(parseNumberBR("1.234")).toBe(1234);
    expect(parseNumberBR("1.234.567")).toBe(1234567);
  });
});
