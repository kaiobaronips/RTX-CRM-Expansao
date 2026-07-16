import { formatDateBR } from "@/lib/format";

export type DigestRow = {
  branchName: string;
  weeklyTarget: number;
  realizedAmount: number;
  achievementPercentage: number | null;
  openPipeline: number;
  trafficLightStatus: "green" | "yellow" | "red";
};

export type DigestDecision = {
  decision: string;
  branchName: string | null;
  responsibleName: string | null;
  nextStep: string | null;
  dueDate: string | null;
  status: string;
};

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const SEMAFORO_LABEL: Record<DigestRow["trafficLightStatus"], string> = {
  green: "No ritmo",
  yellow: "Atenção",
  red: "Crítico",
};

const SEMAFORO_COLOR: Record<DigestRow["trafficLightStatus"], string> = {
  green: "#2e7d32",
  yellow: "#b8860b",
  red: "#c0392b",
};

const STATUS_LABEL: Record<string, string> = {
  open: "Aberta",
  done: "Concluída",
  canceled: "Cancelada",
};

/** Escapa texto de usuário antes de interpolar em HTML. `&` sempre primeiro. */
function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderRow(row: DigestRow): string {
  const color = SEMAFORO_COLOR[row.trafficLightStatus];
  const label = SEMAFORO_LABEL[row.trafficLightStatus];
  const achievement = row.achievementPercentage === null ? "—" : percent.format(row.achievementPercentage);
  return `
    <tr>
      <td style="border:1px solid #e5e5e5;padding:8px;">${esc(row.branchName)}</td>
      <td style="border:1px solid #e5e5e5;padding:8px;">${currency.format(row.weeklyTarget)}</td>
      <td style="border:1px solid #e5e5e5;padding:8px;">${currency.format(row.realizedAmount)}</td>
      <td style="border:1px solid #e5e5e5;padding:8px;">${achievement}</td>
      <td style="border:1px solid #e5e5e5;padding:8px;">${currency.format(row.openPipeline)}</td>
      <td style="border:1px solid #e5e5e5;padding:8px;color:${color};">${label}</td>
    </tr>`;
}

function renderDecision(decision: DigestDecision): string {
  const branch = decision.branchName ? esc(decision.branchName) : "Consolidada";
  const responsible = decision.responsibleName ? esc(decision.responsibleName) : "—";
  const nextStep = decision.nextStep ? esc(decision.nextStep) : "—";
  const dueDate = decision.dueDate ? formatDateBR(decision.dueDate) : "—";
  const statusLabel = esc(STATUS_LABEL[decision.status] ?? decision.status);
  return `
    <tr>
      <td style="border:1px solid #e5e5e5;padding:8px;">${esc(decision.decision)}</td>
      <td style="border:1px solid #e5e5e5;padding:8px;">${branch}</td>
      <td style="border:1px solid #e5e5e5;padding:8px;">${responsible}</td>
      <td style="border:1px solid #e5e5e5;padding:8px;">${nextStep}</td>
      <td style="border:1px solid #e5e5e5;padding:8px;">${dueDate}</td>
      <td style="border:1px solid #e5e5e5;padding:8px;">${statusLabel}</td>
    </tr>`;
}

export function renderWeeklyDigestEmail(input: {
  week: string;
  weekEnd: string;
  rows: DigestRow[];
  decisions: DigestDecision[];
}): { subject: string; html: string } {
  const subject = "Resumo Semanal — Grupo RTX (semana de " + formatDateBR(input.week) + ")";

  const decisionsSection =
    input.decisions.length > 0
      ? `
    <h2 style="color:#1b1b1b;font-size:16px;margin:24px 0 8px;">Decisões da semana</h2>
    <table style="border-collapse:collapse;width:100%;">
      <thead>
        <tr style="background:#f7f7f7;">
          <th style="border:1px solid #e5e5e5;padding:8px;text-align:left;">Decisão</th>
          <th style="border:1px solid #e5e5e5;padding:8px;text-align:left;">Praça</th>
          <th style="border:1px solid #e5e5e5;padding:8px;text-align:left;">Responsável</th>
          <th style="border:1px solid #e5e5e5;padding:8px;text-align:left;">Próximo passo</th>
          <th style="border:1px solid #e5e5e5;padding:8px;text-align:left;">Prazo</th>
          <th style="border:1px solid #e5e5e5;padding:8px;text-align:left;">Status</th>
        </tr>
      </thead>
      <tbody>${input.decisions.map(renderDecision).join("")}
      </tbody>
    </table>`
      : "";

  const html = `
<div style="font-family:Arial,Helvetica,sans-serif;color:#1b1b1b;max-width:720px;margin:0 auto;">
  <div style="background:#f7f7f7;padding:16px;">
    <h1 style="color:#3780B7;font-size:20px;margin:0 0 8px;">Grupo RTX — Resumo Semanal</h1>
    <p style="margin:0;">Semana de ${formatDateBR(input.week)} a ${formatDateBR(input.weekEnd)}</p>
  </div>
  <table style="border-collapse:collapse;width:100%;margin-top:16px;">
    <thead>
      <tr style="background:#f7f7f7;">
        <th style="border:1px solid #e5e5e5;padding:8px;text-align:left;">Praça</th>
        <th style="border:1px solid #e5e5e5;padding:8px;text-align:left;">Meta semana</th>
        <th style="border:1px solid #e5e5e5;padding:8px;text-align:left;">Realizado</th>
        <th style="border:1px solid #e5e5e5;padding:8px;text-align:left;">Ating. mês</th>
        <th style="border:1px solid #e5e5e5;padding:8px;text-align:left;">Pipeline aberto</th>
        <th style="border:1px solid #e5e5e5;padding:8px;text-align:left;">Semáforo</th>
      </tr>
    </thead>
    <tbody>${input.rows.map(renderRow).join("")}
    </tbody>
  </table>${decisionsSection}
</div>`;

  return { subject, html };
}
