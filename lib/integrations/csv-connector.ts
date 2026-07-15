import type { LeadSourceConnector, ParseIssue, RawLeadRecord } from "@/lib/integrations/types";

// Cabeçalho canônico do template CSV — fonte única de verdade para ordem de
// colunas. O endpoint de download do template (Task 4) importa esta constante.
export const CSV_TEMPLATE_HEADERS = [
  "nome_completo",
  "tipo_pessoa",
  "documento",
  "cidade",
  "estado",
  "praca",
  "produto",
  "etapa_funil",
  "status",
  "temperatura",
  "proximo_passo",
  "data_proximo_passo",
  "id_externo",
  "origem",
  "canal",
];

// Espelham os CHECKs da tabela `leads` (migração 0007).
const FUNNEL_STAGES = [
  "lead_generated",
  "qualified",
  "meeting_done",
  "proposal_sent",
  "closed_won",
  "closed_lost",
] as const;

const LEAD_STATUSES = [
  "new",
  "qualifying",
  "qualified",
  "meeting_scheduled",
  "meeting_done",
  "proposal_sent",
  "negotiating",
  "contract_sent",
  "contract_signed",
  "integralized",
  "active",
  "lost",
  "inactive",
  "redeemed",
] as const;

const TEMPERATURES = ["cold", "warm", "hot"] as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parser CSV RFC 4180 dependency-free: respeita campos entre aspas duplas,
 * escape `""` dentro de aspas, vírgula e quebras de linha (`\n`/`\r\n`)
 * dentro de campos entre aspas.
 */
function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  const len = input.length;

  const pushField = () => {
    row.push(field);
    field = "";
  };
  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
  };

  while (i < len) {
    const char = input[i];

    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += char;
      i += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }

    if (char === ",") {
      pushField();
      i += 1;
      continue;
    }

    if (char === "\r") {
      // Trata \r\n e \r isolado como quebra de linha.
      if (input[i + 1] === "\n") {
        i += 1;
      }
      pushRow();
      i += 1;
      continue;
    }

    if (char === "\n") {
      pushRow();
      i += 1;
      continue;
    }

    field += char;
    i += 1;
  }

  // Última linha (sem quebra de linha final).
  if (field.length > 0 || row.length > 0) {
    pushRow();
  }

  return rows;
}

function isDateValid(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  return true;
}

function toNullableTrim(value: string | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function parse(input: string): ParseResultLocal {
  const rows = parseCsv(input).filter((r) => r.some((cell) => cell.trim() !== ""));
  if (rows.length === 0) {
    return { records: [], issues: [] };
  }

  const headerRow = rows[0].map((h) => h.trim());
  const dataRows = rows.slice(1);

  const records: RawLeadRecord[] = [];
  const issues: ParseIssue[] = [];

  dataRows.forEach((cells, idx) => {
    const rowNumber = idx + 1; // índice 1-based da linha de dados
    const byName: Record<string, string> = {};
    headerRow.forEach((name, colIdx) => {
      byName[name] = cells[colIdx] ?? "";
    });

    const fullName = toNullableTrim(byName["nome_completo"]);
    if (!fullName) {
      issues.push({ row: rowNumber, message: "Nome obrigatório" });
      return;
    }

    const personTypeRaw = toNullableTrim(byName["tipo_pessoa"]);
    if (personTypeRaw !== "pf" && personTypeRaw !== "pj") {
      issues.push({ row: rowNumber, message: "Tipo de pessoa inválido" });
      return;
    }

    const branchName = toNullableTrim(byName["praca"]);
    if (!branchName) {
      issues.push({ row: rowNumber, message: "Praça obrigatória" });
      return;
    }

    const funnelStageRaw = toNullableTrim(byName["etapa_funil"]);
    let funnelStage: string;
    if (funnelStageRaw === null) {
      funnelStage = "lead_generated";
    } else if ((FUNNEL_STAGES as readonly string[]).includes(funnelStageRaw)) {
      funnelStage = funnelStageRaw;
    } else {
      issues.push({ row: rowNumber, message: "Etapa de funil inválida" });
      return;
    }

    const statusRaw = toNullableTrim(byName["status"]);
    let leadStatus: string;
    if (statusRaw === null) {
      leadStatus = "new";
    } else if ((LEAD_STATUSES as readonly string[]).includes(statusRaw)) {
      leadStatus = statusRaw;
    } else {
      issues.push({ row: rowNumber, message: "Status inválido" });
      return;
    }

    const temperatureRaw = toNullableTrim(byName["temperatura"]);
    let temperature: string;
    if (temperatureRaw === null) {
      temperature = "warm";
    } else if ((TEMPERATURES as readonly string[]).includes(temperatureRaw)) {
      temperature = temperatureRaw;
    } else {
      issues.push({ row: rowNumber, message: "Temperatura inválida" });
      return;
    }

    const nextActionDateRaw = toNullableTrim(byName["data_proximo_passo"]);
    let nextActionDate: string | null;
    if (nextActionDateRaw === null) {
      nextActionDate = null;
    } else if (isDateValid(nextActionDateRaw)) {
      nextActionDate = nextActionDateRaw;
    } else {
      issues.push({ row: rowNumber, message: "Data inválida" });
      return;
    }

    const record: RawLeadRecord = {
      externalCrmId: toNullableTrim(byName["id_externo"]),
      fullName,
      personType: personTypeRaw,
      documentNumber: toNullableTrim(byName["documento"]),
      city: toNullableTrim(byName["cidade"]),
      state: toNullableTrim(byName["estado"]),
      branchName,
      productName: toNullableTrim(byName["produto"]),
      funnelStage,
      leadStatus,
      temperature,
      nextAction: toNullableTrim(byName["proximo_passo"]),
      nextActionDate,
      origin: toNullableTrim(byName["origem"]),
      channel: toNullableTrim(byName["canal"]),
    };

    records.push(record);
  });

  return { records, issues };
}

type ParseResultLocal = { records: RawLeadRecord[]; issues: ParseIssue[] };

export const csvConnector: LeadSourceConnector = {
  key: "csv",
  label: "Arquivo CSV",
  parse,
};
