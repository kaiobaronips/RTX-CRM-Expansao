export type InvestorLike = { currentBalance: number; status: string };
export type ContributionLike = { amount: number; contributionDate: string /* YYYY-MM-DD */ };

export function aumTotal(investors: InvestorLike[]): number {
  return investors
    .filter((i) => i.status === "active")
    .reduce((sum, i) => sum + i.currentBalance, 0);
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

// deriva o ano-mês direto da string (nunca `new Date(string)`, que sofre shift de timezone)
function monthKeyFromDateString(dateStr: string): string {
  const [year, month] = dateStr.split("-");
  return `${year}-${month}`;
}

function monthKeyFromRef(ref: Date): string {
  return `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}`;
}

export function monthCaptation(contribs: ContributionLike[], ref: Date): number {
  const key = monthKeyFromRef(ref);
  return contribs
    .filter((c) => monthKeyFromDateString(c.contributionDate) === key)
    .reduce((sum, c) => sum + c.amount, 0);
}

export function avgTicket(investors: InvestorLike[]): number {
  const activeCount = investors.filter((i) => i.status === "active").length;
  if (activeCount === 0) return 0;
  return aumTotal(investors) / activeCount;
}

export function rankBy<T>(
  items: T[],
  keyOf: (t: T) => string | null | undefined,
  amountOf: (t: T) => number,
): { key: string; total: number }[] {
  const totals = new Map<string, number>();
  for (const item of items) {
    const key = keyOf(item);
    if (key === null || key === undefined || key === "") continue;
    totals.set(key, (totals.get(key) ?? 0) + amountOf(item));
  }
  return Array.from(totals.entries())
    .map(([key, total]) => ({ key, total }))
    .sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
}
