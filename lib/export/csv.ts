import type { ReportResult, ReportRow } from "@/lib/reports/types";

function escapeCell(value: string | number | null): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(result: ReportResult): string {
  const header = result.columns.map((c) => escapeCell(c.header)).join(",");
  const body = result.rows.map((row: ReportRow) =>
    result.columns.map((c) => escapeCell(row[c.key] ?? null)).join(","),
  );
  return [header, ...body].join("\r\n");
}
