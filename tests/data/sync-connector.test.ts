import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { syncRemoteConnector } from "@/lib/data/sync-connector";
import type { RawLeadRecord, RemoteLeadConnector, ParseIssue } from "@/lib/integrations/types";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

let actorId: string;
let branchId: string;
const runIds: string[] = [];

function fakeConnector(records: RawLeadRecord[], issues: ParseIssue[] = []): RemoteLeadConnector {
  return {
    key: "rdstation",
    label: "RD Station CRM",
    isConfigured: () => true,
    fetchLeads: async () => ({ records, issues }),
  };
}

function baseRecord(overrides: Partial<RawLeadRecord> = {}): RawLeadRecord {
  return {
    externalCrmId: "RD-1",
    fullName: "Ana",
    personType: "pf",
    documentNumber: null,
    city: null,
    state: null,
    branchName: "Sync Praça",
    productName: null,
    funnelStage: "lead_generated",
    leadStatus: "new",
    temperature: "warm",
    nextAction: null,
    nextActionDate: null,
    origin: "RD Station",
    channel: null,
    ...overrides,
  };
}

beforeAll(async () => {
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'sync-actor@rtx.test') returning id`;
  actorId = au.id;
  const [role] = await sql`select id from public.roles where name='admin'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${actorId},'Sync Actor','sync-actor@rtx.test',${role.id})`;

  const [branch] = await sql`
    insert into public.branches (name, state, tier, status, start_date)
    values ('Sync Praça', 'PR', 'A', 'active', '2026-01-01')
    returning id`;
  branchId = branch.id;
});

afterAll(async () => {
  await sql`delete from public.audit_logs where resource = 'integration_runs' and resource_id = any(${runIds})`;
  await sql`delete from public.integration_runs where id = any(${runIds})`;
  await sql`delete from public.leads where branch_id = ${branchId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from auth.users where id = ${actorId}`;
  await sql.end();
});

describe("syncRemoteConnector", () => {
  it("sincroniza connector remoto e cria leads via importLeads", async () => {
    const result = await syncRemoteConnector({
      connector: fakeConnector([baseRecord()]),
      branchName: "Sync Praça",
      db: sql,
      actorId,
    });
    runIds.push(result.runId);

    expect(result.created).toBe(1);

    const [lead] = await sql`select * from public.leads where branch_id=${branchId} and external_crm_id='RD-1'`;
    expect(lead).toBeTruthy();
    expect(lead.source).toBe("rdstation");
    expect(lead.external_crm_id).toBe("RD-1");

    const [run] = await sql`select * from public.integration_runs where id=${result.runId}`;
    expect(run.source).toBe("rdstation");
  });

  it("re-sync idempotente: mesmo externalCrmId atualiza em vez de duplicar", async () => {
    const result = await syncRemoteConnector({
      connector: fakeConnector([baseRecord({ fullName: "Ana Atualizada" })]),
      branchName: "Sync Praça",
      db: sql,
      actorId,
    });
    runIds.push(result.runId);

    expect(result.updated).toBe(1);
    expect(result.created).toBe(0);

    const leads = await sql`select * from public.leads where branch_id=${branchId} and external_crm_id='RD-1'`;
    expect(leads.length).toBe(1);
    expect(leads[0].full_name).toBe("Ana Atualizada");
  });
});
