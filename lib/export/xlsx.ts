import ExcelJS from "exceljs";
import type { ReportResult } from "@/lib/reports/types";

export async function toXlsx(result: ReportResult): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(result.meta?.title?.slice(0, 31) || "Relatório");
  ws.addRow(result.columns.map((c) => c.header));
  ws.getRow(1).font = { bold: true };
  for (const row of result.rows) {
    ws.addRow(result.columns.map((c) => row[c.key] ?? null));
  }
  result.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    const maxLen = Math.max(
      c.header.length,
      ...result.rows.map((r) => String(r[c.key] ?? "").length),
    );
    col.width = Math.min(Math.max(maxLen + 2, 10), 40);
  });
  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
