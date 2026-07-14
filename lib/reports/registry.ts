import type { ReportDefinition } from "./types";
import { executivoConsolidadoReport } from "./executivo-consolidado";
import { porPracaReport } from "./por-praca";

// Reports são registrados aqui pelas Tasks 2-5 (import + push na ordem do README §19).
export const REPORTS: ReportDefinition[] = [];
REPORTS.push(executivoConsolidadoReport);
REPORTS.push(porPracaReport);

export function getReport(key: string): ReportDefinition | undefined {
  return REPORTS.find((r) => r.key === key);
}
