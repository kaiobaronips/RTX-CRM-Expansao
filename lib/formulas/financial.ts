export type InvestorAmounts = { investedAmount: number; status: string };
export type SeriesContribution = { amount: number; contributionDate: string /* YYYY-MM-DD */ };
export type SeriesReturn = {
  amount: number;
  competence: string /* YYYY-MM-01 */;
  disposition: "paid" | "reinvested";
};
export type SeriesPoint = {
  monthKey: string /* YYYY-MM */;
  aumEnd: number;
  captation: number;
  cost: number;
};

/** Capital efetivamente integralizado pelos cotistas ativos (não inclui rentabilidade). */
export function capitalRaised(investors: InvestorAmounts[]): number {
  return investors
    .filter((i) => i.status === "active")
    .reduce((sum, i) => sum + i.investedAmount, 0);
}

/** Soma genérica de `amount` — serve para rentabilidade e para comissões. */
export function sumAmounts(rows: { amount: number }[]): number {
  return rows.reduce((sum, r) => sum + r.amount, 0);
}

export function totalCapitalCost(returnsCost: number, commissionsCost: number): number {
  return returnsCost + commissionsCost;
}

/** Razão do custo sobre o AUM. `null` quando não há base (AUM zero). */
export function costOverAum(cost: number, aum: number): number | null {
  return aum > 0 ? cost / aum : null;
}

/**
 * Valor sugerido de rentabilidade para um cotista: saldo × taxa (%).
 * Arredonda a 2 casas com o mesmo critério de `commissionAmount`.
 */
export function suggestedReturn(balance: number, ratePct: number): number {
  return Math.round((balance * ratePct) / 100 * 100) / 100;
}

/** Chave `YYYY-MM` extraída direto da string (nunca `new Date(string)`). */
function monthKeyOf(dateStr: string): string {
  return dateStr.slice(0, 7);
}

/**
 * Série mensal para o gráfico de evolução. `aumEnd` de cada mês é derivado —
 * não há tabela de snapshot: é a soma dos aportes até o fim do mês mais a
 * rentabilidade REINVESTIDA até aquele mês (só a reinvestida capitaliza).
 * A comparação `<=` entre chaves `YYYY-MM` é lexicográfica e correta.
 * Devolve sempre `months` pontos, do mais antigo ao mais recente.
 */
export function monthlySeries(
  contributions: SeriesContribution[],
  returns: SeriesReturn[],
  ref: Date,
  months = 12,
): SeriesPoint[] {
  const baseYear = ref.getFullYear();
  const baseMonthIndex = ref.getMonth();

  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(baseYear, baseMonthIndex - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }

  return keys.map((monthKey) => {
    let aumEnd = 0;
    let captation = 0;
    for (const c of contributions) {
      const k = monthKeyOf(c.contributionDate);
      if (k <= monthKey) aumEnd += c.amount;
      if (k === monthKey) captation += c.amount;
    }
    let cost = 0;
    for (const r of returns) {
      const k = monthKeyOf(r.competence);
      if (k <= monthKey && r.disposition === "reinvested") aumEnd += r.amount;
      if (k === monthKey) cost += r.amount;
    }
    return { monthKey, aumEnd, captation, cost };
  });
}
