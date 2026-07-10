export const CONCENTRATION_THRESHOLD = 0.6;

export function concentration(execOwnCaptation: number, branchTotalCaptation: number): number {
  return branchTotalCaptation === 0 ? 0 : execOwnCaptation / branchTotalCaptation;
}

export function executiveAlerts(input: { concentration: number }): string[] {
  const alerts: string[] = [];
  if (input.concentration > CONCENTRATION_THRESHOLD) {
    alerts.push("Concentração acima de 60% — recrutar assessor");
  }
  return alerts;
}

export function advisorAlerts(input: {
  attainmentPct: number | null;
  integralizationsThisMonth: number;
}): string[] {
  const alerts: string[] = [];
  if (input.attainmentPct !== null && input.attainmentPct < 1) {
    alerts.push("Abaixo da meta do mês");
  }
  if (input.integralizationsThisMonth === 0) {
    alerts.push("Sem integralização no mês");
  }
  return alerts;
}
