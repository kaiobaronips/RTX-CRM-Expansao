import {
  realizedAccumulated,
  expectedAccumulated,
  attainmentPct,
  metaRestante,
  type ContribAttr,
} from "@/lib/formulas/metas";
import { pipelineAberto, coverage, type OppLike } from "@/lib/formulas/forecast";
import { semaforo, worstOf, type Semaforo } from "@/lib/formulas/semaforo";

/** Escopo de uma dimensão (praça/executivo/assessor) — documental, os fetches já filtram por ele. */
export type DimensionScope = { branchId?: string; executiveId?: string; advisorId?: string };

export type ComputeSemaforoInput = {
  /** Metas mensais já filtradas para a dimensão (goals rows: exec/adv/praça). */
  monthlyTargets: { periodStart: string; targetAmount: number }[];
  /** Aportes já filtrados para a dimensão. */
  contribs: ContribAttr[];
  /** Oportunidades ABERTAS já filtradas para a dimensão (pode conter fechadas — `pipelineAberto` filtra). */
  opps: OppLike[];
  ref: Date;
  /** Nº de ciclos semanais consecutivos abaixo da meta semanal (opcional). >= 2 aplica piso amarelo. */
  weeklyBelowStreak?: number;
};

export type ComputeSemaforoResult = {
  status: Semaforo;
  attainmentPct: number | null;
  coverage: number | null;
  metaRestanteValue: number;
};

/**
 * Núcleo puro (sem I/O) reusado pelas 4 telas com semáforo: dashboard
 * ("Alertas Críticos"), header da praça, coluna Semáforo de executivos e de
 * assessores. Quem chama já fez o fetch e o filtro por escopo (branch/exec/
 * assessor) — esta função só agrega os números.
 *
 * Escolha de janela (documentada conforme pedido): `realized` e o alvo usado
 * para `metaRestante` usam a MESMA janela — o intervalo completo coberto por
 * `monthlyTargets` (tipicamente os 24 meses da dimensão), chaveado em
 * `YYYY-MM`. `expected` é o acumulado pró-rata linear até `ref`
 * (`expectedAccumulated` já ignora meses futuros). Para `metaRestante` usamos
 * o alvo ESPERADO acumulado até hoje (não o alvo total de 24m) como
 * denominador — assim `coverage` (pipeline aberto / meta restante) compara o
 * pipeline contra o que já deveria ter sido captado pelo ritmo, e não contra
 * uma meta de 2 anos ainda distante.
 */
export function computeSemaforo(input: ComputeSemaforoInput): ComputeSemaforoResult {
  const { monthlyTargets, contribs, opps, ref } = input;
  const pipeline = pipelineAberto(opps);
  const streakStatus: Semaforo = (input.weeklyBelowStreak ?? 0) >= 2 ? "yellow" : "green";

  if (monthlyTargets.length === 0) {
    // Sem metas definidas para a dimensão: sem denominador, não há ritmo a medir.
    const cov = coverage(pipeline, 0);
    return {
      status: worstOf(semaforo(null, cov, 0), streakStatus),
      attainmentPct: null,
      coverage: cov,
      metaRestanteValue: 0,
    };
  }

  const sorted = [...monthlyTargets].sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  const startKey = sorted[0].periodStart.slice(0, 7);
  const endKey = sorted[sorted.length - 1].periodStart.slice(0, 7);

  const expected = expectedAccumulated(sorted, ref);
  const realized = realizedAccumulated(contribs, startKey, endKey);
  const pct = attainmentPct(realized, expected);
  const metaRestanteValue = metaRestante(expected, realized);
  const cov = coverage(pipeline, metaRestanteValue);
  const status = semaforo(pct, cov, metaRestanteValue);
  const finalStatus = worstOf(status, streakStatus);

  return { status: finalStatus, attainmentPct: pct, coverage: cov, metaRestanteValue };
}
