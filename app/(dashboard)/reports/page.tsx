import type { ReactNode } from "react";
import { createServerSupabase } from "@/lib/supabase/server";
import { REPORTS, getReport } from "@/lib/reports/registry";
import type { ReportColumn, ReportFilters, ReportRow } from "@/lib/reports/types";
import type { Semaforo } from "@/lib/formulas/semaforo";
import { formatDateBR } from "@/lib/format";
import { Panel } from "@/components/ui/panel";
import { StatRow } from "@/components/ui/stat-row";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { SemaforoChip } from "@/components/ui/semaforo-chip";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const SELECT_CLASS =
  "h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

const ACTION_LINK_CLASS =
  "inline-flex items-center gap-2 font-medium h-7 px-2 text-[12px] bg-[var(--bg-surface)] text-[var(--text)] border border-[var(--border-strong)] hover:bg-[var(--bg-control)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

const MES_RE = /^\d{4}-\d{2}$/;
const UUID_RE = /^[0-9a-f-]{36}$/i;

const LABEL_TO_STATUS: Record<string, Semaforo> = {
  "No ritmo": "green",
  "Atenção": "yellow",
  "Crítico": "red",
};

function labelToStatus(label: string): Semaforo {
  return LABEL_TO_STATUS[label] ?? "yellow";
}

/** Mês corrente no formato `YYYY-MM`, derivado via constructor numérico do Date (nunca de string). */
function currentMonthKey(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return `${yyyy}-${mm}`;
}

/** Últimos 12 meses (incluindo o corrente), mais recente primeiro. Datas construídas
 * via constructor numérico do Date (year, monthIndex) — nunca `new Date(string)`. */
function lastTwelveMonths(): { value: string; label: string }[] {
  const now = new Date();
  const baseYear = now.getFullYear();
  const baseMonthIndex = now.getMonth(); // 0-based
  const formatter = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });

  const months: { value: string; label: string }[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(baseYear, baseMonthIndex - i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    months.push({ value: `${yyyy}-${mm}`, label: formatter.format(d) });
  }
  return months;
}

function renderCell(column: ReportColumn, value: string | number | null): ReactNode {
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

function formatTotal(column: ReportColumn | undefined, value: number): string {
  if (column?.format === "percent") return percent.format(value);
  if (column?.format === "number") return String(value);
  return currency.format(value);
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

export default async function ReportsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const definition = getReport(sp.report ?? "") ?? REPORTS[0];
  const supports = new Set(definition.supportedFilters);

  const currentMonth = currentMonthKey();
  const mesInicial = sp.mesInicial && MES_RE.test(sp.mesInicial) ? sp.mesInicial : currentMonth;
  const mesFinal = sp.mesFinal && MES_RE.test(sp.mesFinal) ? sp.mesFinal : currentMonth;

  const filters: ReportFilters = {};
  if (supports.has("periodStart")) filters.periodStart = `${mesInicial}-01`;
  if (supports.has("periodEnd")) filters.periodEnd = `${mesFinal}-01`;
  if (supports.has("branchId") && sp.branch && UUID_RE.test(sp.branch)) filters.branchId = sp.branch;
  if (supports.has("executiveId") && sp.exec && UUID_RE.test(sp.exec)) filters.executiveId = sp.exec;
  if (supports.has("advisorId") && sp.advisor && UUID_RE.test(sp.advisor)) filters.advisorId = sp.advisor;
  if (supports.has("status") && sp.status) filters.status = sp.status;

  const supabase = await createServerSupabase();

  const [branchesRes, executivesRes, advisorsRes] = await Promise.all([
    supabase.from("branches").select("id,name"),
    supabase.from("executives").select("id,name"),
    supabase.from("advisors").select("id,name"),
  ]);

  if (branchesRes.error || executivesRes.error || advisorsRes.error) {
    console.error("reports: falha ao carregar listas de filtro:", {
      branches: branchesRes.error,
      executives: executivesRes.error,
      advisors: advisorsRes.error,
    });
    return (
      <div className="p-6">
        <Panel title={definition.label}>
          <EmptyState title="Erro ao carregar dados" />
        </Panel>
      </div>
    );
  }

  const branches = branchesRes.data ?? [];
  const executives = executivesRes.data ?? [];
  const advisors = advisorsRes.data ?? [];

  const result = await definition.run(supabase, filters);
  const rows = result.rows;
  const hasError = result.meta?.error === true;

  const months = lastTwelveMonths();

  const linkParams = new URLSearchParams();
  linkParams.set("report", definition.key);
  if (filters.periodStart) linkParams.set("mesInicial", mesInicial);
  if (filters.periodEnd) linkParams.set("mesFinal", mesFinal);
  if (filters.branchId) linkParams.set("branch", filters.branchId);
  if (filters.executiveId) linkParams.set("exec", filters.executiveId);
  if (filters.advisorId) linkParams.set("advisor", filters.advisorId);
  if (filters.status) linkParams.set("status", filters.status);

  function exportHref(format: "csv" | "xlsx"): string {
    const p = new URLSearchParams(linkParams);
    p.set("format", format);
    return `/reports/export?${p.toString()}`;
  }
  const printHref = `/reports/print?${linkParams.toString()}`;

  const filterBar = (
    <form method="get" className="flex items-center gap-3 mb-4 flex-wrap">
      <select name="report" defaultValue={definition.key} className={SELECT_CLASS}>
        {REPORTS.map((r) => (
          <option key={r.key} value={r.key}>
            {r.label}
          </option>
        ))}
      </select>

      {supports.has("periodStart") ? (
        <select name="mesInicial" defaultValue={mesInicial} className={SELECT_CLASS}>
          {months.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      ) : null}

      {supports.has("periodEnd") ? (
        <select name="mesFinal" defaultValue={mesFinal} className={SELECT_CLASS}>
          {months.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      ) : null}

      {supports.has("branchId") ? (
        <select name="branch" defaultValue={filters.branchId ?? ""} className={SELECT_CLASS}>
          <option value="">Todas as praças</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      ) : null}

      {supports.has("executiveId") ? (
        <select name="exec" defaultValue={filters.executiveId ?? ""} className={SELECT_CLASS}>
          <option value="">Todos os executivos</option>
          {executives.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      ) : null}

      {supports.has("advisorId") ? (
        <select name="advisor" defaultValue={filters.advisorId ?? ""} className={SELECT_CLASS}>
          <option value="">Todos os assessores</option>
          {advisors.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      ) : null}

      {supports.has("status") && definition.statusOptions ? (
        <select name="status" defaultValue={filters.status ?? ""} className={SELECT_CLASS}>
          <option value="">Todos os status</option>
          {definition.statusOptions.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      ) : null}

      <Button type="submit">Aplicar</Button>
    </form>
  );

  const totals = result.meta?.totals;
  const totalItems = totals
    ? Object.entries(totals).map(([key, value]) => {
        const col = result.columns.find((c) => c.key === key);
        return {
          value: formatTotal(col, value),
          label: `Total ${col?.header ?? key}`,
          accent: true,
        };
      })
    : [];

  const columns: DataTableColumn<ReportRow>[] = result.columns.map((col) => ({
    key: col.key,
    header: col.header,
    align: col.align,
    render: (row) => renderCell(col, row[col.key]),
  }));

  return (
    <div className="p-6 flex flex-col gap-4">
      {totalItems.length > 0 ? <StatRow items={totalItems} /> : null}
      <Panel
        title={definition.label}
        actions={
          <>
            <a href={exportHref("csv")} className={ACTION_LINK_CLASS}>
              CSV
            </a>
            <a href={exportHref("xlsx")} className={ACTION_LINK_CLASS}>
              Excel
            </a>
            <a href={printHref} target="_blank" rel="noopener noreferrer" className={ACTION_LINK_CLASS}>
              Imprimir (PDF)
            </a>
          </>
        }
      >
        {filterBar}
        {hasError ? (
          <EmptyState title="Erro ao carregar dados" />
        ) : (
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(row) => String(rows.indexOf(row))}
            emptyMessage="Nenhum registro"
          />
        )}
      </Panel>
    </div>
  );
}
