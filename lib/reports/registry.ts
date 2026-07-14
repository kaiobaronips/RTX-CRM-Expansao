import type { ReportDefinition } from "./types";

// Reports são registrados aqui pelas Tasks 2-5 (import + push na ordem do README §19).
export const REPORTS: ReportDefinition[] = [];

export function getReport(key: string): ReportDefinition | undefined {
  return REPORTS.find((r) => r.key === key);
}
