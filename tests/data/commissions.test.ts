import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { advisorCommissionRate, executiveFeeRate, commissionAmount } from "@/lib/formulas/commissions";
import { generateMonthlyCommissions } from "@/lib/data/commissions";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

let actorId: string;
let branchId: string;
let executiveId: string;
let advisorId: string;
let investorId: string;

const PERIOD_START = "2026-09-01";
const MONTH_TARGET = 100000;
const ADVISOR_CAPTATION = 20000; // < meta → atingimento < 1 → alíquota reduzida
const AUM = 500000;

beforeAll(async () => {
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'commissions-actor@rtx.test') returning id`;
  actorId = au.id;
  const [role] = await sql`select id from public.roles where name='admin'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${actorId},'Actor Comissões','commissions-actor@rtx.test',${role.id})`;

  const [branch] = await sql`
    insert into public.branches (name, state, tier, status, start_date)
    values ('Praça Comissões Teste', 'PR', 'A', 'active', '2026-01-01')
    returning id`;
  branchId = branch.id;

  const [executive] = await sql`
    insert into public.executives (branch_id, name)
    values (${branchId}, 'Executivo Comissões Teste')
    returning id`;
  executiveId = executive.id;

  const [advisor] = await sql`
    insert into public.advisors (branch_id, executive_id, name)
    values (${branchId}, ${executiveId}, 'Assessor Comissões Teste')
    returning id`;
  advisorId = advisor.id;

  // meta mensal do assessor (dimensão assessor) e do executivo (dimensão executivo) no período
  await sql`
    insert into public.goals (branch_id, advisor_id, period_type, period_start, period_end, target_amount)
    values (${branchId}, ${advisorId}, 'month', ${PERIOD_START}, '2026-09-30', ${MONTH_TARGET})`;
  await sql`
    insert into public.goals (branch_id, executive_id, period_type, period_start, period_end, target_amount)
    values (${branchId}, ${executiveId}, 'month', ${PERIOD_START}, '2026-09-30', ${MONTH_TARGET})`;

  // investor + captação atribuída ao assessor (e transitivamente ao executivo via advisor)
  const [investor] = await sql`
    insert into public.investors (branch_id, full_name, entry_date, invested_amount, current_balance, status)
    values (${branchId}, 'Cotista Comissões Teste', '2026-09-05', ${ADVISOR_CAPTATION}, ${AUM}, 'active')
    returning id`;
  investorId = investor.id;

  await sql`
    insert into public.capital_contributions (investor_id, branch_id, amount, contribution_date, status, advisor_id)
    values (${investorId}, ${branchId}, ${ADVISOR_CAPTATION}, '2026-09-10', 'confirmed', ${advisorId})`;
});

afterAll(async () => {
  await sql`delete from public.commissions where branch_id = ${branchId}`;
  await sql`delete from public.capital_contributions where branch_id = ${branchId}`;
  await sql`delete from public.investors where branch_id = ${branchId}`;
  await sql`delete from public.goals where branch_id = ${branchId}`;
  await sql`delete from public.advisors where branch_id = ${branchId}`;
  await sql`delete from public.executives where branch_id = ${branchId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from public.audit_logs where resource = 'commissions' and (new_value->>'period_start') = ${PERIOD_START}`;
  await sql`delete from auth.users where id = ${actorId}`;
  await sql.end();
});

describe("generateMonthlyCommissions", () => {
  it("gera uma comissão de assessor (base=captação do mês, alíquota reduzida pois atingimento < 1) e uma de executivo (base=AUM da praça)", async () => {
    const res = await generateMonthlyCommissions(sql, { periodStart: PERIOD_START, actorId });

    // `generated` é uma contagem GLOBAL (a função varre todos os advisors/executivos do banco,
    // por especificação) — sob execução paralela de arquivos de teste, outras suítes podem
    // semear dados concorrentes no mesmo Postgres local. Por isso só afirmamos o piso (as 2
    // linhas desta praça) e validamos o resto via consultas escopadas por branchId.
    expect(res.generated).toBeGreaterThanOrEqual(2);

    const [advisorCommission] = await sql`
      select *, period_end::text as period_end_text from public.commissions
      where branch_id = ${branchId} and advisor_id = ${advisorId} and period_start = ${PERIOD_START}`;
    expect(advisorCommission).toBeTruthy();
    expect(advisorCommission.executive_id).toBeNull();
    expect(Number(advisorCommission.base_amount)).toBe(ADVISOR_CAPTATION);
    const expectedAdvisorRate = advisorCommissionRate(ADVISOR_CAPTATION / MONTH_TARGET);
    expect(Number(advisorCommission.commission_rate)).toBe(expectedAdvisorRate);
    expect(Number(advisorCommission.commission_amount)).toBe(
      commissionAmount(ADVISOR_CAPTATION, expectedAdvisorRate),
    );
    expect(advisorCommission.status).toBe("pending");
    expect(advisorCommission.period_end_text).toBe("2026-09-30");
    expect(advisorCommission.user_id).toBe(actorId);

    const [executiveCommission] = await sql`
      select * from public.commissions where branch_id = ${branchId} and executive_id = ${executiveId} and period_start = ${PERIOD_START}`;
    expect(executiveCommission).toBeTruthy();
    expect(executiveCommission.advisor_id).toBeNull();
    expect(Number(executiveCommission.base_amount)).toBe(AUM);
    // captação PRÓPRIA do executivo no mês é zero (o aporte foi atribuído ao assessor, não ao executivo);
    // como a praça tem meta do mês (target=100000, expected>0), atingimento = 0/100000 = 0 → alíquota reduzida
    const expectedExecutiveRate = executiveFeeRate(0);
    expect(Number(executiveCommission.commission_rate)).toBe(expectedExecutiveRate);
    expect(Number(executiveCommission.commission_amount)).toBe(
      commissionAmount(AUM, expectedExecutiveRate),
    );
    expect(executiveCommission.status).toBe("pending");

    const [audit] = await sql`
      select * from public.audit_logs
      where resource = 'commissions' and action = 'generate' and (new_value->>'period_start') = ${PERIOD_START}
      order by created_at desc limit 1`;
    expect(audit).toBeTruthy();
    expect(audit.resource_id).toBeNull();
    expect(audit.user_id).toBe(actorId);
    expect(audit.new_value.generated).toBe(res.generated);
  });

  it("regenerar o mesmo mês sem alterações: apaga as pending anteriores e reinsere, contagem não dobra (mesmas 2 linhas, ids novos)", async () => {
    const before = await sql`
      select id from public.commissions where branch_id = ${branchId} and period_start = ${PERIOD_START} order by id`;
    expect(before.length).toBe(2);

    const res = await generateMonthlyCommissions(sql, { periodStart: PERIOD_START, actorId });
    expect(res.generated).toBeGreaterThanOrEqual(2);

    const after = await sql`
      select id, status from public.commissions where branch_id = ${branchId} and period_start = ${PERIOD_START} order by id`;
    expect(after.length).toBe(2);
    expect(after.every((r) => r.status === "pending")).toBe(true);
    // reinserção = ids novos (as pending anteriores foram apagadas, não reaproveitadas)
    const beforeIds = new Set(before.map((r) => r.id));
    expect(after.some((r) => !beforeIds.has(r.id))).toBe(true);
  });

  it("fechamento idempotente: comissão paga sobrevive à regeneração E o beneficiário pago NÃO recebe nova pending (sem pagamento em dobro)", async () => {
    const [advisorCommissionBefore] = await sql`
      select id from public.commissions where branch_id = ${branchId} and advisor_id = ${advisorId} and period_start = ${PERIOD_START}`;
    await sql`update public.commissions set status = 'paid' where id = ${advisorCommissionBefore.id}`;

    const res = await generateMonthlyCommissions(sql, { periodStart: PERIOD_START, actorId });
    expect(res.generated).toBeGreaterThanOrEqual(1); // ao menos o executivo desta praça (o assessor já foi pago → pulado)

    const rows = await sql`
      select id, advisor_id, executive_id, status from public.commissions
      where branch_id = ${branchId} and period_start = ${PERIOD_START}`;
    // a paga sobrevive intacta + APENAS 1 nova pending (executivo). O assessor pago
    // NÃO ganha uma segunda linha pending — refechar não pode duplicar a obrigação.
    expect(rows.length).toBe(2);

    const paidRow = rows.find((r) => r.id === advisorCommissionBefore.id);
    expect(paidRow).toBeTruthy();
    expect(paidRow!.status).toBe("paid");

    const pendingRows = rows.filter((r) => r.status === "pending");
    expect(pendingRows.length).toBe(1);
    // o único pending é o executivo; o assessor pago não reaparece como pending
    expect(pendingRows[0].executive_id).toBe(executiveId);
    expect(pendingRows.some((r) => r.advisor_id === advisorId)).toBe(false);
  });

  it("periodStart fora do formato YYYY-MM-01 rejeita", async () => {
    await expect(
      generateMonthlyCommissions(sql, { periodStart: "2026-09-15", actorId }),
    ).rejects.toThrow(/periodStart/);
    await expect(
      generateMonthlyCommissions(sql, { periodStart: "2026-9-01", actorId }),
    ).rejects.toThrow(/periodStart/);
  });

  it("praça sem captação nem AUM: não gera comissão para essa praça (assessor sem base skip; executivo com AUM=0 skip)", async () => {
    const [emptyBranch] = await sql`
      insert into public.branches (name, state, tier, status, start_date)
      values ('Praça Vazia Teste', 'SP', 'B', 'active', '2026-01-01')
      returning id`;
    const [emptyExecutive] = await sql`
      insert into public.executives (branch_id, name) values (${emptyBranch.id}, 'Executivo Vazio') returning id`;
    const [emptyAdvisor] = await sql`
      insert into public.advisors (branch_id, name) values (${emptyBranch.id}, 'Assessor Vazio') returning id`;

    // usa um período distante, sem captação: o assessor/executivo dessa praça vazia não têm
    // captação nem AUM, então nenhuma linha é gerada para ELA. (Não afirmamos o total global de
    // `generated` aqui — outras suítes rodando em paralelo no mesmo Postgres local podem ter
    // praças ativas com AUM próprio, que também entram na varredura por especificação.)
    await generateMonthlyCommissions(sql, { periodStart: "2030-01-01", actorId });

    const rows = await sql`select id from public.commissions where branch_id = ${emptyBranch.id}`;
    expect(rows.length).toBe(0);

    await sql`delete from public.commissions where branch_id = ${emptyBranch.id}`;
    await sql`delete from public.advisors where id = ${emptyAdvisor.id}`;
    await sql`delete from public.executives where id = ${emptyExecutive.id}`;
    await sql`delete from public.branches where id = ${emptyBranch.id}`;
  });
});

describe("baixa de comissão — guarda de estado (pending → paid)", () => {
  it("update com filtro status='pending' não afeta linha já paga (zero linhas) — mesma guarda usada por markCommissionPaid via RLS", async () => {
    const [paidCommission] = await sql`
      select id from public.commissions where branch_id = ${branchId} and status = 'paid' limit 1`;
    expect(paidCommission).toBeTruthy();

    const updated = await sql`
      update public.commissions set status = 'paid', updated_at = now()
      where id = ${paidCommission.id} and status = 'pending'
      returning id`;
    expect(updated.length).toBe(0);
  });

  it("update com filtro status='pending' afeta linha pending (transição ocorre)", async () => {
    const [pendingCommission] = await sql`
      select id from public.commissions where branch_id = ${branchId} and status = 'pending' limit 1`;
    expect(pendingCommission).toBeTruthy();

    const updated = await sql`
      update public.commissions set status = 'paid', updated_at = now()
      where id = ${pendingCommission.id} and status = 'pending'
      returning id`;
    expect(updated.length).toBe(1);

    const [after] = await sql`select status from public.commissions where id = ${pendingCommission.id}`;
    expect(after.status).toBe("paid");
  });
});
