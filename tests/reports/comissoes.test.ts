import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { comissoesReport } from "@/lib/reports/comissoes";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const PASSWORD = "comissoes-report-test-pass-1234";

const adminEmail = "comissoes-report-admin@rtx.test";

let adminClient: SupabaseClient<Database>;
let adminUserId: string;
let branchId: string;
let executiveId: string;
let advisorId: string;
let commissionExecId: string;
let commissionAdvisorId: string;
let commissionCanceledId: string;
let commissionOutsidePeriodId: string;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}
function firstDayOfMonth(ref: Date): string {
  return `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}-01`;
}
function lastDayOfMonth(ref: Date): string {
  const lastDate = new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate();
  return `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}-${pad(lastDate)}`;
}
function firstDayPrevMonth(ref: Date): string {
  const prev = new Date(ref.getFullYear(), ref.getMonth() - 1, 1);
  return `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-01`;
}
function lastDayPrevMonth(ref: Date): string {
  const prev = new Date(ref.getFullYear(), ref.getMonth() - 1, 1);
  return lastDayOfMonth(prev);
}

const ref = new Date();

beforeAll(async () => {
  const admin = createAdminSupabase();
  const [adminRole] = await sql`select id from public.roles where name='admin'`;

  const { data: adminUser, error: adminErr } = await admin.auth.admin.createUser({
    email: adminEmail,
    password: PASSWORD,
    email_confirm: true,
  });
  if (adminErr || !adminUser.user) throw adminErr ?? new Error("falha ao criar usuário admin de teste");
  adminUserId = adminUser.user.id;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminUserId},'Comissões Report Admin',${adminEmail},${adminRole.id})`;

  adminClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const adminSignIn = await adminClient.auth.signInWithPassword({ email: adminEmail, password: PASSWORD });
  if (adminSignIn.error) throw adminSignIn.error;

  const [branch] = await sql`
    insert into public.branches (name, tier, status, start_date)
    values ('Comissões Report Teste', 'A', 'active', '2026-01-01')
    returning id`;
  branchId = branch.id;

  const [executive] = await sql`
    insert into public.executives (branch_id, name)
    values (${branchId}, 'Comissões Report Exec')
    returning id`;
  executiveId = executive.id;

  const [advisor] = await sql`
    insert into public.advisors (branch_id, name)
    values (${branchId}, 'Comissões Report Assessor')
    returning id`;
  advisorId = advisor.id;

  const monthStart = firstDayOfMonth(ref);
  const monthEnd = lastDayOfMonth(ref);
  const prevMonthStart = firstDayPrevMonth(ref);
  const prevMonthEnd = lastDayPrevMonth(ref);

  const [commExec] = await sql`
    insert into public.commissions (branch_id, executive_id, base_amount, commission_rate, commission_amount, status, period_start, period_end)
    values (${branchId}, ${executiveId}, 1000000, 0.008, 8000, 'pending', ${monthStart}, ${monthEnd})
    returning id`;
  commissionExecId = commExec.id;

  const [commAdvisor] = await sql`
    insert into public.commissions (branch_id, advisor_id, base_amount, commission_rate, commission_amount, status, period_start, period_end)
    values (${branchId}, ${advisorId}, 500000, 0.004, 2000, 'paid', ${monthStart}, ${monthEnd})
    returning id`;
  commissionAdvisorId = commAdvisor.id;

  const [commCanceled] = await sql`
    insert into public.commissions (branch_id, advisor_id, base_amount, commission_rate, commission_amount, status, period_start, period_end)
    values (${branchId}, ${advisorId}, 200000, 0.004, 800, 'canceled', ${monthStart}, ${monthEnd})
    returning id`;
  commissionCanceledId = commCanceled.id;

  const [commOutside] = await sql`
    insert into public.commissions (branch_id, executive_id, base_amount, commission_rate, commission_amount, status, period_start, period_end)
    values (${branchId}, ${executiveId}, 999999, 0.008, 7999.92, 'pending', ${prevMonthStart}, ${prevMonthEnd})
    returning id`;
  commissionOutsidePeriodId = commOutside.id;
});

afterAll(async () => {
  await sql`delete from public.commissions where id in (${commissionExecId},${commissionAdvisorId},${commissionCanceledId},${commissionOutsidePeriodId})`;
  await sql`delete from public.advisors where id = ${advisorId}`;
  await sql`delete from public.executives where id = ${executiveId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from auth.users where id = ${adminUserId}`;
  await sql.end();
});

describe("comissoesReport", () => {
  it("uma linha por comissão do período com tipo/beneficiário resolvidos e meta.totals.amount correto", async () => {
    const result = await comissoesReport.run(adminClient, { branchId });

    expect(result.columns.map((c) => c.key)).toEqual([
      "beneficiary",
      "type",
      "branch",
      "base",
      "rate",
      "amount",
      "status",
    ]);

    // 3 comissões no período corrente; a de fora do período fica excluída
    expect(result.rows).toHaveLength(3);
    expect(result.rows.map((r) => r.amount)).not.toContain(7999.92);

    const execRow = result.rows.find((r) => r.beneficiary === "Comissões Report Exec");
    expect(execRow?.type).toBe("Executivo");
    expect(execRow?.branch).toBe("Comissões Report Teste");
    expect(execRow?.base).toBe(1000000);
    expect(execRow?.rate).toBe(0.008);
    expect(execRow?.amount).toBe(8000);
    expect(execRow?.status).toBe("Pendente");

    const advisorRow = result.rows.find(
      (r) => r.beneficiary === "Comissões Report Assessor" && r.status === "Paga",
    );
    expect(advisorRow?.type).toBe("Assessor");
    expect(advisorRow?.amount).toBe(2000);

    const canceledRow = result.rows.find((r) => r.status === "Cancelada");
    expect(canceledRow?.beneficiary).toBe("Comissões Report Assessor");
    expect(canceledRow?.amount).toBe(800);

    const totalAmount = result.rows.reduce((sum, r) => sum + Number(r.amount), 0);
    expect(totalAmount).toBe(10800);
    expect(result.meta?.totals?.amount).toBe(10800);
  });

  it("filtra por status:'paid' e restringe às comissões pagas", async () => {
    const result = await comissoesReport.run(adminClient, { branchId, status: "paid" });

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].beneficiary).toBe("Comissões Report Assessor");
    expect(result.rows[0].status).toBe("Paga");
    expect(result.meta?.totals?.amount).toBe(2000);
  });
});
