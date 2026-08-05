import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import postgres from "postgres";
import {
  generateCompetenceReturns,
  updateInvestorReturn,
} from "@/lib/data/investor-returns";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

let branchId: string, investorA: string, investorB: string, actorId: string;

beforeAll(async () => {
  const [u] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'ir-admin@rtx.test') returning id`;
  actorId = u.id;
  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${actorId},'IR Admin','ir-admin@rtx.test',${adminRole.id})`;

  const [b] = await sql`insert into public.branches (name, tier) values ('Rent Serviço Praça','A') returning id`;
  branchId = b.id;
});

beforeEach(async () => {
  await sql`delete from public.investor_returns where branch_id = ${branchId}`;
  await sql`delete from public.investors where branch_id = ${branchId}`;
  const [a] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Cotista A', 100000, 100000, 'active') returning id`;
  const [bb] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Cotista B', 200000, 200000, 'active') returning id`;
  investorA = a.id; investorB = bb.id;
});

afterAll(async () => {
  await sql`delete from public.investors where branch_id = ${branchId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from auth.users where email = 'ir-admin@rtx.test'`;
  await sql.end();
});

async function balanceOf(id: string): Promise<number> {
  const [row] = await sql`select current_balance from public.investors where id = ${id}`;
  return Number(row.current_balance);
}

describe("generateCompetenceReturns", () => {
  it("cria uma linha por cotista ativo, com valor = saldo × taxa", async () => {
    const res = await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    expect(res).toEqual({ created: 2, skipped: 0 });

    const rows = await sql`
      select investor_id, amount, disposition from public.investor_returns
      where competence = '2026-08-01' and branch_id = ${branchId}
      order by amount`;
    expect(rows.length).toBe(2);
    expect(Number(rows[0].amount)).toBe(1000);
    expect(Number(rows[1].amount)).toBe(2000);
    expect(rows[0].disposition).toBe("paid");
  });

  it("REGERAR não duplica nem sobrescreve o que foi editado", async () => {
    await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    const [row] = await sql`
      select id from public.investor_returns
      where investor_id = ${investorA} and competence = '2026-08-01'`;
    await updateInvestorReturn(sql, {
      id: row.id, amount: 4242, disposition: "paid", actorId,
    });

    const res = await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    expect(res).toEqual({ created: 0, skipped: 2 });

    const rows = await sql`
      select amount from public.investor_returns
      where investor_id = ${investorA} and competence = '2026-08-01'`;
    expect(rows.length).toBe(1);
    expect(Number(rows[0].amount)).toBe(4242);
  });

  it("ignora cotista não-ativo", async () => {
    await sql`update public.investors set status = 'redeemed' where id = ${investorB}`;
    const res = await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    expect(res.created).toBe(1);
  });

  it("rejeita competência fora do formato YYYY-MM-01", async () => {
    await expect(
      generateCompetenceReturns(sql, {
        competence: "2026-08-15", branchId, baseRatePct: 1, actorId,
      }),
    ).rejects.toThrow();
  });

  it("audita a geração com o ator", async () => {
    await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    const rows = await sql`
      select user_id, action from public.audit_logs
      where resource = 'investor_returns' and action = 'generate'
      order by created_at desc limit 1`;
    expect(rows[0].user_id).toBe(actorId);
  });
});

describe("capitalização do saldo", () => {
  it("'paid' NÃO altera o saldo", async () => {
    await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    expect(await balanceOf(investorA)).toBe(100000);
  });

  it("'reinvested' capitaliza o saldo", async () => {
    await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    const [row] = await sql`
      select id from public.investor_returns
      where investor_id = ${investorA} and competence = '2026-08-01'`;
    await updateInvestorReturn(sql, {
      id: row.id, amount: 1000, disposition: "reinvested", actorId,
    });
    expect(await balanceOf(investorA)).toBe(101000);
  });

  it("reinvested → paid REVERTE o saldo (recomputação, não delta)", async () => {
    await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    const [row] = await sql`
      select id from public.investor_returns
      where investor_id = ${investorA} and competence = '2026-08-01'`;
    await updateInvestorReturn(sql, { id: row.id, amount: 1000, disposition: "reinvested", actorId });
    expect(await balanceOf(investorA)).toBe(101000);

    await updateInvestorReturn(sql, { id: row.id, amount: 1000, disposition: "paid", actorId });
    expect(await balanceOf(investorA)).toBe(100000);
  });

  it("editar o valor de uma reinvestida recalcula o saldo sem acumular", async () => {
    await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    const [row] = await sql`
      select id from public.investor_returns
      where investor_id = ${investorA} and competence = '2026-08-01'`;
    await updateInvestorReturn(sql, { id: row.id, amount: 1000, disposition: "reinvested", actorId });
    await updateInvestorReturn(sql, { id: row.id, amount: 300, disposition: "reinvested", actorId });
    expect(await balanceOf(investorA)).toBe(100300);
  });

  it("id inexistente devolve erro em vez de lançar", async () => {
    const res = await updateInvestorReturn(sql, {
      id: "00000000-0000-0000-0000-000000000000",
      amount: 1, disposition: "paid", actorId,
    });
    expect("error" in res).toBe(true);
  });
});
