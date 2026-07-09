import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getStageProbabilities, updateStageProbabilities } from "@/lib/data/stage-probabilities";
import { STAGE_ORDER, stageProbability } from "@/lib/formulas/pipeline";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const PASSWORD = "stageprob-test-pass-1234";

const execEmail = "stageprob-exec@rtx.test";
const adminEmail = "stageprob-admin@rtx.test";

let execClient: SupabaseClient<Database>;
let adminClient: SupabaseClient<Database>;
let execUserId: string;
let adminUserId: string;

beforeAll(async () => {
  const admin = createAdminSupabase();

  const [execRole] = await sql`select id from public.roles where name='executive'`;
  const [adminRole] = await sql`select id from public.roles where name='admin'`;

  const { data: execUser, error: execErr } = await admin.auth.admin.createUser({
    email: execEmail,
    password: PASSWORD,
    email_confirm: true,
  });
  if (execErr || !execUser.user) throw execErr ?? new Error("falha ao criar usuário executivo de teste");
  execUserId = execUser.user.id;

  const { data: adminUser, error: adminErr } = await admin.auth.admin.createUser({
    email: adminEmail,
    password: PASSWORD,
    email_confirm: true,
  });
  if (adminErr || !adminUser.user) throw adminErr ?? new Error("falha ao criar usuário admin de teste");
  adminUserId = adminUser.user.id;

  await sql`insert into public.profiles (id, name, email, role_id) values (${execUserId},'Stageprob Exec',${execEmail},${execRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminUserId},'Stageprob Admin',${adminEmail},${adminRole.id})`;

  execClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const execSignIn = await execClient.auth.signInWithPassword({ email: execEmail, password: PASSWORD });
  if (execSignIn.error) throw execSignIn.error;

  adminClient = createClient<Database>(SUPABASE_URL, ANON_KEY);
  const adminSignIn = await adminClient.auth.signInWithPassword({ email: adminEmail, password: PASSWORD });
  if (adminSignIn.error) throw adminSignIn.error;
});

afterAll(async () => {
  await sql`delete from public.audit_logs where resource = 'stage_probabilities' and user_id in (${execUserId},${adminUserId})`;
  await sql`delete from auth.users where id in (${execUserId},${adminUserId})`;
  await sql.end();
});

describe("getStageProbabilities", () => {
  it("retorna mapa completo para todas as etapas mesmo com linha faltante na tabela (usa default)", async () => {
    const [before] = await sql`select probability from public.stage_probabilities where stage = 'proposal_sent'`;
    await sql`delete from public.stage_probabilities where stage = 'proposal_sent'`;
    try {
      const map = await getStageProbabilities(execClient);
      for (const stage of STAGE_ORDER) {
        expect(typeof map[stage]).toBe("number");
      }
      expect(map.proposal_sent).toBe(stageProbability("proposal_sent"));
    } finally {
      await sql`insert into public.stage_probabilities (stage, probability) values ('proposal_sent', ${before.probability})
        on conflict (stage) do update set probability = excluded.probability`;
    }
  });

  it("faz merge sobre os defaults com o valor persistido no banco", async () => {
    const [before] = await sql`select probability from public.stage_probabilities where stage = 'meeting_done'`;
    await sql`update public.stage_probabilities set probability = 0.42 where stage = 'meeting_done'`;
    try {
      const map = await getStageProbabilities(execClient);
      expect(map.meeting_done).toBe(0.42);
      expect(map.lead_generated).toBe(stageProbability("lead_generated"));
    } finally {
      await sql`update public.stage_probabilities set probability = ${before.probability} where stage = 'meeting_done'`;
    }
  });
});

describe("updateStageProbabilities", () => {
  it("rejeita etapa fora das 5 editáveis (closed_lost)", async () => {
    const res = await updateStageProbabilities(adminClient, [{ stage: "closed_lost", probability: 0.5 }]);
    expect(res).toHaveProperty("error");
  });

  it("rejeita probabilidade fora de [0,1]", async () => {
    const res = await updateStageProbabilities(adminClient, [{ stage: "qualified", probability: 1.5 }]);
    expect(res).toHaveProperty("error");
  });

  it("executivo (não-privilegiado) recebe erro de permissão e não persiste", async () => {
    const [before] = await sql`select probability from public.stage_probabilities where stage = 'proposal_sent'`;
    const res = await updateStageProbabilities(execClient, [{ stage: "proposal_sent", probability: 0.77 }]);
    expect(res).toEqual({ error: "Sem permissão para editar probabilidades." });
    const [after] = await sql`select probability from public.stage_probabilities where stage = 'proposal_sent'`;
    expect(Number(after.probability)).toBe(Number(before.probability));
  });

  it("admin persiste e audita (resource_id nulo, newValue com o mapa stage→probabilidade)", async () => {
    const [before] = await sql`select probability from public.stage_probabilities where stage = 'proposal_sent'`;
    try {
      const res = await updateStageProbabilities(adminClient, [{ stage: "proposal_sent", probability: 0.77 }]);
      expect(res).toEqual({ ok: true });

      const [row] = await sql`select probability from public.stage_probabilities where stage = 'proposal_sent'`;
      expect(Number(row.probability)).toBe(0.77);

      const [audit] = await sql`
        select * from public.audit_logs
        where resource = 'stage_probabilities' and user_id = ${adminUserId}
        order by created_at desc limit 1`;
      expect(audit.action).toBe("update");
      expect(audit.resource_id).toBeNull();
      expect(Number(audit.new_value.proposal_sent)).toBe(0.77);
    } finally {
      await sql`update public.stage_probabilities set probability = ${before.probability} where stage = 'proposal_sent'`;
    }
  });
});
