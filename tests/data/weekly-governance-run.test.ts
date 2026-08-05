import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { runWeeklyGovernance } from "@/lib/data/weekly-governance-run";
import type { EmailSender } from "@/lib/email/resend";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

// client service-role: o digest precisa ler sem sessão, igual ao cron em produção
const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } },
);

// "agora" fixo numa segunda-feira: a semana encerrada é 2026-07-20..2026-07-26
const NOW = new Date(2026, 6, 27, 8, 0, 0); // 27/07/2026, segunda
const PREV_WEEK_START = "2026-07-20";
const PREV_WEEK_END = "2026-07-26";

function fakeSender(behavior: "ok" | "fail"): EmailSender {
  return {
    async send() {
      return behavior === "ok" ? { ok: true } : { error: "SMTP caiu" };
    },
  };
}

let branchId: string, adminUserId: string;

beforeAll(async () => {
  const [u] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'cron-admin@rtx.test') returning id`;
  adminUserId = u.id;
  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  await sql`insert into public.profiles (id, name, email, role_id, status)
            values (${adminUserId},'Cron Admin','cron-admin@rtx.test',${adminRole.id},'active')`;

  const [b] = await sql`insert into public.branches (name, tier, status) values ('Cron Praça','A','active') returning id`;
  branchId = b.id;
  await sql`insert into public.goals (branch_id, period_type, period_start, period_end, target_amount)
            values (${branchId}, 'month', '2026-07-01', '2026-07-31', 1000000)`;
});

beforeEach(async () => {
  await sql`delete from public.weekly_reports where branch_id = ${branchId}`;
  await sql`delete from public.audit_logs where resource = 'weekly_governance'`;
});

afterAll(async () => {
  await sql`delete from public.weekly_reports where branch_id = ${branchId}`;
  await sql`delete from public.audit_logs where resource = 'weekly_governance'`;
  await sql`delete from public.goals where branch_id = ${branchId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from public.profiles where id = ${adminUserId}`;
  await sql`delete from auth.users where email = 'cron-admin@rtx.test'`;
  await sql.end();
});

describe("runWeeklyGovernance", () => {
  it("processa a SEMANA ENCERRADA, não a corrente", async () => {
    const res = await runWeeklyGovernance({ db: sql, supabase, sender: null, now: NOW });
    expect(res.weekStart).toBe(PREV_WEEK_START);
    expect(res.weekEnd).toBe(PREV_WEEK_END);
  });

  it("gera o one-pager e pula o envio quando não há sender", async () => {
    const res = await runWeeklyGovernance({ db: sql, supabase, sender: null, now: NOW });
    expect(res.generated).toBeGreaterThan(0);
    expect(res.digest).toBe("skipped_no_email");
    expect(res.recipients).toBe(0);

    const rows = await sql`
      select id from public.weekly_reports
      where branch_id = ${branchId} and week_start = ${PREV_WEEK_START}`;
    expect(rows.length).toBe(1);
  });

  it("envia o digest quando há sender", async () => {
    const res = await runWeeklyGovernance({
      db: sql, supabase, sender: fakeSender("ok"), now: NOW,
    });
    expect(res.digest).toBe("sent");
    expect(res.recipients).toBeGreaterThan(0);
  });

  it("falha de envio NÃO derruba a execução — o one-pager permanece", async () => {
    const res = await runWeeklyGovernance({
      db: sql, supabase, sender: fakeSender("fail"), now: NOW,
    });
    expect(res.digest).toBe("failed");
    expect(res.error).toBeTruthy();
    expect(res.generated).toBeGreaterThan(0);

    const rows = await sql`
      select id from public.weekly_reports
      where branch_id = ${branchId} and week_start = ${PREV_WEEK_START}`;
    expect(rows.length).toBe(1);
  });

  it("audita com trigger cron", async () => {
    await runWeeklyGovernance({ db: sql, supabase, sender: null, now: NOW });
    const rows = await sql`
      select action, new_value, user_id from public.audit_logs
      where resource = 'weekly_governance' order by created_at desc limit 1`;
    expect(rows.length).toBe(1);
    expect(rows[0].action).toBe("cron");
    expect(rows[0].user_id).toBeNull();
    expect(rows[0].new_value.trigger).toBe("cron");
    expect(rows[0].new_value.week_start).toBe(PREV_WEEK_START);
  });

  it("reexecutar a mesma semana é idempotente", async () => {
    await runWeeklyGovernance({ db: sql, supabase, sender: null, now: NOW });
    await runWeeklyGovernance({ db: sql, supabase, sender: null, now: NOW });
    const rows = await sql`
      select id from public.weekly_reports
      where branch_id = ${branchId} and week_start = ${PREV_WEEK_START}`;
    expect(rows.length).toBe(1);
  });
});
