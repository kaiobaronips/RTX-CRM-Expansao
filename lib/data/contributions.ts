import type { Sql } from "postgres";

export type RegisterContributionInput = {
  investorId?: string | null; // aporte em cotista existente
  leadId?: string | null; // OU novo cotista vindo de um lead
  opportunityId?: string | null; // se veio de oportunidade: marcar won + lead integralized
  branchId: string;
  productId?: string | null;
  fullName?: string | null; // obrigatório quando cria investor novo sem lead
  documentNumber?: string | null;
  amount: number; // > 0 (validado antes da tx)
  contributionDate: string; // YYYY-MM-DD estrito (validado antes da tx)
  actorId: string | null;
  executiveId?: string | null; // atribuição p/ metas/semáforo por executivo
  advisorId?: string | null; // atribuição p/ metas/semáforo por assessor
};

export type RegisterContributionResult = {
  investorId: string;
  contributionId: string;
  goalUpdated: boolean; // false se a praça não tem goal 'month' cobrindo o mês do aporte
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function registerContribution(
  db: Sql,
  input: RegisterContributionInput,
): Promise<RegisterContributionResult> {
  if (!(input.amount > 0)) {
    throw new Error("amount deve ser maior que zero");
  }
  if (!DATE_RE.test(input.contributionDate)) {
    throw new Error("data do aporte inválida, use o formato YYYY-MM-DD");
  }
  if (!input.investorId && !input.leadId && !input.fullName) {
    throw new Error("é necessário informar investorId, leadId ou fullName");
  }

  return db.begin(async (tx) => {
    let investorId: string;
    let productId: string | null = input.productId ?? null;

    if (input.investorId) {
      const [investor] = await tx`
        select id from public.investors
        where id = ${input.investorId} and branch_id = ${input.branchId}`;
      if (!investor) {
        throw new Error("investor não encontrado nesta praça");
      }
      investorId = investor.id;
    } else {
      let fullName = input.fullName ?? null;
      let documentNumber = input.documentNumber ?? null;
      const leadId = input.leadId ?? null;

      if (input.leadId) {
        const [lead] = await tx`
          select full_name, document_number, product_id from public.leads
          where id = ${input.leadId} and branch_id = ${input.branchId}`;
        if (!lead) {
          throw new Error("lead não encontrado nesta praça");
        }
        fullName = lead.full_name;
        documentNumber = lead.document_number;
        productId = lead.product_id ?? productId;
      }

      if (!fullName) {
        throw new Error("fullName é obrigatório para criar cotista sem lead");
      }

      const [investor] = await tx`
        insert into public.investors
          (lead_id, branch_id, product_id, full_name, document_number, entry_date, invested_amount, current_balance, status)
        values
          (${leadId}, ${input.branchId}, ${productId}, ${fullName}, ${documentNumber}, ${input.contributionDate}, 0, 0, 'active')
        returning id`;
      investorId = investor.id;
    }

    const [contribution] = await tx`
      insert into public.capital_contributions
        (investor_id, branch_id, product_id, amount, contribution_date, status, executive_id, advisor_id)
      values
        (${investorId}, ${input.branchId}, ${productId}, ${input.amount}, ${input.contributionDate}, 'confirmed', ${input.executiveId ?? null}, ${input.advisorId ?? null})
      returning id`;

    await tx`
      update public.investors
      set invested_amount = invested_amount + ${input.amount},
          current_balance = current_balance + ${input.amount},
          updated_at = now()
      where id = ${investorId}`;

    const monthStart = `${input.contributionDate.slice(0, 7)}-01`;
    const updatedGoals = await tx`
      update public.goals
      set realized_amount = realized_amount + ${input.amount},
          updated_at = now()
      where branch_id = ${input.branchId}
        and period_type = 'month'
        and period_start = ${monthStart}
        and executive_id is null
        and advisor_id is null
      returning id`;
    const goalUpdated = updatedGoals.length > 0;

    if (input.opportunityId) {
      const [opportunity] = await tx`
        select id, lead_id from public.opportunities
        where id = ${input.opportunityId} and branch_id = ${input.branchId}`;
      if (!opportunity) {
        throw new Error("opportunity não encontrada nesta praça");
      }
      await tx`
        update public.opportunities
        set stage = 'closed_won', status = 'won', probability = 1, updated_at = now()
        where id = ${opportunity.id}`;
      if (opportunity.lead_id) {
        await tx`
          update public.leads
          set lead_status = 'integralized', funnel_stage = 'closed_won', updated_at = now()
          where id = ${opportunity.lead_id}`;
      }
    }

    await tx`
      insert into public.audit_logs (user_id, resource, resource_id, action, new_value)
      values (
        ${input.actorId}, 'capital_contributions', ${contribution.id}, 'create',
        ${tx.json({
          investor_id: investorId,
          branch_id: input.branchId,
          amount: input.amount,
          contribution_date: input.contributionDate,
          goal_updated: goalUpdated,
          executive_id: input.executiveId ?? null,
          advisor_id: input.advisorId ?? null,
        })}
      )`;

    return { investorId, contributionId: contribution.id, goalUpdated };
  });
}
