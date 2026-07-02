import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });
afterAll(async () => { await sql.end(); });

describe("migration 0001 core", () => {
  it("cria roles com os 3 papéis", async () => {
    const rows = await sql`select name from public.roles order by name`;
    expect(rows.map((r) => r.name)).toEqual(["admin", "direction", "executive"]);
  });
  it("semeia os 5 planos em products", async () => {
    const rows = await sql`select code from public.products order by code`;
    expect(rows.map((r) => r.code).sort()).toEqual(["D2", "EVOLVE", "PRIVATE", "PRO", "SELECT"]);
  });
  it("products tem term_days nulo para D+2", async () => {
    const [d2] = await sql`select term_days from public.products where code = 'D2'`;
    expect(d2.term_days).toBeNull();
  });
  it("trava os valores exatos dos 5 planos", async () => {
    // "Valores exatos" é constraint global: um typo no seed.sql deve quebrar o teste.
    // O driver postgres devolve colunas numeric como string, então normalizamos
    // com Number() dos dois lados antes de comparar.
    const rows = await sql`
      select code, term_days, term_label, min_investment, monthly_return_min, monthly_return_max
      from public.products
      order by code
    `;

    const expected = {
      D2:      { term_days: null, term_label: "Sem prazo", min_investment: 200000, monthly_return_min: 0.0100, monthly_return_max: 0.0140 },
      EVOLVE:  { term_days: 60,   term_label: "60 dias",   min_investment: 5000,   monthly_return_min: 0.0100, monthly_return_max: 0.0150 },
      PRIVATE: { term_days: 120,  term_label: "120 dias",  min_investment: 10000,  monthly_return_min: 0.0100, monthly_return_max: 0.0190 },
      PRO:     { term_days: 365,  term_label: "12 meses",  min_investment: 10000,  monthly_return_min: 0.0100, monthly_return_max: 0.0280 },
      SELECT:  { term_days: 548,  term_label: "18 meses",  min_investment: 50000,  monthly_return_min: 0.0100, monthly_return_max: 0.0350 },
    } as const;

    const actual = Object.fromEntries(
      rows.map((r) => [
        r.code,
        {
          term_days: r.term_days === null ? null : Number(r.term_days),
          term_label: r.term_label,
          min_investment: Number(r.min_investment),
          monthly_return_min: Number(r.monthly_return_min),
          monthly_return_max: Number(r.monthly_return_max),
        },
      ]),
    );

    expect(actual).toEqual(expected);
  });
});
