/** Chave de mês `YYYY-MM`. */
export const MONTH_KEY_RE = /^\d{4}-\d{2}$/;
/** Competência normalizada no dia 1: `YYYY-MM-01`. */
export const COMPETENCE_RE = /^\d{4}-\d{2}-01$/;

const monthYearFmt = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
const monthShortFmt = new Intl.DateTimeFormat("pt-BR", { month: "short" });

/** Mês corrente `YYYY-MM`, derivado via constructor numérico do Date (nunca de string). */
export function currentMonthKey(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return `${yyyy}-${mm}`;
}

/** Últimos 12 meses (incluindo o corrente), mais recente primeiro. */
export function lastTwelveMonths(): { value: string; label: string }[] {
  const now = new Date();
  const baseYear = now.getFullYear();
  const baseMonthIndex = now.getMonth(); // 0-based

  const months: { value: string; label: string }[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(baseYear, baseMonthIndex - i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    months.push({ value: `${yyyy}-${mm}`, label: monthYearFmt.format(d) });
  }
  return months;
}

/** `'2026-08'` → `'2026-08-01'`. Puro sobre string, sem Date. */
export function monthKeyToCompetence(monthKey: string): string {
  return `${monthKey}-01`;
}

/** `'2026-08'` → `'ago'` (abreviação pt-BR, sem ponto final). */
export function monthShortLabel(monthKey: string): string {
  const y = Number(monthKey.slice(0, 4));
  const m = Number(monthKey.slice(5, 7));
  return monthShortFmt.format(new Date(y, m - 1, 1)).replace(".", "");
}
