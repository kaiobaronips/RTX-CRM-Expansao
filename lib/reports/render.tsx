import type { ReactNode } from "react";
import type { Semaforo } from "@/lib/formulas/semaforo";
import { formatDateBR } from "@/lib/format";
import { SemaforoChip } from "@/components/ui/semaforo-chip";
import type { ReportColumn } from "./types";

/**
 * Formatadores e renderização de célula compartilhados entre a tela `/reports`
 * e a view de impressão `/reports/print`, garantindo que ambas apresentem os
 * mesmos dados exatamente da mesma forma (DRY).
 */
export const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const LABEL_TO_STATUS: Record<string, Semaforo> = {
  "No ritmo": "green",
  "Atenção": "yellow",
  "Crítico": "red",
};

export function labelToStatus(label: string): Semaforo {
  return LABEL_TO_STATUS[label] ?? "yellow";
}

export function renderCell(column: ReportColumn, value: string | number | null): ReactNode {
  if (column.key === "semaforo") {
    return <SemaforoChip status={labelToStatus(String(value ?? ""))} />;
  }
  switch (column.format) {
    case "currency":
      return value === null || value === undefined ? "—" : currency.format(Number(value));
    case "percent":
      return value === null || value === undefined ? "—" : percent.format(Number(value));
    case "date":
      return formatDateBR(value === null || value === undefined ? null : String(value));
    case "number":
      return value === null || value === undefined ? "—" : String(value);
    default:
      return String(value ?? "");
  }
}

export function formatTotal(column: ReportColumn | undefined, value: number): string {
  if (column?.format === "percent") return percent.format(value);
  if (column?.format === "number") return String(value);
  return currency.format(value);
}
