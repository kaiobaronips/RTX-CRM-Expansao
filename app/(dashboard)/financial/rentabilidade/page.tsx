import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { Panel } from "@/components/ui/panel";
import { StatRow } from "@/components/ui/stat-row";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { GenerateForm } from "./generate-form";
import { ReturnDialog } from "./return-dialog";
import { sumAmounts } from "@/lib/formulas/financial";
import {
  currentMonthKey,
  lastTwelveMonths,
  monthKeyToCompetence,
  MONTH_KEY_RE,
} from "@/lib/formulas/months";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const SELECT_CLASS =
  "h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

type Row = {
  id: string;
  investorName: string;
  branchName: string;
  balance: number;
  amount: number;
  disposition: "paid" | "reinvested";
};

type Props = { searchParams: Promise<{ mes?: string }> };

export default async function RentabilidadePage({ searchParams }: Props) {
  const profile = await getCurrentProfile();
  const allowed = profile?.role === "admin" || profile?.role === "direction";
  if (!allowed) {
    return (
      <Panel title="Rentabilidade">
        <EmptyState title="Acesso restrito" description="Somente a diretoria lança rentabilidade." />
      </Panel>
    );
  }

  const params = await searchParams;
  const monthKey = params.mes && MONTH_KEY_RE.test(params.mes) ? params.mes : currentMonthKey();
  const competence = monthKeyToCompetence(monthKey);
  const months = lastTwelveMonths();

  const supabase = await createServerSupabase();
  const [returnsRes, branchesRes] = await Promise.all([
    supabase
      .from("investor_returns")
      .select("id,amount,disposition,investor_id,branch_id")
      .eq("competence", competence),
    supabase.from("branches").select("id,name").order("name"),
  ]);

  if (returnsRes.error || branchesRes.error) {
    return (
      <Panel title="Rentabilidade">
        <EmptyState title="Não foi possível carregar" description="Tente novamente em instantes." />
      </Panel>
    );
  }

  const branches = branchesRes.data ?? [];
  const branchName = new Map(branches.map((b) => [b.id, b.name]));

  const investorIds = (returnsRes.data ?? []).map((r) => r.investor_id);
  const investorsRes = investorIds.length
    ? await supabase.from("investors").select("id,full_name,current_balance").in("id", investorIds)
    : { data: [], error: null };

  if (investorsRes.error) {
    return (
      <Panel title="Rentabilidade">
        <EmptyState title="Não foi possível carregar" description="Tente novamente em instantes." />
      </Panel>
    );
  }

  const investorById = new Map(
    (investorsRes.data ?? []).map((i) => [
      i.id,
      { name: i.full_name, balance: Number(i.current_balance) },
    ]),
  );

  const rows: Row[] = (returnsRes.data ?? []).map((r) => {
    const inv = investorById.get(r.investor_id);
    return {
      id: r.id,
      investorName: inv?.name ?? "—",
      branchName: branchName.get(r.branch_id) ?? "—",
      balance: inv?.balance ?? 0,
      amount: Number(r.amount),
      disposition: r.disposition as "paid" | "reinvested",
    };
  });
  rows.sort((a, b) => a.investorName.localeCompare(b.investorName, "pt-BR"));

  const total = sumAmounts(rows);
  const reinvested = sumAmounts(rows.filter((r) => r.disposition === "reinvested"));

  const columns: DataTableColumn<Row>[] = [
    { key: "investorName", header: "Cotista", render: (r) => r.investorName },
    { key: "branchName", header: "Praça", render: (r) => r.branchName },
    { key: "balance", header: "Saldo", align: "right", render: (r) => currency.format(r.balance) },
    { key: "amount", header: "Valor", align: "right", render: (r) => currency.format(r.amount) },
    {
      key: "disposition",
      header: "Destino",
      render: (r) => (
        <Chip tone={r.disposition === "reinvested" ? "accent" : "neutral"}>
          {r.disposition === "reinvested" ? "Reinvestida" : "Paga"}
        </Chip>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <ReturnDialog
          id={r.id}
          investorName={r.investorName}
          amount={r.amount}
          disposition={r.disposition}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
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
        <Link href={`/financial?mes=${monthKey}`} className="text-[13px] text-[var(--accent)] hover:underline">
          Voltar ao consolidado
        </Link>
      </div>

      <StatRow
        items={[
          { value: String(rows.length), label: "Lançamentos" },
          { value: currency.format(total), label: "Rentabilidade da competência", accent: true },
          { value: currency.format(reinvested), label: "Reinvestida (capitaliza)" },
        ]}
      />

      <Panel title="Gerar competência">
        <GenerateForm competence={competence} branches={branches} />
      </Panel>

      <Panel title="Lançamentos da competência">
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyMessage="Nenhum lançamento nesta competência. Use “Gerar competência” para criar uma linha por cotista ativo."
        />
      </Panel>
    </div>
  );
}
