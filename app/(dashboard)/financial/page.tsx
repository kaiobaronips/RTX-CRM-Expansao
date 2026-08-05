import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { Panel } from "@/components/ui/panel";
import { StatRow } from "@/components/ui/stat-row";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { AumChart } from "./aum-chart";
import {
  capitalRaised,
  sumAmounts,
  totalCapitalCost,
  costOverAum,
  monthlySeries,
} from "@/lib/formulas/financial";
import { aumTotal, monthCaptation } from "@/lib/formulas/crm";
import { currentMonthKey, lastTwelveMonths, MONTH_KEY_RE } from "@/lib/formulas/months";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const SELECT_CLASS =
  "h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

type BranchRow = {
  id: string;
  name: string;
  raised: number;
  aum: number;
  returns: number;
  commissions: number;
  cost: number;
};

type Props = { searchParams: Promise<{ mes?: string }> };

export default async function FinancialPage({ searchParams }: Props) {
  const profile = await getCurrentProfile();
  const allowed = profile?.role === "admin" || profile?.role === "direction";
  if (!allowed) {
    return (
      <Panel title="Financeiro">
        <EmptyState title="Acesso restrito" description="Somente a diretoria acessa o módulo financeiro." />
      </Panel>
    );
  }

  const params = await searchParams;
  const monthKey = params.mes && MONTH_KEY_RE.test(params.mes) ? params.mes : currentMonthKey();
  const months = lastTwelveMonths();

  const supabase = await createServerSupabase();
  const [branchesRes, investorsRes, contribsRes, returnsRes, commissionsRes] = await Promise.all([
    supabase.from("branches").select("id,name,status"),
    supabase.from("investors").select("branch_id,invested_amount,current_balance,status"),
    supabase.from("capital_contributions").select("branch_id,amount,contribution_date").eq("status", "confirmed"),
    supabase.from("investor_returns").select("branch_id,amount,competence,disposition"),
    supabase.from("commissions").select("branch_id,commission_amount,period_start"),
  ]);

  if (
    branchesRes.error || investorsRes.error || contribsRes.error ||
    returnsRes.error || commissionsRes.error
  ) {
    return (
      <Panel title="Financeiro">
        <EmptyState title="Não foi possível carregar" description="Tente novamente em instantes." />
      </Panel>
    );
  }

  const branches = branchesRes.data ?? [];
  const investors = (investorsRes.data ?? []).map((i) => ({
    branchId: i.branch_id,
    investedAmount: Number(i.invested_amount),
    currentBalance: Number(i.current_balance),
    status: i.status,
  }));
  const contributions = (contribsRes.data ?? []).map((c) => ({
    branchId: c.branch_id,
    amount: Number(c.amount),
    contributionDate: c.contribution_date,
  }));
  const returns = (returnsRes.data ?? []).map((r) => ({
    branchId: r.branch_id,
    amount: Number(r.amount),
    competence: r.competence,
    disposition: r.disposition as "paid" | "reinvested",
  }));
  const commissions = (commissionsRes.data ?? []).map((c) => ({
    branchId: c.branch_id,
    amount: Number(c.commission_amount),
    periodStart: c.period_start,
  }));

  // Referência do mês selecionado, construída por constructor numérico.
  const refYear = Number(monthKey.slice(0, 4));
  const refMonthIndex = Number(monthKey.slice(5, 7)) - 1;
  const ref = new Date(refYear, refMonthIndex, 15);

  const monthReturns = returns.filter((r) => r.competence.slice(0, 7) === monthKey);
  const monthCommissions = commissions.filter((c) => c.periodStart.slice(0, 7) === monthKey);

  const aum = aumTotal(investors);
  const raised = capitalRaised(investors);
  const captation = monthCaptation(contributions, ref);
  const returnsTotal = sumAmounts(monthReturns);
  const commissionsTotal = sumAmounts(monthCommissions);
  const cost = totalCapitalCost(returnsTotal, commissionsTotal);
  const costPct = costOverAum(cost, aum);
  const activeInvestors = investors.filter((i) => i.status === "active").length;

  const series = monthlySeries(contributions, returns, ref);

  const rows: BranchRow[] = branches.map((b) => {
    const bInvestors = investors.filter((i) => i.branchId === b.id);
    const bReturns = monthReturns.filter((r) => r.branchId === b.id);
    const bCommissions = monthCommissions.filter((c) => c.branchId === b.id);
    const bReturnsTotal = sumAmounts(bReturns);
    const bCommissionsTotal = sumAmounts(bCommissions);
    return {
      id: b.id,
      name: b.name,
      raised: capitalRaised(bInvestors),
      aum: aumTotal(bInvestors),
      returns: bReturnsTotal,
      commissions: bCommissionsTotal,
      cost: totalCapitalCost(bReturnsTotal, bCommissionsTotal),
    };
  });

  const columns: DataTableColumn<BranchRow>[] = [
    { key: "name", header: "Praça", render: (r) => r.name },
    { key: "raised", header: "Capital captado", align: "right", render: (r) => currency.format(r.raised) },
    { key: "aum", header: "AUM", align: "right", render: (r) => currency.format(r.aum) },
    { key: "returns", header: "Rentabilidade", align: "right", render: (r) => currency.format(r.returns) },
    { key: "commissions", header: "Comissões", align: "right", render: (r) => currency.format(r.commissions) },
    { key: "cost", header: "Custo total", align: "right", render: (r) => currency.format(r.cost) },
    {
      key: "costPct",
      header: "Custo / AUM",
      align: "right",
      render: (r) => {
        const p = costOverAum(r.cost, r.aum);
        return p === null ? "—" : percent.format(p);
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <form method="get" className="flex items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)]">
            Competência
          </span>
          <select name="mes" defaultValue={monthKey} className={SELECT_CLASS}>
            {months.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="secondary" size="sm">Aplicar</Button>
      </form>

      <StatRow
        items={[
          { value: currency.format(raised), label: "Capital captado", sublabel: "Acumulado" },
          { value: currency.format(aum), label: "AUM atual", accent: true },
          { value: currency.format(captation), label: "Captação do mês" },
          { value: String(activeInvestors), label: "Cotistas ativos" },
        ]}
      />

      <Panel title="Custo do capital">
        <StatRow
          items={[
            { value: currency.format(returnsTotal), label: "Rentabilidade aos cotistas" },
            { value: currency.format(commissionsTotal), label: "Comissões da competência" },
            { value: currency.format(cost), label: "Custo total" },
            { value: costPct === null ? "—" : percent.format(costPct), label: "Custo sobre AUM" },
          ]}
        />
      </Panel>

      <Panel
        title="Evolução do AUM — 12 meses"
        actions={
          <Link
            href={`/financial/rentabilidade?mes=${monthKey}`}
            className="text-[13px] text-[var(--accent)] hover:underline"
          >
            Lançar rentabilidade
          </Link>
        }
      >
        <AumChart points={series.map((p) => ({ monthKey: p.monthKey, aumEnd: p.aumEnd }))} />
      </Panel>

      <Panel title="Por praça">
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyMessage="Nenhuma praça cadastrada."
        />
      </Panel>
    </div>
  );
}
