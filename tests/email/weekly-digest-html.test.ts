import { describe, it, expect } from "vitest";
import { renderWeeklyDigestEmail } from "@/lib/email/weekly-digest-html";

const base = {
  week: "2026-07-13",
  weekEnd: "2026-07-19",
  rows: [
    { branchName: "Curitiba", weeklyTarget: 225806.45, realizedAmount: 0, achievementPercentage: 2.4474, openPipeline: 0, trafficLightStatus: "yellow" as const },
  ],
  decisions: [
    { decision: "Contratar assessor", branchName: "Curitiba", responsibleName: "Ana", nextStep: "Abrir vaga", dueDate: "2026-07-20", status: "open" },
  ],
};

describe("renderWeeklyDigestEmail", () => {
  it("subject traz a data da semana em pt-BR", () => {
    expect(renderWeeklyDigestEmail(base).subject).toContain("13/07/2026");
  });
  it("html contém praça, valor BRL e rótulo de semáforo", () => {
    const { html } = renderWeeklyDigestEmail(base);
    expect(html).toContain("Curitiba");
    expect(html).toMatch(/225\.806,45/);
    expect(html).toContain("Atenção"); // yellow
  });
  it("html contém a seção de decisões", () => {
    const { html } = renderWeeklyDigestEmail(base);
    expect(html).toContain("Decisões da semana");
    expect(html).toContain("Contratar assessor");
    expect(html).toContain("Ana");
  });
  it("sem decisões ainda renderiza a tabela de números", () => {
    const { html } = renderWeeklyDigestEmail({ ...base, decisions: [] });
    expect(html).toContain("Curitiba");
    expect(html).not.toContain("undefined");
  });
  it("achievement null vira travessão", () => {
    const { html } = renderWeeklyDigestEmail({ ...base, rows: [{ ...base.rows[0], achievementPercentage: null }] });
    expect(html).toContain("—");
  });
});
