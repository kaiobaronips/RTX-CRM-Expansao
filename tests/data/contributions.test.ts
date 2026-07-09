import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { registerContribution } from "@/lib/data/contributions";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

let actorId: string;
let branchId: string;
let goalId: string;
let leadId: string;
let opportunityId: string;
let executiveId: string;
let advisorId: string;

beforeAll(async () => {
  // ator real para auditoria
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'contrib-actor@rtx.test') returning id`;
  actorId = au.id;
  const [role] = await sql`select id from public.roles where name='admin'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${actorId},'Actor','contrib-actor@rtx.test',${role.id})`;

  const [branch] = await sql`
    insert into public.branches (name, state, tier, status, start_date)
    values ('Praça Contrib Teste', 'PR', 'A', 'active', '2026-01-01')
    returning id`;
  branchId = branch.id;

  const [goal] = await sql`
    insert into public.goals (branch_id, period_type, period_start, period_end, target_amount, realized_amount)
    values (${branchId}, 'month', '2026-09-01', '2026-09-30', 100000, 0)
    returning id`;
  goalId = goal.id;

  const [lead] = await sql`
    insert into public.leads (full_name, branch_id, funnel_stage, lead_status)
    values ('Fulano de Tal', ${branchId}, 'proposal_sent', 'proposal_sent')
    returning id`;
  leadId = lead.id;

  const [opportunity] = await sql`
    insert into public.opportunities (lead_id, branch_id, stage, potential_value, probability, status)
    values (${leadId}, ${branchId}, 'proposal_sent', 50000, 0.6, 'open')
    returning id`;
  opportunityId = opportunity.id;

  const [executive] = await sql`
    insert into public.executives (branch_id, name)
    values (${branchId}, 'Executivo Contrib Teste')
    returning id`;
  executiveId = executive.id;

  const [advisor] = await sql`
    insert into public.advisors (branch_id, name)
    values (${branchId}, 'Assessor Contrib Teste')
    returning id`;
  advisorId = advisor.id;
});

afterAll(async () => {
  await sql`delete from public.capital_contributions where branch_id = ${branchId}`;
  await sql`delete from public.investors where branch_id = ${branchId}`;
  await sql`delete from public.opportunities where branch_id = ${branchId}`;
  await sql`delete from public.leads where branch_id = ${branchId}`;
  await sql`delete from public.goals where branch_id = ${branchId}`;
  await sql`delete from public.advisors where branch_id = ${branchId}`;
  await sql`delete from public.executives where branch_id = ${branchId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from auth.users where id = ${actorId}`;
  await sql.end();
});

describe("registerContribution", () => {
  it("happy path via lead+opportunity: cria investor, contribution, soma goal, marca won/integralized, audita", async () => {
    const res = await registerContribution(sql, {
      leadId,
      opportunityId,
      branchId,
      amount: 50000,
      contributionDate: "2026-09-15",
      actorId,
    });

    expect(res.goalUpdated).toBe(true);
    expect(res.investorId).toBeTruthy();
    expect(res.contributionId).toBeTruthy();

    const [investor] = await sql`select * from public.investors where id = ${res.investorId}`;
    expect(investor.full_name).toBe("Fulano de Tal");
    expect(Number(investor.invested_amount)).toBe(50000);
    expect(Number(investor.current_balance)).toBe(50000);

    const [contribution] = await sql`select * from public.capital_contributions where id = ${res.contributionId}`;
    expect(Number(contribution.amount)).toBe(50000);
    expect(contribution.status).toBe("confirmed");

    const [goal] = await sql`select realized_amount from public.goals where id = ${goalId}`;
    expect(Number(goal.realized_amount)).toBe(50000);

    const [opportunity] = await sql`select stage, status, probability from public.opportunities where id = ${opportunityId}`;
    expect(opportunity.stage).toBe("closed_won");
    expect(opportunity.status).toBe("won");
    expect(Number(opportunity.probability)).toBe(1);

    const [lead] = await sql`select lead_status, funnel_stage from public.leads where id = ${leadId}`;
    expect(lead.lead_status).toBe("integralized");
    expect(lead.funnel_stage).toBe("closed_won");

    const [audit] = await sql`
      select * from public.audit_logs
      where resource = 'capital_contributions' and resource_id = ${res.contributionId}`;
    expect(audit.action).toBe("create");
    expect(audit.user_id).toBe(actorId);
    expect(audit.new_value.investor_id).toBe(res.investorId);
    expect(audit.new_value.branch_id).toBe(branchId);
    expect(Number(audit.new_value.amount)).toBe(50000);
    expect(audit.new_value.goal_updated).toBe(true);
  });

  it("segundo aporte no mesmo investor: saldo acumula e goal soma de novo", async () => {
    const [investor] = await sql`select id from public.investors where branch_id = ${branchId} limit 1`;

    const res = await registerContribution(sql, {
      investorId: investor.id,
      branchId,
      amount: 10000,
      contributionDate: "2026-09-20",
      actorId,
    });

    expect(res.goalUpdated).toBe(true);

    const [updatedInvestor] = await sql`select invested_amount, current_balance from public.investors where id = ${investor.id}`;
    expect(Number(updatedInvestor.invested_amount)).toBe(60000);
    expect(Number(updatedInvestor.current_balance)).toBe(60000);

    const [goal] = await sql`select realized_amount from public.goals where id = ${goalId}`;
    expect(Number(goal.realized_amount)).toBe(60000);
  });

  it("aporte em mês sem goal: sucesso com goalUpdated false, outros goals intactos", async () => {
    const [investor] = await sql`select id from public.investors where branch_id = ${branchId} limit 1`;
    const [goalBefore] = await sql`select realized_amount from public.goals where id = ${goalId}`;

    const res = await registerContribution(sql, {
      investorId: investor.id,
      branchId,
      amount: 5000,
      contributionDate: "2030-01-15",
      actorId,
    });

    expect(res.goalUpdated).toBe(false);

    const [goalAfter] = await sql`select realized_amount from public.goals where id = ${goalId}`;
    expect(Number(goalAfter.realized_amount)).toBe(Number(goalBefore.realized_amount));
  });

  it("amount <= 0 rejeita e não persiste nada", async () => {
    const [{ count: contribBefore }] = await sql`select count(*)::int as count from public.capital_contributions where branch_id = ${branchId}`;
    const [{ count: investorBefore }] = await sql`select count(*)::int as count from public.investors where branch_id = ${branchId}`;

    await expect(registerContribution(sql, {
      fullName: "Ninguem",
      branchId,
      amount: 0,
      contributionDate: "2026-09-15",
      actorId,
    })).rejects.toThrow(/amount/);

    const [{ count: contribAfter }] = await sql`select count(*)::int as count from public.capital_contributions where branch_id = ${branchId}`;
    const [{ count: investorAfter }] = await sql`select count(*)::int as count from public.investors where branch_id = ${branchId}`;
    expect(contribAfter).toBe(contribBefore);
    expect(investorAfter).toBe(investorBefore);
  });

  it("contributionDate inválida rejeita", async () => {
    await expect(registerContribution(sql, {
      fullName: "Ninguem",
      branchId,
      amount: 1000,
      contributionDate: "15/09/2026",
      actorId,
    })).rejects.toThrow(/data/);
  });

  it("rollback: opportunityId inexistente rejeita e nada novo é persistido", async () => {
    const [{ count: contribBefore }] = await sql`select count(*)::int as count from public.capital_contributions where branch_id = ${branchId}`;
    const [{ count: investorBefore }] = await sql`select count(*)::int as count from public.investors where branch_id = ${branchId}`;

    await expect(registerContribution(sql, {
      fullName: "Fantasma",
      opportunityId: "00000000-0000-0000-0000-000000000000",
      branchId,
      amount: 1000,
      contributionDate: "2026-09-15",
      actorId,
    })).rejects.toThrow();

    const [{ count: contribAfter }] = await sql`select count(*)::int as count from public.capital_contributions where branch_id = ${branchId}`;
    const [{ count: investorAfter }] = await sql`select count(*)::int as count from public.investors where branch_id = ${branchId}`;
    expect(contribAfter).toBe(contribBefore);
    expect(investorAfter).toBe(investorBefore);
  });

  it("registra com executiveId e advisorId: persiste as duas colunas na contribution", async () => {
    const res = await registerContribution(sql, {
      fullName: "Atribuído Executivo Assessor",
      branchId,
      amount: 1000,
      contributionDate: "2026-09-16",
      actorId,
      executiveId,
      advisorId,
    });

    const [contribution] = await sql`
      select executive_id, advisor_id from public.capital_contributions where id = ${res.contributionId}`;
    expect(contribution.executive_id).toBe(executiveId);
    expect(contribution.advisor_id).toBe(advisorId);
  });

  it("omitindo executiveId/advisorId: grava NULL nas duas colunas", async () => {
    const res = await registerContribution(sql, {
      fullName: "Sem Atribuição",
      branchId,
      amount: 1000,
      contributionDate: "2026-09-17",
      actorId,
    });

    const [contribution] = await sql`
      select executive_id, advisor_id from public.capital_contributions where id = ${res.contributionId}`;
    expect(contribution.executive_id).toBeNull();
    expect(contribution.advisor_id).toBeNull();
  });

  it("auditoria new_value inclui executive_id/advisor_id", async () => {
    const res = await registerContribution(sql, {
      fullName: "Atribuído Auditoria",
      branchId,
      amount: 1000,
      contributionDate: "2026-09-18",
      actorId,
      executiveId,
      advisorId,
    });

    const [audit] = await sql`
      select new_value from public.audit_logs
      where resource = 'capital_contributions' and resource_id = ${res.contributionId}`;
    expect(audit.new_value.executive_id).toBe(executiveId);
    expect(audit.new_value.advisor_id).toBe(advisorId);
  });
});
