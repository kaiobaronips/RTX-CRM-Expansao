import { describe, it, expect, afterEach } from "vitest";
import { rdStationConnector } from "@/lib/integrations/rdstation-connector";
import type { HttpGet, HttpResponse } from "@/lib/integrations/types";

const ORIG = process.env.RDSTATION_CRM_TOKEN;
afterEach(() => {
  if (ORIG === undefined) delete process.env.RDSTATION_CRM_TOKEN;
  else process.env.RDSTATION_CRM_TOKEN = ORIG;
});

function jsonResponse(body: unknown, status = 200): HttpResponse {
  return { status, ok: status >= 200 && status < 300, json: async () => body, text: async () => JSON.stringify(body) };
}

// httpGet fake paginado: página 1 com 2 contatos, página 2 vazia
function pagedHttpGet(pages: Record<number, unknown>): HttpGet {
  return async (url: string) => {
    const m = url.match(/[?&]page=(\d+)/);
    const page = m ? Number(m[1]) : 1;
    return jsonResponse(pages[page] ?? []);
  };
}

describe("rdStationConnector.isConfigured", () => {
  it("false sem RDSTATION_CRM_TOKEN", () => {
    delete process.env.RDSTATION_CRM_TOKEN;
    expect(rdStationConnector.isConfigured()).toBe(false);
  });
  it("true com token", () => {
    process.env.RDSTATION_CRM_TOKEN = "tok_123";
    expect(rdStationConnector.isConfigured()).toBe(true);
  });
});

describe("rdStationConnector.fetchLeads", () => {
  it("mapeia contatos da página para RawLeadRecord com a praça-alvo", async () => {
    process.env.RDSTATION_CRM_TOKEN = "tok_123";
    const httpGet = pagedHttpGet({
      1: [
        { id: "c1", name: "João Silva" },
        { id: "c2", name: "Beta Ltda" },
      ],
      2: [],
    });
    const { records, issues } = await rdStationConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(issues).toEqual([]);
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      externalCrmId: "c1",
      fullName: "João Silva",
      branchName: "Curitiba",
      personType: "pf",
      funnelStage: "lead_generated",
      leadStatus: "new",
      temperature: "warm",
    });
  });

  it("contato sem nome vira issue e é pulado", async () => {
    process.env.RDSTATION_CRM_TOKEN = "tok_123";
    const httpGet = pagedHttpGet({ 1: [{ id: "c1", name: "" }, { id: "c2", name: "Ok" }], 2: [] });
    const { records, issues } = await rdStationConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(records).toHaveLength(1);
    expect(records[0].fullName).toBe("Ok");
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });

  it("contato sem id vira issue e é pulado (sem id não há dedupe)", async () => {
    process.env.RDSTATION_CRM_TOKEN = "tok_123";
    const httpGet = pagedHttpGet({ 1: [{ name: "Sem Id" }], 2: [] });
    const { records, issues } = await rdStationConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(records).toHaveLength(0);
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });

  it("HTTP não-2xx gera issue e para a paginação", async () => {
    process.env.RDSTATION_CRM_TOKEN = "tok_123";
    const httpGet: HttpGet = async () => jsonResponse({ error: "unauthorized" }, 401);
    const { records, issues } = await rdStationConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(records).toHaveLength(0);
    expect(issues[0].message).toMatch(/401/);
  });

  it("respeita envelope { contacts: [...] } além de array puro", async () => {
    process.env.RDSTATION_CRM_TOKEN = "tok_123";
    const httpGet = pagedHttpGet({ 1: { contacts: [{ id: "c9", name: "Env" }] }, 2: { contacts: [] } });
    const { records } = await rdStationConnector.fetchLeads({ branchName: "Maringá", httpGet });
    expect(records).toHaveLength(1);
    expect(records[0].branchName).toBe("Maringá");
  });
});
