import { describe, it, expect } from "vitest";
import { toCsv } from "@/lib/export/csv";
import type { ReportResult } from "@/lib/reports/types";

const result: ReportResult = {
  columns: [
    { key: "name", header: "Nome" },
    { key: "amount", header: "Valor", format: "currency" },
  ],
  rows: [
    { name: "Ana, Souza", amount: 1000 },
    { name: 'Aspas "duplas"', amount: null },
    { name: "Quebra\nlinha", amount: 2000 },
  ],
};

describe("toCsv", () => {
  it("gera cabeçalho + linhas com escaping RFC 4180 e valores numéricos crus", () => {
    const csv = toCsv(result);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("Nome,Valor");
    expect(lines[1]).toBe('"Ana, Souza",1000');
    expect(lines[2]).toBe('"Aspas ""duplas""",');
    expect(lines[3]).toBe('"Quebra\nlinha",2000');
  });
});
