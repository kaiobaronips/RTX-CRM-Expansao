/**
 * Mapa de status de assessores (advisors.status) reusado pela lista
 * (/advisors) e pelo dialog de criar/editar. Valores em inglês no banco,
 * rótulos pt-BR na UI.
 */
export const ADVISOR_STATUS_LABELS: Record<string, string> = {
  active: "Ativo",
  attention: "Em atenção",
  dismissed: "Desligado",
};

export const ADVISOR_STATUS_TONES: Record<string, "neutral" | "success" | "warning" | "danger"> = {
  active: "success",
  attention: "warning",
  dismissed: "danger",
};

export const ADVISOR_STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: "active", label: "Ativo" },
  { value: "attention", label: "Em atenção" },
  { value: "dismissed", label: "Desligado" },
];

/** Faixas fixas de comissão de assessor (já em decimal, gravadas como estão). */
export const ADVISOR_COMMISSION_OPTIONS: { value: string; label: string }[] = [
  { value: "0.0065", label: "0,65%" },
  { value: "0.008", label: "0,80%" },
];

export function formatAdvisorCommission(rate: number | null): string {
  if (rate === null || rate === undefined) return "—";
  const match = ADVISOR_COMMISSION_OPTIONS.find((o) => Number(o.value) === rate);
  if (match) return match.label;
  return `${(rate * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
}
