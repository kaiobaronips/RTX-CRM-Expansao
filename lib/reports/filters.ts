import type { ReportDefinition, ReportFilters } from "./types";

const MES_RE = /^\d{4}-\d{2}$/;
const UUID_RE = /^[0-9a-f-]{36}$/i;

/** Mês corrente no formato `YYYY-MM`, derivado via constructor numérico do Date (nunca de string). */
function currentMonthKey(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return `${yyyy}-${mm}`;
}

/**
 * Normaliza os filtros de um relatório a partir de `URLSearchParams`, restringindo o
 * resultado às chaves declaradas em `definition.supportedFilters`. Usado tanto pela
 * tela `/reports` quanto pelo route handler `/reports/export` para garantir que ambos
 * apliquem exatamente a mesma validação (DRY).
 */
export function parseReportFilters(
  searchParams: URLSearchParams,
  definition: ReportDefinition,
): ReportFilters {
  const supports = new Set(definition.supportedFilters);
  const currentMonth = currentMonthKey();

  const mesInicialRaw = searchParams.get("mesInicial");
  const mesFinalRaw = searchParams.get("mesFinal");
  const mesInicial = mesInicialRaw && MES_RE.test(mesInicialRaw) ? mesInicialRaw : currentMonth;
  const mesFinal = mesFinalRaw && MES_RE.test(mesFinalRaw) ? mesFinalRaw : currentMonth;

  const branch = searchParams.get("branch");
  const exec = searchParams.get("exec");
  const advisor = searchParams.get("advisor");
  const status = searchParams.get("status");

  const filters: ReportFilters = {};
  if (supports.has("periodStart")) filters.periodStart = `${mesInicial}-01`;
  if (supports.has("periodEnd")) filters.periodEnd = `${mesFinal}-01`;
  if (supports.has("branchId") && branch && UUID_RE.test(branch)) filters.branchId = branch;
  if (supports.has("executiveId") && exec && UUID_RE.test(exec)) filters.executiveId = exec;
  if (supports.has("advisorId") && advisor && UUID_RE.test(advisor)) filters.advisorId = advisor;
  if (supports.has("status") && status) filters.status = status;

  return filters;
}
