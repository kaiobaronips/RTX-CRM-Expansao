export type ContribAttr = {
  amount: number;
  contributionDate: string; // YYYY-MM-DD
  branchId: string;
  executiveId: string | null;
  advisorId: string | null;
};

// deriva o ano-mês direto da string (nunca `new Date(string)`, que sofre shift de timezone)
function monthKeyFromDateString(dateStr: string): string {
  return dateStr.slice(0, 7);
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function monthKeyFromRef(ref: Date): string {
  return `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}`;
}

function daysInMonth(ref: Date): number {
  return new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate();
}

export function realizedAccumulated(
  contribs: ContribAttr[],
  periodStartKey: string,
  periodEndKey: string,
): number {
  return contribs
    .filter((c) => {
      const key = monthKeyFromDateString(c.contributionDate);
      return key >= periodStartKey && key <= periodEndKey;
    })
    .reduce((sum, c) => sum + c.amount, 0);
}

export function expectedAccumulated(
  monthlyTargets: { periodStart: string; targetAmount: number }[],
  ref: Date,
): number {
  const currentKey = monthKeyFromRef(ref);
  return monthlyTargets.reduce((sum, target) => {
    const targetKey = monthKeyFromDateString(target.periodStart);
    if (targetKey < currentKey) {
      return sum + target.targetAmount;
    }
    if (targetKey === currentKey) {
      return sum + target.targetAmount * (ref.getDate() / daysInMonth(ref));
    }
    return sum; // mês futuro, ignorado
  }, 0);
}

export function attainmentPct(realized: number, expected: number): number | null {
  return expected === 0 ? null : realized / expected;
}

export function gap(target: number, realized: number): number {
  return target - realized;
}

export function metaRestante(target: number, realized: number): number {
  return Math.max(0, target - realized);
}
