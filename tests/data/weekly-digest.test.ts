import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { sendWeeklyDigest } from "@/lib/data/weekly-digest";
import type { EmailSender } from "@/lib/email/resend";
import { formatDateBR } from "@/lib/format";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const PASSWORD = "weeklydigest-test-pass-1234";

const adminEmail = "weeklydigest-admin@rtx.test";
const directionEmail = "weeklydigest-direction@rtx.test";

// Semana isolada, não usada por nenhum outro teste de integração.
const WEEK_START = "2026-09-07";
const WEEK_END = "2026-09-13";
const NO_REPORT_WEEK_START = "2026-09-14";
const NO_REPORT_WEEK_END = "2026-09-20";

let adminClient: SupabaseClient<Database>;
let adminUserId: string;
let directionUserId: string;
let branchId: string;
let weeklyReportId: string;
let decisionId: string;

beforeAll(async () => {
  const admin = createAdminSupabase();

  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  const [directionRole] = await sql`select id from public.roles where name='direction'`;

  const { data: adminUser, error: adminErr } = await admin.auth.admin.createUser({
    email: adminEmail,
    password: PASSWORD,
    email_confirm: true,
  });
  if (adminErr || !adminUser.user) throw adminErr ?? new Error("falha ao criar usuário admin de teste");
  adminUserId = adminUser.user.id;

  const { data: directionUser, error: directionErr } = await admin.auth.admin.createUser({
    email: directionEmail,
    password: PASSWORD,
    email_confirm: true,
  });
  if (directionErr || !directionUser.user) throw directionErr ?? new Error("falha ao criar usuário direção de teste");
  directionUserId = directionUser.user.id;

  await sql`insert into public.profiles (id, name, email, role_id, status) values (${adminUserId},'Weeklydigest Admin',${adminEmail},${adminRole.id},'active')`;
  await sql`insert into public.profiles (id, name, email, role_id, status) values (${directionUserId},'Weeklydigest Direction',${directionEmail},${directionRole.id},'active')`;

  const [branch] = await sql`
    insert into public.branches (name, tier, status)
    values ('Digest Data Praça', 'A', 'active')
    returning id`;
  branchId = branch.id;

  const [report] = await sql`
    insert into public.weekly_reports
      (branch_id, week_start, week_end, monthly_goal, weekly_target, realized_amount,
       achievement_percentage, open_pipeline, traffic_light_status)
    values
      (${branchId}, ${WEEK_START}, ${WEEK_END}, 100000, 25000, 20000, 0.8, 50000, 'yellow')
    returning id`;
  weeklyReportId = report.id;

  const [decision] = await sql`
    insert into public.governance_decisions
      (week_start, branch_id, decision, responsible_user_id, next_step, due_date, status)
    values
      (${WEEK_START}, ${branchId}, 'Reforçar prospecção', ${adminUserId}, 'Agendar reuniões', ${WEEK_END}, 'open')
    returning id`;
  decisionId = decision.id;

  adminClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const adminSignIn = await adminClient.auth.signInWithPassword({ email: adminEmail, password: PASSWORD });
  if (adminSignIn.error) throw adminSignIn.error;
});

afterAll(async () => {
  await sql`delete from public.audit_logs where resource = 'weekly_digest' and user_id = ${adminUserId}`;
  await sql`delete from public.governance_decisions where id = ${decisionId}`;
  await sql`delete from public.weekly_reports where id = ${weeklyReportId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from auth.users where id in (${adminUserId},${directionUserId})`;
  await sql.end();
});

describe("sendWeeklyDigest", () => {
  it("com one-pager + destinatários: envia, retorna recipients>=2 e audita 'email'", async () => {
    const sent: { to: string[]; subject: string; html: string }[] = [];
    const fake: EmailSender = {
      async send(msg) {
        sent.push(msg);
        return { ok: true };
      },
    };

    const res = await sendWeeklyDigest({
      supabase: adminClient,
      sender: fake,
      week: WEEK_START,
      weekEnd: WEEK_END,
      actorId: adminUserId,
    });

    expect(res).toHaveProperty("ok", true);
    if (!("ok" in res)) throw new Error("esperava sucesso");
    expect(res.recipients).toBeGreaterThanOrEqual(2);

    expect(sent.length).toBe(1);
    expect(sent[0].to).toContain(adminEmail);
    expect(sent[0].to).toContain(directionEmail);
    expect(sent[0].subject).toContain(formatDateBR(WEEK_START));
    expect(sent[0].html).toContain("Digest Data Praça");

    const [audit] = await sql`
      select * from public.audit_logs
      where resource = 'weekly_digest' and action = 'email'
      order by created_at desc limit 1`;
    expect(audit).toBeTruthy();
    expect(audit.resource_id).toBeNull();
    expect(audit.new_value.week).toBe(WEEK_START);
  });

  it("semana sem one-pager: retorna erro e não envia", async () => {
    const sent: { to: string[]; subject: string; html: string }[] = [];
    const fake: EmailSender = {
      async send(msg) {
        sent.push(msg);
        return { ok: true };
      },
    };

    const res = await sendWeeklyDigest({
      supabase: adminClient,
      sender: fake,
      week: NO_REPORT_WEEK_START,
      weekEnd: NO_REPORT_WEEK_END,
      actorId: adminUserId,
    });

    expect(res).toHaveProperty("error");
    if (!("error" in res)) throw new Error("esperava erro");
    expect(res.error).toMatch(/one-pager|Gere/i);
    expect(sent.length).toBe(0);
  });
});
