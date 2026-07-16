import { createServerSupabase } from "@/lib/supabase/server";
import { formatDateBR } from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";
import { SemaforoChip } from "@/components/ui/semaforo-chip";
import type { Semaforo } from "@/lib/formulas/semaforo";
import { PrintTrigger } from "./print-trigger";

const WEEK_RE = /^\d{4}-\d{2}-\d{2}$/;

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

type Props = {
  searchParams: Promise<{ week?: string }>;
};

export default async function GovernancaPrintPage({ searchParams }: Props) {
  const sp = await searchParams;
  const week = sp.week;

  if (!week || !WEEK_RE.test(week)) {
    return (
      <div className="p-8">
        <EmptyState title="Semana inválida" />
      </div>
    );
  }

  const supabase = await createServerSupabase();

  const { data, error } = await supabase
    .from("weekly_reports")
    .select(
      "id,branch_id,weekly_target,realized_amount,achievement_percentage,open_pipeline,weighted_pipeline,pipeline_coverage,traffic_light_status, branches(name)",
    )
    .eq("week_start", week)
    .order("branch_id");

  if (error) {
    return (
      <div className="p-8">
        <EmptyState title="Erro ao carregar dados" />
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="p-8">
        <EmptyState title="Sem dados para esta semana" />
      </div>
    );
  }

  const [y, m, d] = week.split("-").map(Number);
  const endDate = new Date(y, m - 1, d + 6);
  const weekEndIso = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, "0")}-${String(endDate.getDate()).padStart(2, "0")}`;

  const rows = data.map((r) => {
    const b = r.branches as { name: string } | { name: string }[] | null;
    const name = Array.isArray(b) ? (b[0]?.name ?? "—") : (b?.name ?? "—");
    return {
      id: r.id as string,
      name,
      weeklyTarget: Number(r.weekly_target),
      realizedAmount: Number(r.realized_amount),
      achievementPercentage:
        r.achievement_percentage === null ? null : Number(r.achievement_percentage),
      openPipeline: Number(r.open_pipeline),
      weightedPipeline: Number(r.weighted_pipeline),
      pipelineCoverage: r.pipeline_coverage === null ? null : Number(r.pipeline_coverage),
      trafficLightStatus: r.traffic_light_status as Semaforo,
    };
  });

  const totalMeta = rows.reduce((sum, r) => sum + r.weeklyTarget, 0);
  const totalRealizado = rows.reduce((sum, r) => sum + r.realizedAmount, 0);
  const totalPipeline = rows.reduce((sum, r) => sum + r.openPipeline, 0);

  const decisionsRes = await supabase
    .from("governance_decisions")
    .select(
      "id,week_start,branch_id,decision,responsible_user_id,next_step,due_date,status, branches(name), responsible:profiles!governance_decisions_responsible_user_id_fkey(name)",
    )
    .eq("week_start", week)
    .order("created_at");

  const decisionRows = decisionsRes.error
    ? []
    : (decisionsRes.data ?? []).map((r) => {
        const b = r.branches as { name: string } | { name: string }[] | null;
        const branchName = Array.isArray(b) ? (b[0]?.name ?? "Consolidada") : (b?.name ?? "Consolidada");
        const resp = r.responsible as { name: string } | { name: string }[] | null;
        const responsibleName = Array.isArray(resp) ? (resp[0]?.name ?? "—") : (resp?.name ?? "—");
        const statusLabel =
          r.status === "done" ? "Concluída" : r.status === "canceled" ? "Cancelada" : "Aberta";
        return {
          id: r.id as string,
          decision: r.decision as string,
          branchName,
          responsibleName,
          nextStep: (r.next_step as string | null) ?? "—",
          dueDate: r.due_date ? formatDateBR(r.due_date as string) : "—",
          statusLabel,
        };
      });

  return (
    <div className="p-6 print:p-0 print-report">
      <header className="mb-6 border-b border-[var(--border-strong)] pb-4">
        <div className="text-[12px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)]">
          Grupo RTX
        </div>
        <h1 className="text-[20px] font-semibold text-[var(--text)] mt-1">
          Grupo RTX — Resumo Semanal
        </h1>
        <div className="text-[12px] text-[var(--text-muted)] mt-1">
          Semana de {formatDateBR(week)} a {formatDateBR(weekEndIso)}
        </div>
      </header>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-strong)]">
              <th
                scope="col"
                className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-left"
              >
                Praça
              </th>
              <th
                scope="col"
                className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-right"
              >
                Meta semana
              </th>
              <th
                scope="col"
                className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-right"
              >
                Realizado
              </th>
              <th
                scope="col"
                className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-right"
              >
                Ating. mês
              </th>
              <th
                scope="col"
                className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-right"
              >
                Pipeline aberto
              </th>
              <th
                scope="col"
                className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-right"
              >
                Ponderado
              </th>
              <th
                scope="col"
                className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-right"
              >
                Cobertura
              </th>
              <th
                scope="col"
                className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-left"
              >
                Semáforo
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-[var(--border)]">
                <td className="py-2 px-3 text-[13px] text-[var(--text)] text-left">{r.name}</td>
                <td className="py-2 px-3 text-[13px] text-[var(--text)] text-right">
                  {currency.format(r.weeklyTarget)}
                </td>
                <td className="py-2 px-3 text-[13px] text-[var(--text)] text-right">
                  {currency.format(r.realizedAmount)}
                </td>
                <td className="py-2 px-3 text-[13px] text-[var(--text)] text-right">
                  {r.achievementPercentage === null ? "—" : percent.format(r.achievementPercentage)}
                </td>
                <td className="py-2 px-3 text-[13px] text-[var(--text)] text-right">
                  {currency.format(r.openPipeline)}
                </td>
                <td className="py-2 px-3 text-[13px] text-[var(--text)] text-right">
                  {currency.format(r.weightedPipeline)}
                </td>
                <td className="py-2 px-3 text-[13px] text-[var(--text)] text-right">
                  {r.pipelineCoverage === null ? "—" : `${r.pipelineCoverage.toFixed(1)}x`}
                </td>
                <td className="py-2 px-3 text-[13px] text-[var(--text)] text-left">
                  <SemaforoChip status={r.trafficLightStatus} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-[var(--border-strong)]">
              <td className="py-2 px-3 text-[13px] font-semibold text-[var(--text)] text-left">
                Total
              </td>
              <td className="py-2 px-3 text-[13px] font-semibold text-[var(--text)] text-right">
                {currency.format(totalMeta)}
              </td>
              <td className="py-2 px-3 text-[13px] font-semibold text-[var(--text)] text-right">
                {currency.format(totalRealizado)}
              </td>
              <td className="py-2 px-3 text-[13px] font-semibold text-[var(--text)] text-right"></td>
              <td className="py-2 px-3 text-[13px] font-semibold text-[var(--text)] text-right">
                {currency.format(totalPipeline)}
              </td>
              <td className="py-2 px-3 text-[13px] font-semibold text-[var(--text)] text-right"></td>
              <td className="py-2 px-3 text-[13px] font-semibold text-[var(--text)] text-right"></td>
              <td className="py-2 px-3 text-[13px] font-semibold text-[var(--text)] text-left"></td>
            </tr>
          </tfoot>
        </table>
      </div>

      {decisionRows.length > 0 ? (
        <div className="mt-8">
          <h2 className="text-[14px] font-semibold text-[var(--text)] mb-2">
            Decisões da semana
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-strong)]">
                  <th
                    scope="col"
                    className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-left"
                  >
                    Decisão
                  </th>
                  <th
                    scope="col"
                    className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-left"
                  >
                    Praça
                  </th>
                  <th
                    scope="col"
                    className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-left"
                  >
                    Responsável
                  </th>
                  <th
                    scope="col"
                    className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-left"
                  >
                    Próximo passo
                  </th>
                  <th
                    scope="col"
                    className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-left"
                  >
                    Prazo
                  </th>
                  <th
                    scope="col"
                    className="py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)] text-left"
                  >
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {decisionRows.map((r) => (
                  <tr key={r.id} className="border-b border-[var(--border)]">
                    <td className="py-2 px-3 text-[13px] text-[var(--text)] text-left">{r.decision}</td>
                    <td className="py-2 px-3 text-[13px] text-[var(--text)] text-left">{r.branchName}</td>
                    <td className="py-2 px-3 text-[13px] text-[var(--text)] text-left">{r.responsibleName}</td>
                    <td className="py-2 px-3 text-[13px] text-[var(--text)] text-left">{r.nextStep}</td>
                    <td className="py-2 px-3 text-[13px] text-[var(--text)] text-left">{r.dueDate}</td>
                    <td className="py-2 px-3 text-[13px] text-[var(--text)] text-left">{r.statusLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <PrintTrigger />
    </div>
  );
}
