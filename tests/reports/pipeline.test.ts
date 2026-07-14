import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getStageProbabilities } from "@/lib/data/stage-probabilities";
import { stageLabel } from "@/lib/formulas/pipeline";
import { pipelineReport } from "@/lib/reports/pipeline";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const PASSWORD = "pipeline-report-test-pass-1234";

const adminEmail = "pipeline-report-admin@rtx.test";

let adminClient: SupabaseClient<Database>;
let adminUserId: string;
let branchId: string;
let leadId: string;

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
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminUserId},'Pipeline Report Admin',${adminEmail},${adminRole.id})`;

  adminClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const adminSignIn = await adminClient.auth.signInWithPassword({ email: adminEmail, password: PASSWORD });
  if (adminSignIn.error) throw adminSignIn.error;

  const [branch] = await sql`
    insert into public.branches (name, tier, status, start_date)
    values ('Pipeline Report Teste', 'A', 'active', '2026-01-01')
    returning id`;
  branchId = branch.id;

  const [lead] = await sql`
    insert into public.leads (full_name, branch_id, funnel_stage, lead_status)
    values ('Pipeline Report Lead', ${branchId}, 'qualified', 'qualified')
    returning id`;
  leadId = lead.id;

  // etapa qualified: 2 oportunidades abertas (30000 + 20000 = 50000)
  await sql`
    insert into public.opportunities (lead_id, branch_id, stage, potential_value, probability, status)
    values (${leadId}, ${branchId}, 'qualified', 30000, 0.15, 'open')`;
  await sql`
    insert into public.opportunities (lead_id, branch_id, stage, potential_value, probability, status)
    values (${leadId}, ${branchId}, 'qualified', 20000, 0.15, 'open')`;

  // etapa proposal_sent: 1 oportunidade aberta (100000)
  await sql`
    insert into public.opportunities (lead_id, branch_id, stage, potential_value, probability, status)
    values (${leadId}, ${branchId}, 'proposal_sent', 100000, 0.6, 'open')`;

  // oportunidade ganha (status != open) — deve ser ignorada
  await sql`
    insert into public.opportunities (lead_id, branch_id, stage, potential_value, probability, status)
    values (${leadId}, ${branchId}, 'closed_won', 999999, 1, 'won')`;
});

afterAll(async () => {
  await sql`delete from public.opportunities where branch_id = ${branchId}`;
  await sql`delete from public.leads where branch_id = ${branchId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from auth.users where id = ${adminUserId}`;
  await sql.end();
});

describe("pipelineReport", () => {
  it("agrega por (praça, etapa) somente oportunidades abertas: qtde, Σ potencial e ponderado = Σ potencial×prob", async () => {
    const probByStage = await getStageProbabilities(adminClient);
    const result = await pipelineReport.run(adminClient, { branchId });

    expect(result.columns.map((c) => c.key)).toEqual([
      "branch",
      "stage",
      "qtde",
      "potencial",
      "ponderado",
    ]);

    // 2 etapas em aberto (qualified, proposal_sent); closed_won/won ignorada
    expect(result.rows).toHaveLength(2);

    const qualified = result.rows.find((r) => r.stage === stageLabel("qualified"));
    const proposal = result.rows.find((r) => r.stage === stageLabel("proposal_sent"));
    expect(qualified).toBeDefined();
    expect(proposal).toBeDefined();

    expect(qualified!.branch).toBe("Pipeline Report Teste");
    expect(qualified!.qtde).toBe(2);
    expect(qualified!.potencial).toBe(50000);
    expect(qualified!.ponderado).toBeCloseTo(50000 * probByStage.qualified, 6);

    expect(proposal!.qtde).toBe(1);
    expect(proposal!.potencial).toBe(100000);
    expect(proposal!.ponderado).toBeCloseTo(100000 * probByStage.proposal_sent, 6);

    const expectedPotencial = 150000;
    const expectedPonderado =
      50000 * probByStage.qualified + 100000 * probByStage.proposal_sent;
    expect(result.meta?.totals?.potencial).toBe(expectedPotencial);
    expect(result.meta?.totals?.ponderado).toBeCloseTo(expectedPonderado, 6);
  });
});
