export type OppLike = {
  potentialValue: number;
  stage: string;
  status: string;
  branchId: string;
  executiveId: string | null;
  advisorId: string | null;
};

export function isOpen(opp: OppLike): boolean {
  return opp.status === "open";
}

export function pipelineAberto(opps: OppLike[]): number {
  return opps.filter(isOpen).reduce((sum, o) => sum + o.potentialValue, 0);
}

export function weightedPipeline(
  opps: OppLike[],
  probByStage: Record<string, number>,
): number {
  return opps
    .filter(isOpen)
    .reduce((sum, o) => sum + o.potentialValue * (probByStage[o.stage] ?? 0), 0);
}

export function coverage(pipelineAbertoValue: number, metaRestante: number): number | null {
  return metaRestante <= 0 ? null : pipelineAbertoValue / metaRestante;
}

export function forecast(opps: OppLike[], probByStage: Record<string, number>): number {
  return weightedPipeline(opps, probByStage);
}
