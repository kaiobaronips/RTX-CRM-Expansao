import type { Sql } from "postgres";
import { buildMonthlyGoalRows } from "@/lib/formulas/goals";

export type UpsertDimensionGoalsInput = {
  branchId: string;
  executiveId?: string | null;
  advisorId?: string | null;
  startDate: string; // YYYY-MM-DD
  monthlyTargets: number[]; // deve ter 24 posições
  actorId: string | null; // profiles.id de quem executou a ação (auditoria)
};

/**
 * Escreve as 24 metas mensais de UMA dimensão (praça: exec/adv null; executivo:
 * executive_id set; assessor: advisor_id set) numa tx tudo-ou-nada: apaga só as
 * linhas `month` daquela dimensão exata dentro da janela de 24 meses e reinsere
 * — mantém idempotência (reescrever não duplica) e isolamento entre dimensões
 * (apagar metas de executivo não toca nas metas de praça/assessor da mesma
 * praça/janela, pois o filtro usa `is not distinct from` nas duas colunas).
 */
export async function upsertDimensionGoals(
  db: Sql,
  input: UpsertDimensionGoalsInput,
): Promise<{ goalsCreated: number }> {
  if (input.monthlyTargets.length !== 24) {
    throw new Error("monthlyTargets deve ter exatamente 24 posições");
  }
  const executiveId = input.executiveId ?? null;
  const advisorId = input.advisorId ?? null;
  if (executiveId && advisorId) {
    throw new Error("Dimensão ambígua: informe executiveId OU advisorId, não os dois");
  }

  const rows = buildMonthlyGoalRows(input.startDate, input.monthlyTargets);
  const windowStart = rows[0].periodStart;
  const windowEnd = rows[rows.length - 1].periodEnd;

  return db.begin(async (tx) => {
    await tx`
      delete from public.goals
      where branch_id = ${input.branchId}
        and period_type = 'month'
        and period_start >= ${windowStart}
        and period_start <= ${windowEnd}
        and executive_id is not distinct from ${executiveId}
        and advisor_id is not distinct from ${advisorId}`;

    for (const g of rows) {
      await tx`
        insert into public.goals (branch_id, executive_id, advisor_id, period_type, period_start, period_end, target_amount)
        values (${input.branchId}, ${executiveId}, ${advisorId}, ${g.periodType}, ${g.periodStart}, ${g.periodEnd}, ${g.targetAmount})`;
    }

    await tx`
      insert into public.audit_logs (user_id, resource, resource_id, action, new_value)
      values (${input.actorId}, 'goals', ${input.branchId}, 'upsert_dimension', ${tx.json({
        branch_id: input.branchId,
        executive_id: executiveId,
        advisor_id: advisorId,
        start_date: input.startDate,
        monthly_targets: input.monthlyTargets,
      })})`;

    return { goalsCreated: rows.length };
  });
}
