import { describe, it, expect } from "vitest";
import { csvConnector, CSV_TEMPLATE_HEADERS } from "@/lib/integrations/csv-connector";

const HEADER = CSV_TEMPLATE_HEADERS.join(",");

describe("csvConnector.parse", () => {
  it("mapeia uma linha válida com defaults e id externo", () => {
    const csv = `${HEADER}\nJoão Silva,pf,12345678900,Curitiba,PR,Curitiba,Evolve,,,,Ligar,2026-08-01,EXT-9,Indicação,WhatsApp`;
    const { records, issues } = csvConnector.parse(csv);
    expect(issues).toEqual([]);
    expect(records).toHaveLength(1);
    const r = records[0];
    expect(r.fullName).toBe("João Silva");
    expect(r.personType).toBe("pf");
    expect(r.branchName).toBe("Curitiba");
    expect(r.externalCrmId).toBe("EXT-9");
    expect(r.funnelStage).toBe("lead_generated"); // default (coluna vazia)
    expect(r.leadStatus).toBe("new");
    expect(r.temperature).toBe("warm");
    expect(r.nextActionDate).toBe("2026-08-01");
  });

  it("respeita aspas com vírgula/quebra de linha", () => {
    const csv = `${HEADER}\n"Silva, Maria",pj,,"São Paulo",SP,Curitiba,,,,,,,,,`;
    const { records } = csvConnector.parse(csv);
    expect(records[0].fullName).toBe("Silva, Maria");
    expect(records[0].personType).toBe("pj");
    expect(records[0].city).toBe("São Paulo");
  });

  it("linha sem obrigatório (nome/praca/tipo) vira ParseIssue e é pulada", () => {
    const csv = `${HEADER}\n,pf,,Curitiba,PR,Curitiba,,,,,,,,,\nJoão,xx,,,,,,,,,,,,,`;
    const { records, issues } = csvConnector.parse(csv);
    expect(records).toHaveLength(0);
    expect(issues.length).toBeGreaterThanOrEqual(2); // nome ausente; tipo inválido
  });

  it("valor inválido de CHECK (etapa_funil) vira ParseIssue e pula a linha", () => {
    const csv = `${HEADER}\nJoão,pf,,Curitiba,PR,Curitiba,,etapa_inexistente,,,,,,,`;
    const { records, issues } = csvConnector.parse(csv);
    expect(records).toHaveLength(0);
    expect(issues[0].message).toMatch(/etapa/i);
  });

  it("data inválida vira ParseIssue e pula a linha", () => {
    const csv = `${HEADER}\nJoão,pf,,Curitiba,PR,Curitiba,,,,,,2026-13-40,,,`;
    const { records, issues } = csvConnector.parse(csv);
    expect(records).toHaveLength(0);
    expect(issues[0].message).toMatch(/data/i);
  });
});
