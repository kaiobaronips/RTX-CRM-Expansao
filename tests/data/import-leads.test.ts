import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { importLeads } from "@/lib/data/import-leads";
import type { RawLeadRecord } from "@/lib/integrations/types";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

let actorId: string;
let branchId: string;
let otherBranchId: string;
let productId: string;
const runIds: string[] = [];

function baseRecord(overrides: Partial<RawLeadRecord> = {}): RawLeadRecord {
  return {
    externalCrmId: null,
    fullName: "Fulano de Tal",
    personType: "pf",
    documentNumber: null,
    city: "Curitiba",
    state: "PR",
    branchName: "Import Praça",
    productName: "Produto Import",
    funnelStage: "lead_generated",
    leadStatus: "new",
    temperature: "warm",
    nextAction: null,
    nextActionDate: null,
    origin: "csv",
    channel: "import",
    ...overrides,
  };
}

beforeAll(async () => {
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'import-actor@rtx.test') returning id`;
  actorId = au.id;
  const [role] = await sql`select id from public.roles where name='admin'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${actorId},'Import Actor','import-actor@rtx.test',${role.id})`;

  const [branch] = await sql`
    insert into public.branches (name, state, tier, status, start_date)
    values ('Import Praça', 'PR', 'A', 'active', '2026-01-01')
    returning id`;
  branchId = branch.id;

  const [otherBranch] = await sql`
    insert into public.branches (name, state, tier, status, start_date)
    values ('Outra Praça Import', 'SP', 'A', 'active', '2026-01-01')
    returning id`;
  otherBranchId = otherBranch.id;

  const [product] = await sql`
    insert into public.products (name, code, term_label, min_investment, monthly_return_min, monthly_return_max)
    values ('Produto Import', 'IMPORT-1', '12 meses', 1000, 0.01, 0.02)
    returning id`;
  productId = product.id;
});

afterAll(async () => {
  await sql`delete from public.audit_logs where resource = 'integration_runs' and resource_id = any(${runIds})`;
  await sql`delete from public.integration_runs where id = any(${runIds})`;
  await sql`delete from public.leads where branch_id in (${branchId}, ${otherBranchId})`;
  await sql`delete from public.products where id = ${productId}`;
  await sql`delete from public.branches where id in (${branchId}, ${otherBranchId})`;
  await sql`delete from auth.users where id = ${actorId}`;
  await sql.end();
});

describe("importLeads", () => {
  it("insere lead novo com external id", async () => {
    const res = await importLeads(sql, {
      records: [baseRecord({ externalCrmId: "EXT-100" })],
      source: "csv",
      actorId,
    });
    runIds.push(res.runId);

    expect(res.created).toBe(1);
    expect(res.updated).toBe(0);
    expect(res.skipped).toBe(0);
    expect(res.total).toBe(1);

    const [lead] = await sql`select * from public.leads where branch_id=${branchId} and external_crm_id='EXT-100'`;
    expect(lead).toBeTruthy();
    expect(lead.source).toBe("csv");
    expect(lead.last_synced_at).toBeTruthy();
    expect(lead.full_name).toBe("Fulano de Tal");
  });

  it("reimport do mesmo external id: atualiza em vez de duplicar (idempotente)", async () => {
    const res = await importLeads(sql, {
      records: [baseRecord({ externalCrmId: "EXT-100", fullName: "Fulano Atualizado" })],
      source: "csv",
      actorId,
    });
    runIds.push(res.runId);

    expect(res.updated).toBe(1);
    expect(res.created).toBe(0);

    const leads = await sql`select * from public.leads where branch_id=${branchId} and external_crm_id='EXT-100'`;
    expect(leads.length).toBe(1);
    expect(leads[0].full_name).toBe("Fulano Atualizado");
  });

  it("fallback por documento: atualiza lead existente sem external id na mesma praça", async () => {
    // cria lead base via documentNumber sem external id
    const seedRes = await importLeads(sql, {
      records: [baseRecord({ externalCrmId: null, documentNumber: "123.456.789-00", fullName: "Documento Original" })],
      source: "csv",
      actorId,
    });
    runIds.push(seedRes.runId);
    expect(seedRes.created).toBe(1);

    const res = await importLeads(sql, {
      records: [baseRecord({ externalCrmId: null, documentNumber: "123.456.789-00", fullName: "Documento Atualizado" })],
      source: "csv",
      actorId,
    });
    runIds.push(res.runId);

    expect(res.updated).toBe(1);
    expect(res.created).toBe(0);

    const leads = await sql`select * from public.leads where branch_id=${branchId} and document_number='123.456.789-00'`;
    expect(leads.length).toBe(1);
    expect(leads[0].full_name).toBe("Documento Atualizado");
  });

  it("praça inexistente: pula o registro, gera erro, não cria lead", async () => {
    const res = await importLeads(sql, {
      records: [baseRecord({ externalCrmId: "EXT-GHOST", branchName: "Praça Que Não Existe" })],
      source: "csv",
      actorId,
    });
    runIds.push(res.runId);

    expect(res.skipped).toBeGreaterThanOrEqual(1);
    expect(res.errors.length).toBeGreaterThanOrEqual(1);

    const [lead] = await sql`select id from public.leads where external_crm_id='EXT-GHOST'`;
    expect(lead).toBeUndefined();
  });

  it("grava integration_runs com user_id e contagens corretas", async () => {
    const res = await importLeads(sql, {
      records: [
        baseRecord({ externalCrmId: "EXT-RUN-1" }),
        baseRecord({ externalCrmId: "EXT-RUN-2" }),
        baseRecord({ externalCrmId: "EXT-RUN-3", branchName: "Praça Fantasma" }),
      ],
      issues: [{ row: 2, message: "coluna inválida" }],
      source: "csv",
      actorId,
    });
    runIds.push(res.runId);

    expect(res.created).toBe(2);
    expect(res.skipped).toBe(2); // 1 issue de parse + 1 praça inexistente
    // total = created + updated + skipped (reconcilia: 2 + 0 + 2 = 4). Corresponde às
    // 4 linhas de entrada reais (3 records + 1 issue de parse), sem dupla contagem do
    // record de praça inexistente.
    expect(res.total).toBe(4);

    const [run] = await sql`select * from public.integration_runs where id=${res.runId}`;
    expect(run.user_id).toBe(actorId);
    expect(run.rows_created).toBe(2);
    expect(run.rows_updated).toBe(0);
    expect(run.rows_skipped).toBe(2);
    expect(run.rows_total).toBe(4); // reconcilia: created + updated + skipped
    expect(run.status).toBe("partial");
    expect(run.errors.length).toBeGreaterThanOrEqual(2);

    const [audit] = await sql`
      select * from public.audit_logs where resource='integration_runs' and resource_id=${res.runId}`;
    expect(audit.action).toBe("import");
    expect(audit.user_id).toBe(actorId);
    expect(audit.new_value.created).toBe(2);
    expect(audit.new_value.skipped).toBe(2);
  });

  it("UPDATE preserva branch_id original mesmo se o record trouxer outra praça", async () => {
    const seedRes = await importLeads(sql, {
      records: [baseRecord({ externalCrmId: "EXT-PRESERVE-BRANCH" })],
      source: "csv",
      actorId,
    });
    runIds.push(seedRes.runId);
    expect(seedRes.created).toBe(1);

    const [before] = await sql`select branch_id from public.leads where external_crm_id='EXT-PRESERVE-BRANCH'`;
    expect(before.branch_id).toBe(branchId);

    const res = await importLeads(sql, {
      records: [baseRecord({ externalCrmId: "EXT-PRESERVE-BRANCH", branchName: "Outra Praça Import" })],
      source: "csv",
      actorId,
    });
    runIds.push(res.runId);
    expect(res.updated).toBe(1);

    const [after] = await sql`select branch_id from public.leads where external_crm_id='EXT-PRESERVE-BRANCH'`;
    expect(after.branch_id).toBe(branchId);
    expect(after.branch_id).not.toBe(otherBranchId);
  });
});
