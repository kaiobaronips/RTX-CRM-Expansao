import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { cotistasReport } from "@/lib/reports/cotistas";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const PASSWORD = "cotistas-report-test-pass-1234";

const adminEmail = "cotistas-report-admin@rtx.test";

let adminClient: SupabaseClient<Database>;
let adminUserId: string;
let branchId: string;
let investorActiveId: string;
let investorRedeemedId: string;
let investorInactiveId: string;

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
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminUserId},'Cotistas Report Admin',${adminEmail},${adminRole.id})`;

  adminClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const adminSignIn = await adminClient.auth.signInWithPassword({ email: adminEmail, password: PASSWORD });
  if (adminSignIn.error) throw adminSignIn.error;

  const [branch] = await sql`
    insert into public.branches (name, tier, status, start_date)
    values ('Cotistas Report Teste', 'A', 'active', '2026-01-01')
    returning id`;
  branchId = branch.id;

  const [invActive] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Cotistas Report Ativo', 100000, 100000, 'active')
    returning id`;
  investorActiveId = invActive.id;

  const [invRedeemed] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Cotistas Report Resgatado', 50000, 0, 'redeemed')
    returning id`;
  investorRedeemedId = invRedeemed.id;

  const [invInactive] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Cotistas Report Inativo', 30000, 30000, 'inactive')
    returning id`;
  investorInactiveId = invInactive.id;
});

afterAll(async () => {
  await sql`delete from public.investors where id in (${investorActiveId},${investorRedeemedId},${investorInactiveId})`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from auth.users where id = ${adminUserId}`;
  await sql.end();
});

describe("cotistasReport", () => {
  it("uma linha por investidor com colunas exatas e meta.totals.balance correto", async () => {
    const result = await cotistasReport.run(adminClient, { branchId });

    expect(result.columns.map((c) => c.key)).toEqual(["name", "branch", "product", "balance", "status"]);
    expect(result.rows).toHaveLength(3);

    const totalBalance = result.rows.reduce((sum, r) => sum + Number(r.balance), 0);
    expect(totalBalance).toBe(130000);
    expect(result.meta?.totals?.balance).toBe(130000);

    const active = result.rows.find((r) => r.name === "Cotistas Report Ativo");
    expect(active?.branch).toBe("Cotistas Report Teste");
    expect(active?.balance).toBe(100000);
    expect(active?.status).toBe("Ativo");

    const redeemed = result.rows.find((r) => r.name === "Cotistas Report Resgatado");
    expect(redeemed?.status).toBe("Resgatado");

    const inactive = result.rows.find((r) => r.name === "Cotistas Report Inativo");
    expect(inactive?.status).toBe("Inativo");
  });

  it("filtra por status:'active' e retorna apenas cotistas ativos", async () => {
    const result = await cotistasReport.run(adminClient, { branchId, status: "active" });

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].name).toBe("Cotistas Report Ativo");
    expect(result.meta?.totals?.balance).toBe(100000);
  });
});
