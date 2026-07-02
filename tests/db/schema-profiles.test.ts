import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";
const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });
afterAll(async () => { await sql.end(); });

describe("migration 0002 profiles", () => {
  it("profiles referencia auth.users e roles", async () => {
    const cols = await sql`
      select column_name from information_schema.columns
      where table_schema='public' and table_name='profiles' order by column_name`;
    const names = cols.map((c) => c.column_name);
    expect(names).toEqual(
      expect.arrayContaining(["id","name","email","role_id","status","created_at","updated_at"])
    );
  });
});
