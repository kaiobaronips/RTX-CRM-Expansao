import { describe, it, expect, beforeAll, afterAll } from "vitest";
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
});
