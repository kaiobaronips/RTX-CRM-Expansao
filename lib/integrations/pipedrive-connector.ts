import { defaultHttpGet } from "@/lib/integrations/http";
import type { HttpGet, ParseIssue, ParseResult, RawLeadRecord, RemoteLeadConnector } from "@/lib/integrations/types";
import { strOrNull } from "@/lib/integrations/connector-utils";

const BASE = "https://api.pipedrive.com/v1/persons";
const LIMIT = 100;
const MAX_PAGES = 50;

function isConfigured(): boolean {
  const t = process.env.PIPEDRIVE_API_TOKEN;
  return typeof t === "string" && t.trim() !== "";
}

async function fetchLeads({
  branchName,
  httpGet = defaultHttpGet,
}: {
  branchName: string;
  httpGet?: HttpGet;
}): Promise<ParseResult> {
  // NOTA: os nomes exatos dos campos de documento/cidade/estado do Pipedrive vêm de
  // custom fields e variam por conta; o mapeamento abaixo é tolerante (ausência → null)
  // e deve ser confirmado contra uma resposta real — a forma de id/name/data/pagination
  // é o essencial.
  const token = process.env.PIPEDRIVE_API_TOKEN ?? "";
  const records: RawLeadRecord[] = [];
  const issues: ParseIssue[] = [];
  let start = 0;

  for (let pageCount = 0; pageCount < MAX_PAGES; pageCount++) {
    // Token vai no header `x-api-token` (não na query string) — mantém a credencial
    // fora de access logs / Referer / mensagens de erro que ecoam a URL.
    const url = `${BASE}?start=${start}&limit=${LIMIT}`;
    const res = await httpGet(url, { "x-api-token": token, Accept: "application/json" });
    if (!res.ok) {
      issues.push({ row: -1, message: `Pipedrive retornou HTTP ${res.status}` });
      break;
    }

    const body = (await res.json()) as {
      data?: unknown[];
      additional_data?: { pagination?: { more_items_in_collection?: boolean; next_start?: number | null } };
    };
    const data = Array.isArray(body.data) ? body.data : [];
    if (data.length === 0) break;

    for (let i = 0; i < data.length; i++) {
      const p = data[i] as Record<string, unknown>;
      const globalRow = start + i + 1;

      const id = p.id;
      if (id === undefined || id === null || id === "") {
        issues.push({ row: globalRow, message: "Contato sem id" });
        continue;
      }

      const name = String(p.name ?? "").trim();
      if (name === "") {
        issues.push({ row: globalRow, message: "Contato sem nome" });
        continue;
      }

      records.push({
        externalCrmId: String(id),
        fullName: name,
        personType: "pf",
        documentNumber: strOrNull(p.document ?? p.cpf ?? p.cnpj),
        city: strOrNull(p.city),
        state: strOrNull(p.state),
        branchName,
        productName: null,
        funnelStage: "lead_generated",
        leadStatus: "new",
        temperature: "warm",
        nextAction: null,
        nextActionDate: null,
        origin: "Pipedrive",
        channel: null,
      });
    }

    const pg = body.additional_data?.pagination;
    if (pg?.more_items_in_collection && typeof pg.next_start === "number") {
      start = pg.next_start;
    } else {
      break;
    }
  }

  return { records, issues };
}

export const pipedriveConnector: RemoteLeadConnector = {
  key: "pipedrive",
  label: "Pipedrive",
  isConfigured,
  fetchLeads,
};
