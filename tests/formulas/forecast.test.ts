import { describe, it, expect } from "vitest";
import {
  isOpen,
  pipelineAberto,
  weightedPipeline,
  coverage,
  forecast,
} from "@/lib/formulas/forecast";
import type { OppLike } from "@/lib/formulas/forecast";

describe("isOpen", () => {
  it("true apenas para status === 'open'", () => {
    expect(isOpen({ potentialValue: 1, stage: "lead_generated", status: "open", branchId: "b1", executiveId: null, advisorId: null })).toBe(true);
    expect(isOpen({ potentialValue: 1, stage: "closed_won", status: "won", branchId: "b1", executiveId: null, advisorId: null })).toBe(false);
    expect(isOpen({ potentialValue: 1, stage: "closed_lost", status: "lost", branchId: "b1", executiveId: null, advisorId: null })).toBe(false);
  });
});

describe("pipelineAberto", () => {
  it("retorna 0 para array vazio", () => {
    expect(pipelineAberto([])).toBe(0);
  });

  it("soma potentialValue apenas dos abertos", () => {
    const opps: OppLike[] = [
      { potentialValue: 1000, stage: "qualified", status: "open", branchId: "b1", executiveId: null, advisorId: null },
      { potentialValue: 5000, stage: "closed_won", status: "won", branchId: "b1", executiveId: null, advisorId: null },
      { potentialValue: 2000, stage: "meeting_done", status: "open", branchId: "b1", executiveId: null, advisorId: null },
      { potentialValue: 3000, stage: "closed_lost", status: "lost", branchId: "b1", executiveId: null, advisorId: null },
    ];
    expect(pipelineAberto(opps)).toBe(3000);
  });
});

describe("weightedPipeline", () => {
  it("retorna 0 para array vazio", () => {
    expect(weightedPipeline([], {})).toBe(0);
  });

  it("pondera potentialValue por probByStage[stage] apenas dos abertos", () => {
    const opps: OppLike[] = [
      { potentialValue: 1000, stage: "qualified", status: "open", branchId: "b1", executiveId: null, advisorId: null },
      { potentialValue: 2000, stage: "proposal_sent", status: "open", branchId: "b1", executiveId: null, advisorId: null },
      { potentialValue: 9999, stage: "qualified", status: "won", branchId: "b1", executiveId: null, advisorId: null },
    ];
    const probByStage = { qualified: 0.15, proposal_sent: 0.6 };
    expect(weightedPipeline(opps, probByStage)).toBeCloseTo(1000 * 0.15 + 2000 * 0.6, 6);
  });

  it("trata probabilidade ausente para a etapa como 0", () => {
    const opps: OppLike[] = [
      { potentialValue: 1000, stage: "unknown_stage", status: "open", branchId: "b1", executiveId: null, advisorId: null },
    ];
    expect(weightedPipeline(opps, { qualified: 0.15 })).toBe(0);
  });
});

describe("coverage", () => {
  it("retorna null quando metaRestante <= 0 (meta batida ou sem meta)", () => {
    expect(coverage(5000, 0)).toBeNull();
    expect(coverage(5000, -100)).toBeNull();
  });

  it("calcula pipelineAberto / metaRestante quando metaRestante > 0", () => {
    expect(coverage(6000, 2000)).toBe(3);
    expect(coverage(0, 1000)).toBe(0);
  });
});

describe("forecast", () => {
  it("é alias de weightedPipeline (soma ponderada apenas dos abertos)", () => {
    const opps: OppLike[] = [
      { potentialValue: 1000, stage: "qualified", status: "open", branchId: "b1", executiveId: null, advisorId: null },
      { potentialValue: 2000, stage: "proposal_sent", status: "open", branchId: "b1", executiveId: null, advisorId: null },
      { potentialValue: 500, stage: "proposal_sent", status: "lost", branchId: "b1", executiveId: null, advisorId: null },
    ];
    const probByStage = { qualified: 0.15, proposal_sent: 0.6 };
    expect(forecast(opps, probByStage)).toBe(weightedPipeline(opps, probByStage));
    expect(forecast(opps, probByStage)).toBeCloseTo(1000 * 0.15 + 2000 * 0.6, 6);
  });

  it("retorna 0 para array vazio", () => {
    expect(forecast([], {})).toBe(0);
  });
});
