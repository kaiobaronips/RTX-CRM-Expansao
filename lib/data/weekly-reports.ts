import type { Sql } from "postgres";
import { weeklyTarget, belowWeeklyStreak } from "@/lib/formulas/weekly";
import {
  realizedAccumulated,
  expectedAccumulated,
  attainmentPct,
  metaRestante,
  type ContribAttr,
} from "@/lib/formulas/metas";
import { pipelineAberto, weightedPipeline, coverage, type OppLike } from "@/lib/formulas/forecast";
import { computeSemaforo } from "@/lib/data/semaforo-status";
import { STAGE_ORDER, stageProbability } from "@/lib/formulas/pipeline";

export type GenerateWeeklyReportsInput = {
  weekStart: string; // 'YYYY-MM-DD' estrito
  weekEnd: string; // 'YYYY-MM-DD' estrito
  actorId: string | null;
};

export type GenerateWeeklyReportsResult = {
  weekStart: string;
  weekEnd: string;
  generated: number;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Gera o one-pager semanal (`weekly_reports`) de cada praça `active`, numa
 * única transação tudo-ou-nada: recalcula meta semanal (pró-rata), captação
 * realizada, atingimento do mês, pipeline (aberto/ponderado/cobertura),
 * contagens da semana e o semáforo (com piso de 2 ciclos abaixo da meta
 * semanal), e faz UPSERT idempotente preservando `notes`. Caminho
 * privilegiado — chamado só após `requireRole(["admin","direction"])` na
 * camada de ação; audita com `actorId` dentro da própria tx.
 */
export async function generateWeeklyReports(
  db: Sql,
  input: GenerateWeeklyReportsInput,
): Promise<GenerateWeeklyReportsResult> {
  if (!DATE_RE.test(input.weekStart) || !DATE_RE.test(input.weekEnd)) {
    throw new Error("weekStart/weekEnd inválidos, use o formato YYYY-MM-DD");
  }

  const [y, m, d] = input.weekEnd.split("-").map(Number);
  const refDate = new Date(y, m - 1, d);
  const mesKey = input.weekStart.slice(0, 7);

  return db.begin(async (tx) => {
    // probByStage: defaults do catálogo de etapas, sobrepostos pelo que estiver
    // configurado em stage_probabilities (mesmo uso das telas de pipeline).
    const defaults = Object.fromEntries(
      STAGE_ORDER.map((s) => [s, stageProbability(s)]),
    ) as Record<string, number>;
    const probRows = await tx`select stage, probability from public.stage_probabilities`;
    const probByStage: Record<string, number> = { ...defaults };
    for (const r of probRows) probByStage[r.stage] = Number(r.probability);

    const branches = await tx`select id, executive_id from public.branches where status = 'active'`;

    let generated = 0;

    for (const b of branches) {
      const goalRows = await tx`
        select period_start::text as period_start, target_amount
        from public.goals
        where branch_id = ${b.id} and period_type = 'month'`;
      const monthlyTargets = goalRows.map((g) => ({
        periodStart: g.period_start as string,
        targetAmount: Number(g.target_amount),
      }));

      const weekly_target = weeklyTarget(monthlyTargets, input.weekStart, input.weekEnd);

      const [{ s: realizedRaw }] = await tx`
        select coalesce(sum(amount), 0) as s
        from public.capital_contributions
        where branch_id = ${b.id} and status = 'confirmed'
          and contribution_date >= ${input.weekStart} and contribution_date <= ${input.weekEnd}`;
      const realized_amount = Number(realizedRaw);

      const monthly_goal =
        monthlyTargets.find((t) => t.periodStart.slice(0, 7) === mesKey)?.targetAmount ?? 0;

      const contribRows = await tx`
        select amount, contribution_date::text as contribution_date, branch_id, executive_id, advisor_id
        from public.capital_contributions
        where branch_id = ${b.id} and status = 'confirmed'`;
      const contribs: ContribAttr[] = contribRows.map((c) => ({
        amount: Number(c.amount),
        contributionDate: c.contribution_date as string,
        branchId: c.branch_id,
        executiveId: c.executive_id,
        advisorId: c.advisor_id,
      }));

      const expected = expectedAccumulated(monthlyTargets, refDate);
      const realizedMes = realizedAccumulated(contribs, mesKey, mesKey);
      const achievement_percentage = attainmentPct(realizedMes, expected);

      const oppRows = await tx`
        select stage, potential_value, probability, status
        from public.opportunities
        where branch_id = ${b.id}`;
      const opps: OppLike[] = oppRows.map((o) => ({
        stage: o.stage,
        potentialValue: Number(o.potential_value),
        probability: Number(o.probability),
        status: o.status,
        branchId: b.id,
        executiveId: null,
        advisorId: null,
      }));

      const open_pipeline = pipelineAberto(opps);
      const weighted_pipeline = weightedPipeline(opps, probByStage);
      const pipeline_coverage = coverage(open_pipeline, metaRestante(expected, realizedMes));

      const [{ n: qualified_leads }] = await tx`
        select count(*)::int as n
        from public.leads
        where branch_id = ${b.id} and funnel_stage = 'qualified'
          and created_at::date >= ${input.weekStart} and created_at::date <= ${input.weekEnd}`;

      const [{ n: meetings_done }] = await tx`
        select count(*)::int as n
        from public.meetings m
        where m.status = 'done'
          and m.scheduled_at::date >= ${input.weekStart} and m.scheduled_at::date <= ${input.weekEnd}
          and (
            exists (select 1 from public.leads l where l.id = m.lead_id and l.branch_id = ${b.id})
            or exists (select 1 from public.opportunities o where o.id = m.opportunity_id and o.branch_id = ${b.id})
          )`;

      const [{ n: contributions_done }] = await tx`
        select count(*)::int as n
        from public.capital_contributions
        where branch_id = ${b.id} and status = 'confirmed'
          and contribution_date >= ${input.weekStart} and contribution_date <= ${input.weekEnd}`;

      const below_weekly_meta = realized_amount < weekly_target;

      const priorRows = await tx`
        select week_start::text as week_start, below_weekly_meta
        from public.weekly_reports
        where branch_id = ${b.id} and week_start < ${input.weekStart}
        order by week_start desc limit 6`;
      const streakInput = [
        { weekStart: input.weekStart, belowWeeklyMeta: below_weekly_meta },
        ...priorRows.map((r) => ({
          weekStart: r.week_start as string,
          belowWeeklyMeta: r.below_weekly_meta as boolean,
        })),
      ];
      const weeklyBelowStreak = belowWeeklyStreak(streakInput);

      const { status: traffic_light_status } = computeSemaforo({
        monthlyTargets,
        contribs,
        opps,
        ref: refDate,
        weeklyBelowStreak,
      });

      await tx`
        insert into public.weekly_reports
          (branch_id, executive_id, week_start, week_end, monthly_goal, weekly_target, realized_amount,
           achievement_percentage, open_pipeline, weighted_pipeline, pipeline_coverage,
           qualified_leads, meetings_done, contributions_done, below_weekly_meta, traffic_light_status)
        values
          (${b.id}, ${b.executive_id}, ${input.weekStart}, ${input.weekEnd}, ${monthly_goal}, ${weekly_target}, ${realized_amount},
           ${achievement_percentage}, ${open_pipeline}, ${weighted_pipeline}, ${pipeline_coverage},
           ${qualified_leads}, ${meetings_done}, ${contributions_done}, ${below_weekly_meta}, ${traffic_light_status})
        on conflict (branch_id, week_start) do update set
          executive_id = excluded.executive_id, week_end = excluded.week_end, monthly_goal = excluded.monthly_goal,
          weekly_target = excluded.weekly_target, realized_amount = excluded.realized_amount,
          achievement_percentage = excluded.achievement_percentage, open_pipeline = excluded.open_pipeline,
          weighted_pipeline = excluded.weighted_pipeline, pipeline_coverage = excluded.pipeline_coverage,
          qualified_leads = excluded.qualified_leads, meetings_done = excluded.meetings_done,
          contributions_done = excluded.contributions_done, below_weekly_meta = excluded.below_weekly_meta,
          traffic_light_status = excluded.traffic_light_status, updated_at = now()`;
      generated += 1;
    }

    await tx`
      insert into public.audit_logs (user_id, resource, resource_id, action, new_value)
      values (
        ${input.actorId}, 'weekly_reports', null, 'generate',
        ${tx.json({ week_start: input.weekStart, generated })}
      )`;

    return { weekStart: input.weekStart, weekEnd: input.weekEnd, generated };
  });
}
