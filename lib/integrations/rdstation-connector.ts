import { defaultHttpGet } from "@/lib/integrations/http";
import type { HttpGet, ParseIssue, ParseResult, RawLeadRecord, RemoteLeadConnector } from "@/lib/integrations/types";

const BASE = "https://crm.rdstation.com/api/v1/contacts";
const LIMIT = 200;
const MAX_PAGES = 50;

function isConfigured(): boolean {
  const t = process.env.RDSTATION_CRM_TOKEN;
  return typeof t === "string" && t.trim() !== "";
}

function extractContacts(body: unknown): unknown[] {
  if (Array.isArray(body)) return body;
  const contacts = (body as { contacts?: unknown[] })?.contacts;
  return Array.isArray(contacts) ? contacts : [];
}

function strOrNull(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
  return s === "" ? null : s;
}

async function fetchLeads({
  branchName,
  httpGet = defaultHttpGet,
}: {
  branchName: string;
  httpGet?: HttpGet;
}): Promise<ParseResult> {
  // NOTA: os nomes exatos dos campos de documento/cidade/estado/fonte do RD Station
  // podem variar por conta; o mapeamento abaixo é tolerante (ausência → null) e deve
  // ser confirmado contra uma resposta real — a forma do envelope e de id/name é o essencial.
  const token = process.env.RDSTATION_CRM_TOKEN ?? "";
  const records: RawLeadRecord[] = [];
  const issues: ParseIssue[] = [];

  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = `${BASE}?token=${encodeURIComponent(token)}&page=${page}&limit=${LIMIT}`;
    const res = await httpGet(url);
    if (!res.ok) {
      issues.push({ row: -1, message: `RD Station retornou HTTP ${res.status}` });
      break;
    }

    const body = await res.json();
    const contacts = extractContacts(body);
    if (contacts.length === 0) break;

    for (let i = 0; i < contacts.length; i++) {
      const c = contacts[i] as Record<string, unknown>;
      const row = (page - 1) * LIMIT + i + 1;

      const id = c.id ?? c._id;
      if (!id) {
        issues.push({ row, message: "Contato sem id" });
        continue;
      }

      const name = String(c.name ?? "").trim();
      if (name === "") {
        issues.push({ row, message: "Contato sem nome" });
        continue;
      }

      records.push({
        externalCrmId: String(id),
        fullName: name,
        personType: "pf",
        documentNumber: strOrNull(c.cpf ?? c.cnpj ?? c.document),
        city: strOrNull(c.city),
        state: strOrNull(c.state),
        branchName,
        productName: null,
        funnelStage: "lead_generated",
        leadStatus: "new",
        temperature: "warm",
        nextAction: null,
        nextActionDate: null,
        origin: strOrNull(c.source) ?? "RD Station",
        channel: null,
      });
    }

    if (contacts.length < LIMIT) break;
  }

  return { records, issues };
}

export const rdStationConnector: RemoteLeadConnector = {
  key: "rdstation",
  label: "RD Station CRM",
  isConfigured,
  fetchLeads,
};
