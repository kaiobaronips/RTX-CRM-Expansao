/**
 * Mapa único de status de praça (branches.status) reusado pela lista
 * (/branches) e pela página operacional (/branches/[id]) para evitar
 * divergência de rótulos/tons entre as duas telas.
 */
export const BRANCH_STATUS_LABELS: Record<string, string> = {
  planning: "Planejamento",
  deployment: "Implantação",
  active: "Ativa",
};

export const BRANCH_STATUS_TONES: Record<string, "neutral" | "success" | "warning"> = {
  planning: "neutral",
  deployment: "warning",
  active: "success",
};
