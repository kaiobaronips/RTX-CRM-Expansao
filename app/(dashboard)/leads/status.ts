/**
 * Mapas de status/etapa/temperatura de leads (leads.lead_status/funnel_stage/
 * temperature) reusados pela lista (/leads) e pelo dialog de criar/editar.
 * Valores em inglês no banco, rótulos pt-BR na UI.
 */

type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

export const LEAD_STATUS_LABELS: Record<string, string> = {
  new: "Novo",
  qualifying: "Em qualificação",
  qualified: "Qualificado",
  meeting_scheduled: "Reunião agendada",
  meeting_done: "Reunião realizada",
  proposal_sent: "Proposta enviada",
  negotiating: "Em negociação",
  contract_sent: "Contrato enviado",
  contract_signed: "Contrato assinado",
  integralized: "Integralizado",
  active: "Ativo",
  lost: "Perdido",
  inactive: "Inativo",
  redeemed: "Resgatado",
};

export const LEAD_STATUS_TONES: Record<string, Tone> = {
  new: "neutral",
  qualifying: "neutral",
  qualified: "neutral",
  meeting_scheduled: "accent",
  meeting_done: "accent",
  proposal_sent: "neutral",
  negotiating: "warning",
  contract_sent: "warning",
  contract_signed: "warning",
  integralized: "success",
  active: "success",
  lost: "danger",
  inactive: "neutral",
  redeemed: "neutral",
};

export const LEAD_STATUS_OPTIONS: { value: string; label: string }[] = Object.entries(
  LEAD_STATUS_LABELS,
).map(([value, label]) => ({ value, label }));

export const TEMPERATURE_LABELS: Record<string, string> = {
  cold: "Fria",
  warm: "Morna",
  hot: "Quente",
};

export const TEMPERATURE_TONES: Record<string, Tone> = {
  cold: "neutral",
  warm: "warning",
  hot: "danger",
};

export const TEMPERATURE_OPTIONS: { value: string; label: string }[] = Object.entries(
  TEMPERATURE_LABELS,
).map(([value, label]) => ({ value, label }));

export const FUNNEL_STAGE_LABELS: Record<string, string> = {
  lead_generated: "Lead gerado",
  qualified: "Qualificado",
  meeting_done: "Reunião realizada",
  proposal_sent: "Proposta enviada",
  closed_won: "Ganho",
  closed_lost: "Perdido",
};

export const FUNNEL_STAGE_TONES: Record<string, Tone> = {
  lead_generated: "neutral",
  qualified: "neutral",
  meeting_done: "accent",
  proposal_sent: "warning",
  closed_won: "success",
  closed_lost: "danger",
};

export const FUNNEL_STAGE_OPTIONS: { value: string; label: string }[] = Object.entries(
  FUNNEL_STAGE_LABELS,
).map(([value, label]) => ({ value, label }));
