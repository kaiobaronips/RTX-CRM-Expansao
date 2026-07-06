import { describe, it, expect } from "vitest";
import { STAGE_ORDER, stageProbability } from "@/lib/formulas/pipeline";

describe("STAGE_ORDER", () => {
  it("segue a ordem do funil com closed_lost por último", () => {
    expect(STAGE_ORDER).toEqual([
      "lead_generated",
      "qualified",
      "meeting_done",
      "proposal_sent",
      "closed_won",
      "closed_lost",
    ]);
  });
});

describe("stageProbability", () => {
  it("retorna a probabilidade default de cada etapa", () => {
    expect(stageProbability("lead_generated")).toBe(0.05);
    expect(stageProbability("qualified")).toBe(0.15);
    expect(stageProbability("meeting_done")).toBe(0.30);
    expect(stageProbability("proposal_sent")).toBe(0.60);
    expect(stageProbability("closed_won")).toBe(1);
    expect(stageProbability("closed_lost")).toBe(0);
  });
});
