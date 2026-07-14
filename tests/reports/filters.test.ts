import { describe, expect, it } from "vitest";
import { parseReportFilters } from "@/lib/reports/filters";
import type { ReportDefinition } from "@/lib/reports/types";

function makeDefinition(supportedFilters: ReportDefinition["supportedFilters"]): ReportDefinition {
  return {
    key: "fake-report",
    label: "Relatório Fake",
    supportedFilters,
    run: async () => ({ columns: [], rows: [] }),
  };
}

/** Mesma lógica numérica usada pelo helper: mês corrente via constructor numérico do Date. */
function currentMonthKey(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return `${yyyy}-${mm}`;
}

const VALID_UUID = "11111111-1111-1111-1111-111111111111";

describe("parseReportFilters", () => {
  it("retorna apenas os filtros suportados, com meses e uuid normalizados", () => {
    const def = makeDefinition(["periodStart", "periodEnd", "branchId"]);
    const sp = new URLSearchParams({
      mesInicial: "2026-05",
      mesFinal: "2026-07",
      branch: VALID_UUID,
      status: "paid", // não suportado, deve ser ignorado
    });

    const filters = parseReportFilters(sp, def);

    expect(filters).toEqual({
      periodStart: "2026-05-01",
      periodEnd: "2026-07-01",
      branchId: VALID_UUID,
    });
    expect(filters.status).toBeUndefined();
  });

  it("ignora uuid inválido", () => {
    const def = makeDefinition(["branchId"]);
    const sp = new URLSearchParams({ branch: "xyz" });

    const filters = parseReportFilters(sp, def);

    expect(filters.branchId).toBeUndefined();
  });

  it("usa o mês corrente como default quando período é suportado e o parâmetro está ausente", () => {
    const def = makeDefinition(["periodStart", "periodEnd"]);
    const sp = new URLSearchParams();

    const filters = parseReportFilters(sp, def);
    const expected = `${currentMonthKey()}-01`;

    expect(filters.periodStart).toBe(expected);
    expect(filters.periodEnd).toBe(expected);
  });

  it("cai para o mês corrente quando o mês informado é inválido", () => {
    const def = makeDefinition(["periodStart"]);
    const sp = new URLSearchParams({ mesInicial: "2026-5" });

    const filters = parseReportFilters(sp, def);
    const expected = `${currentMonthKey()}-01`;

    expect(filters.periodStart).toBe(expected);
  });

  it("ignora executiveId, advisorId e status quando não suportados", () => {
    const def = makeDefinition(["periodStart"]);
    const sp = new URLSearchParams({
      exec: VALID_UUID,
      advisor: VALID_UUID,
      status: "ativo",
    });

    const filters = parseReportFilters(sp, def);

    expect(filters.executiveId).toBeUndefined();
    expect(filters.advisorId).toBeUndefined();
    expect(filters.status).toBeUndefined();
  });

  it("aceita executiveId, advisorId e status quando suportados e válidos", () => {
    const def = makeDefinition(["executiveId", "advisorId", "status"]);
    const sp = new URLSearchParams({
      exec: VALID_UUID,
      advisor: VALID_UUID,
      status: "ativo",
    });

    const filters = parseReportFilters(sp, def);

    expect(filters).toEqual({
      executiveId: VALID_UUID,
      advisorId: VALID_UUID,
      status: "ativo",
    });
  });
});
