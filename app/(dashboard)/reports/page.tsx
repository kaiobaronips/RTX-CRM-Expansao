import { createServerSupabase } from "@/lib/supabase/server";
import { REPORTS, getReport } from "@/lib/reports/registry";
import { parseReportFilters } from "@/lib/reports/filters";
import type { ReportRow } from "@/lib/reports/types";
import { renderCell, formatTotal } from "@/lib/reports/render";
import { Panel } from "@/components/ui/panel";
import { PageHeader } from "@/components/ui/page-header";
import { StatRow } from "@/components/ui/stat-row";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";

const PAGE_DESCRIPTION =
  "Relatórios operacionais consolidados, com filtros por período, praça, executivo e assessor.";

const ACTION_LINK_CLASS =
  "inline-flex items-center gap-2 font-medium h-7 px-2 text-[12px] bg-[var(--bg-surface)] text-[var(--text)] border border-[var(--border-strong)] hover:bg-[var(--bg-control)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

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

  const urlParams = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    if (value) urlParams.set(key, value);
  }
  const filters = parseReportFilters(urlParams, definition);

  const currentMonth = currentMonthKey();
  const mesInicial = filters.periodStart ? filters.periodStart.slice(0, 7) : currentMonth;
  const mesFinal = filters.periodEnd ? filters.periodEnd.slice(0, 7) : currentMonth;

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
      <div className="p-6 flex flex-col gap-4">
        <PageHeader title="Relatórios" description={PAGE_DESCRIPTION} />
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
      <Select name="report" defaultValue={definition.key}>
        {REPORTS.map((r) => (
          <option key={r.key} value={r.key}>
            {r.label}
          </option>
        ))}
      </Select>

      {supports.has("periodStart") ? (
        <Select name="mesInicial" defaultValue={mesInicial}>
          {months.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </Select>
      ) : null}

      {supports.has("periodEnd") ? (
        <Select name="mesFinal" defaultValue={mesFinal}>
          {months.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </Select>
      ) : null}

      {supports.has("branchId") ? (
        <Select name="branch" defaultValue={filters.branchId ?? ""}>
          <option value="">Todas as praças</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
      ) : null}

      {supports.has("executiveId") ? (
        <Select name="exec" defaultValue={filters.executiveId ?? ""}>
          <option value="">Todos os executivos</option>
          {executives.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </Select>
      ) : null}

      {supports.has("advisorId") ? (
        <Select name="advisor" defaultValue={filters.advisorId ?? ""}>
          <option value="">Todos os assessores</option>
          {advisors.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
      ) : null}

      {supports.has("status") && definition.statusOptions ? (
        <Select name="status" defaultValue={filters.status ?? ""}>
          <option value="">Todos os status</option>
          {definition.statusOptions.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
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
      <PageHeader title="Relatórios" description={PAGE_DESCRIPTION} />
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
