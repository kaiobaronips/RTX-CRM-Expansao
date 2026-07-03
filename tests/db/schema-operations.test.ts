import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";
const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });
afterAll(async () => { await sql.end(); });

describe("migration 0003 operations", () => {
  it("cria as 4 tabelas operacionais", async () => {
    const rows = await sql`
      select table_name from information_schema.tables
      where table_schema='public' and table_name in ('branches','executives','advisors','goals')
      order by table_name`;
    expect(rows.map((r) => r.table_name)).toEqual(["advisors","branches","executives","goals"]);
  });
  it("aceita praça com 24 metas mensais", async () => {
    const [b] = await sql`insert into public.branches (name, tier) values ('Teste','A') returning id`;
    try {
      for (let m = 0; m < 24; m++) {
        await sql`insert into public.goals (branch_id, period_type, period_start, period_end, target_amount)
                  values (${b.id}, 'month', ${`2026-0${1}-01`}, ${`2026-0${1}-28`}, 1000)`;
      }
      const [{ count }] = await sql`select count(*)::int from public.goals where branch_id = ${b.id}`;
      expect(count).toBe(24);
    } finally {
      await sql`delete from public.branches where id = ${b.id}`;
    }
  });
});
