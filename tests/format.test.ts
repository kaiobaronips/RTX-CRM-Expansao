import { describe, it, expect } from "vitest";
import { formatDateBR } from "@/lib/format";

describe("formatDateBR", () => {
  it("não sofre shift de timezone (2026-08-01 → 01/08/2026)", () => {
    expect(formatDateBR("2026-08-01")).toBe("01/08/2026");
  });
  it("lida com null/invalid", () => {
    expect(formatDateBR(null)).toBe("—");
    expect(formatDateBR("")).toBe("—");
  });
});
