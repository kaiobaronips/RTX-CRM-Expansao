import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";
const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });
afterAll(async () => { await sql.end(); });

describe("migration 0004 audit", () => {
  it("audit_logs aceita registro jsonb", async () => {
    const [row] = await sql`
      insert into public.audit_logs (resource, action, new_value)
      values ('branches','create', ${sql.json({ name: 'X' })}) returning id, new_value`;
    expect(row.new_value).toEqual({ name: "X" });
    await sql`delete from public.audit_logs where id = ${row.id}`;
  });
});
