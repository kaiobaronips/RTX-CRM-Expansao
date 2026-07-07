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
 * Etapas ativas do funil (fora closed_won/closed_lost) — usado pelo kanban de
 * oportunidades (/crm) para renderizar as colunas em aberto e para limitar a
 * navegação de `moveOpportunityStage`. Ganhar/perder são ações dedicadas, não
 * movimentos de etapa.
 */
export const ACTIVE_FUNNEL_STAGES: FunnelStage[] = STAGE_ORDER.filter(
  (stage) => stage !== "closed_won" && stage !== "closed_lost",
);
