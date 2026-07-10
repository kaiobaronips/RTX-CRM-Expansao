export function advisorCommissionRate(attainmentPct: number | null): number {
  return attainmentPct !== null && attainmentPct >= 1 ? 0.008 : 0.0065;
}

export function executiveFeeRate(attainmentPct: number | null): number {
  return attainmentPct !== null && attainmentPct >= 1 ? 0.002 : 0.001;
}

export function commissionAmount(base: number, rate: number): number {
  return Math.round(base * rate * 100) / 100;
}
