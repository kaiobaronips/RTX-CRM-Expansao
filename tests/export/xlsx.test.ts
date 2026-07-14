import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { toXlsx } from "@/lib/export/xlsx";
import type { ReportResult } from "@/lib/reports/types";

const result: ReportResult = {
  columns: [
    { key: "name", header: "Nome" },
    { key: "amount", header: "Valor", format: "currency" },
  ],
  rows: [{ name: "Ana", amount: 1000 }],
  meta: { title: "Teste" },
};

describe("toXlsx", () => {
  it("gera um buffer .xlsx legível com cabeçalho e valor numérico", async () => {
    const buf = await toXlsx(result);
    expect(buf.length).toBeGreaterThan(0);
    const wb = new ExcelJS.Workbook();
    // exceljs's bundled types augment the global `Buffer` with `extends ArrayBuffer`,
    // which conflicts with @types/node's generic Buffer<T> under lib "esnext" (TS2345).
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- upstream exceljs type bug
    await wb.xlsx.load(buf as any);
    const ws = wb.worksheets[0];
    expect(ws.getRow(1).getCell(1).value).toBe("Nome");
    expect(ws.getRow(1).getCell(2).value).toBe("Valor");
    expect(ws.getRow(2).getCell(1).value).toBe("Ana");
    expect(ws.getRow(2).getCell(2).value).toBe(1000);
  });
});
