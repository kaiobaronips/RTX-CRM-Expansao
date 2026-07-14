import { createServerSupabase } from "@/lib/supabase/server";
import { REPORTS, getReport } from "@/lib/reports/registry";
import { parseReportFilters } from "@/lib/reports/filters";
import type { ReportFilters } from "@/lib/reports/types";
import { renderCell, formatTotal } from "@/lib/reports/render";
import { formatDateBR } from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";
import { PrintTrigger } from "./print-trigger";

const MESES_ABREV = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Data corrente `YYYY-MM-DD`, derivada via constructor numérico do Date (nunca de string). */
function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Formata `YYYY-MM-01` (ou `YYYY-MM`) como `mmm/AAAA`, sem usar `new Date(string)`. */
function monthLabel(value: string): string | null {
  const [yyyy, mm] = value.split("-");
  const y = Number(yyyy);
  const m = Number(mm);
  if (!y || !m || m < 1 || m > 12) return null;
  return `${MESES_ABREV[m - 1]}/${y}`;
}

function buildSubtitle(
  filters: ReportFilters,
  branches: { id: string; name: string }[],
  executives: { id: string; name: string }[],
  advisors: { id: string; name: string }[],
  statusOptions: { value: string; label: string }[] | undefined,
): string {
  const parts: string[] = [];

  if (filters.periodStart || filters.periodEnd) {
    const start = filters.periodStart ? monthLabel(filters.periodStart) : null;
    const end = filters.periodEnd ? monthLabel(filters.periodEnd) : null;
    if (start && end) parts.push(`Período: ${start} – ${end}`);
    else if (start) parts.push(`Período: a partir de ${start}`);
    else if (end) parts.push(`Período: até ${end}`);
  }

  if (filters.branchId) {
    const name = branches.find((b) => b.id === filters.branchId)?.name;
    parts.push(`Praça: ${name ?? "—"}`);
  }

  if (filters.executiveId) {
    const name = executives.find((e) => e.id === filters.executiveId)?.name;
    parts.push(`Executivo: ${name ?? "—"}`);
  }

  if (filters.advisorId) {
    const name = advisors.find((a) => a.id === filters.advisorId)?.name;
    parts.push(`Assessor: ${name ?? "—"}`);
  }

  if (filters.status) {
    const label = statusOptions?.find((s) => s.value === filters.status)?.label;
    parts.push(`Status: ${label ?? filters.status}`);
  }

  return parts.join(" · ");
}

type Props = {
  searchParams: Promise<{
    report?: string;
    mesInicial?: string;
    mesFinal?: string;
    branch?: string;
    exec?: string;
    advisor?: string;
    status?: string;
  }>;
};

export default async function ReportsPrintPage({ searchParams }: Props) {
  const sp = await searchParams;
  const def = getReport(sp.report ?? "") ?? REPORTS[0];

  const urlParams = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    if (value) urlParams.set(key, value);
  }
  const filters = parseReportFilters(urlParams, def);

  const supabase = await createServerSupabase();

  const [branchesRes, executivesRes, advisorsRes, result] = await Promise.all([
    supabase.from("branches").select("id,name"),
    supabase.from("executives").select("id,name"),
    supabase.from("advisors").select("id,name"),
    def.run(supabase, filters),
  ]);

  const branches = branchesRes.data ?? [];
  const executives = executivesRes.data ?? [];
  const advisors = advisorsRes.data ?? [];

  const rows = result.rows;
  const hasError = result.meta?.error === true || branchesRes.error || executivesRes.error || advisorsRes.error;
  const isEmpty = hasError || rows.length === 0;

  const subtitle = buildSubtitle(filters, branches, executives, advisors, def.statusOptions);
  const generatedAt = `Gerado em ${formatDateBR(todayIso())}`;

  const totals = result.meta?.totals;

  return (
    <div className="p-6 print:p-0 print-report">
      <header className="mb-6 border-b border-[var(--border-strong)] pb-4">
        <div className="text-[12px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)]">
          Grupo RTX
        </div>
        <h1 className="text-[20px] font-semibold text-[var(--text)] mt-1">{def.label}</h1>
        <div className="text-[12px] text-[var(--text-muted)] mt-1">
          {[subtitle, generatedAt].filter(Boolean).join(" · ")}
        </div>
      </header>

      {isEmpty ? (
        <EmptyState
          title={hasError ? "Erro ao carregar dados" : "Nenhum registro"}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-strong)]">
                {result.columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={`py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] ${
                      col.align === "right" ? "text-right" : "text-left"
                    }`}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} className="border-b border-[var(--border)]">
                  {result.columns.map((col) => (
                    <td
                      key={col.key}
                      className={`py-2 px-3 text-[13px] text-[var(--text)] ${
                        col.align === "right" ? "text-right" : "text-left"
                      }`}
                    >
                      {renderCell(col, row[col.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {totals ? (
              <tfoot>
                <tr className="border-t border-[var(--border-strong)]">
                  {result.columns.map((col, i) => (
                    <td
                      key={col.key}
                      className={`py-2 px-3 text-[13px] font-semibold text-[var(--text)] ${
                        col.align === "right" ? "text-right" : "text-left"
                      }`}
                    >
                      {col.key in totals
                        ? formatTotal(col, totals[col.key])
                        : i === 0
                          ? "Total"
                          : ""}
                    </td>
                  ))}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      )}

      {isEmpty ? null : <PrintTrigger />}
    </div>
  );
}
