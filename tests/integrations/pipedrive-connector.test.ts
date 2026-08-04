import { describe, it, expect, afterEach } from "vitest";
import { pipedriveConnector } from "@/lib/integrations/pipedrive-connector";
import type { HttpGet, HttpResponse } from "@/lib/integrations/types";

const ORIG = process.env.PIPEDRIVE_API_TOKEN;
afterEach(() => {
  if (ORIG === undefined) delete process.env.PIPEDRIVE_API_TOKEN;
  else process.env.PIPEDRIVE_API_TOKEN = ORIG;
});

function jsonResponse(body: unknown, status = 200): HttpResponse {
  return { status, ok: status >= 200 && status < 300, json: async () => body, text: async () => JSON.stringify(body) };
}

// Fake paginado por start: página start=0 tem 2 pessoas + more_items, start=2 vazia + no more.
function pagedHttpGet(pagesByStart: Record<number, { data: unknown[]; more: boolean; next: number | null }>): HttpGet {
  return async (url: string) => {
    const m = url.match(/[?&]start=(\d+)/);
    const start = m ? Number(m[1]) : 0;
    const p = pagesByStart[start] ?? { data: [], more: false, next: null };
    return jsonResponse({
      success: true,
      data: p.data,
      additional_data: { pagination: { start, limit: 100, more_items_in_collection: p.more, next_start: p.next } },
    });
  };
}

describe("pipedriveConnector.isConfigured", () => {
  it("false sem PIPEDRIVE_API_TOKEN", () => {
    delete process.env.PIPEDRIVE_API_TOKEN;
    expect(pipedriveConnector.isConfigured()).toBe(false);
  });
  it("true com token", () => {
    process.env.PIPEDRIVE_API_TOKEN = "pd_123";
    expect(pipedriveConnector.isConfigured()).toBe(true);
  });
});

describe("pipedriveConnector.fetchLeads", () => {
  it("mapeia persons e pagina por next_start", async () => {
    process.env.PIPEDRIVE_API_TOKEN = "pd_123";
    const httpGet = pagedHttpGet({
      0: { data: [{ id: 1, name: "João Silva" }, { id: 2, name: "Beta Ltda" }], more: true, next: 2 },
      2: { data: [{ id: 3, name: "Terceiro" }], more: false, next: null },
    });
    const { records, issues } = await pipedriveConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(issues).toEqual([]);
    expect(records).toHaveLength(3);
    expect(records[0]).toMatchObject({
      externalCrmId: "1",
      fullName: "João Silva",
      branchName: "Curitiba",
      personType: "pf",
      origin: "Pipedrive",
      funnelStage: "lead_generated",
      leadStatus: "new",
      temperature: "warm",
    });
  });

  it("person sem nome/id vira issue e é pulada", async () => {
    process.env.PIPEDRIVE_API_TOKEN = "pd_123";
    const httpGet = pagedHttpGet({
      0: { data: [{ id: 1, name: "" }, { name: "Sem Id" }, { id: 4, name: "Ok" }], more: false, next: null },
    });
    const { records, issues } = await pipedriveConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(records).toHaveLength(1);
    expect(records[0].fullName).toBe("Ok");
    expect(issues.length).toBeGreaterThanOrEqual(2);
  });

  it("data vazio para a paginação", async () => {
    process.env.PIPEDRIVE_API_TOKEN = "pd_123";
    const httpGet = pagedHttpGet({ 0: { data: [], more: true, next: 100 } });
    const { records } = await pipedriveConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(records).toHaveLength(0);
  });

  it("HTTP não-2xx gera issue e para", async () => {
    process.env.PIPEDRIVE_API_TOKEN = "pd_123";
    const httpGet: HttpGet = async () => jsonResponse({ success: false }, 401);
    const { records, issues } = await pipedriveConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(records).toHaveLength(0);
    expect(issues[0].message).toMatch(/401/);
  });
});
