export type FunnelStage =
  | "lead_generated"
  | "qualified"
  | "meeting_done"
  | "proposal_sent"
  | "closed_won"
  | "closed_lost";

export const STAGE_ORDER: FunnelStage[] = [
  "lead_generated",
  "qualified",
  "meeting_done",
  "proposal_sent",
  "closed_won",
  "closed_lost",
];

const STAGE_PROBABILITY: Record<FunnelStage, number> = {
  lead_generated: 0.05,
  qualified: 0.15,
  meeting_done: 0.30,
  proposal_sent: 0.60,
  closed_won: 1,
  closed_lost: 0,
};

export function stageProbability(stage: FunnelStage): number {
  return STAGE_PROBABILITY[stage];
}

/**
 * Rótulos pt-BR das etapas do funil — fonte única usada pela tela `/pipeline`
 * e pelo relatório `pipeline` (Task 3 M5). Não duplicar este mapa.
 */
export const STAGE_LABELS: Record<FunnelStage, string> = {
  lead_generated: "Lead gerado",
  qualified: "Lead qualificado",
  meeting_done: "Reunião realizada",
  proposal_sent: "Proposta apresentada",
  closed_won: "Cotista integralizado",
  closed_lost: "Perdido",
};

/** Resolve o rótulo pt-BR de uma etapa; devolve o slug bruto se desconhecido. */
export function stageLabel(stage: string): string {
  return STAGE_LABELS[stage as FunnelStage] ?? stage;
}

/**
 * Etapas ativas do funil (fora closed_won/closed_lost) — usado pelo kanban de
 * oportunidades (/crm) para renderizar as colunas em aberto e para limitar a
 * navegação de `moveOpportunityStage`. Ganhar/perder são ações dedicadas, não
 * movimentos de etapa.
 */
export const ACTIVE_FUNNEL_STAGES: FunnelStage[] = STAGE_ORDER.filter(
  (stage) => stage !== "closed_won" && stage !== "closed_lost",
);
