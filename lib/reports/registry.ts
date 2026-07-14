import type { ReportDefinition } from "./types";
import { executivoConsolidadoReport } from "./executivo-consolidado";
import { porPracaReport } from "./por-praca";
import { pipelineReport } from "./pipeline";
import { captacaoReport } from "./captacao";
import { cotistasReport } from "./cotistas";
import { comissoesReport } from "./comissoes";

// Reports são registrados aqui pelas Tasks 2-5 (import + push na ordem do README §19).
export const REPORTS: ReportDefinition[] = [];
REPORTS.push(executivoConsolidadoReport);
REPORTS.push(porPracaReport);
REPORTS.push(pipelineReport);
REPORTS.push(captacaoReport);
REPORTS.push(cotistasReport);
REPORTS.push(comissoesReport);

export function getReport(key: string): ReportDefinition | undefined {
  return REPORTS.find((r) => r.key === key);
}
