/**
 * Mapa de status/performance de executivos (executives.status,
 * executives.performance_status) reusado pela lista (/executives) e pelo
 * dialog de criar/editar. Valores em inglês no banco, rótulos pt-BR na UI.
 */
export const EXECUTIVE_STATUS_LABELS: Record<string, string> = {
  hiring: "Em contratação",
  active: "Ativo",
  attention: "Em atenção",
  replacement: "Substituição",
  dismissed: "Desligado",
};

export const EXECUTIVE_STATUS_TONES: Record<string, "neutral" | "success" | "warning" | "danger"> = {
  hiring: "warning",
  active: "success",
  attention: "warning",
  replacement: "neutral",
  dismissed: "danger",
};

export const EXECUTIVE_STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: "hiring", label: "Em contratação" },
  { value: "active", label: "Ativo" },
  { value: "attention", label: "Em atenção" },
  { value: "replacement", label: "Substituição" },
  { value: "dismissed", label: "Desligado" },
];

export const PERFORMANCE_STATUS_LABELS: Record<string, string> = {
  green: "Verde",
  yellow: "Amarelo",
  red: "Vermelho",
};

export const PERFORMANCE_STATUS_TONES: Record<string, "success" | "warning" | "danger"> = {
  green: "success",
  yellow: "warning",
  red: "danger",
};
