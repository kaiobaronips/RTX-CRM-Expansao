import type { Sql } from "postgres";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { EmailSender } from "@/lib/email/resend";
import { isoWeekRange } from "@/lib/formulas/weekly";
import { generateWeeklyReports } from "@/lib/data/weekly-reports";
import { sendWeeklyDigest } from "@/lib/data/weekly-digest";

export type GovernanceRunDeps = {
  db: Sql;
  supabase: SupabaseClient<Database>;
  sender: EmailSender | null;
  now: Date;
};

export type GovernanceRunResult = {
  weekStart: string;
  weekEnd: string;
  generated: number;
  digest: "sent" | "skipped_no_email" | "failed";
  recipients: number;
  error?: string;
};

/**
 * Execução automática da governança semanal. Roda na segunda de manhã e
 * processa a SEMANA QUE ACABOU — por isso a referência é "agora menos 7
 * dias" (construída por constructor numérico, nunca `new Date(string)`).
 *
 * Reusa `generateWeeklyReports` e `sendWeeklyDigest` sem alterá-los. A
 * auditoria é gravada AQUI, via `db` (caminho privilegiado), porque o
 * `logAudit` interno do digest depende de `supabase.auth.getUser()` e
 * retornaria cedo num contexto sem sessão — o envio automático ficaria sem
 * registro. `user_id` nulo = sistema; `trigger: "cron"` distingue do botão.
 */
export async function runWeeklyGovernance(
  deps: GovernanceRunDeps,
): Promise<GovernanceRunResult> {
  const { db, supabase, sender, now } = deps;

  const ref = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
  const { weekStart, weekEnd } = isoWeekRange(ref);

  const { generated } = await generateWeeklyReports(db, {
    weekStart,
    weekEnd,
    actorId: null,
  });

  let digest: GovernanceRunResult["digest"] = "skipped_no_email";
  let recipients = 0;
  let error: string | undefined;

  if (sender) {
    const sent = await sendWeeklyDigest({
      supabase,
      sender,
      week: weekStart,
      weekEnd,
      actorId: null,
    });
    if ("error" in sent) {
      digest = "failed";
      error = sent.error;
    } else {
      digest = "sent";
      recipients = sent.recipients;
    }
  }

  await db`
    insert into public.audit_logs (user_id, resource, resource_id, action, new_value)
    values (
      null, 'weekly_governance', null, 'cron',
      ${db.json({
        trigger: "cron",
        week_start: weekStart,
        week_end: weekEnd,
        generated,
        digest,
        recipients,
        ...(error ? { error } : {}),
      })}
    )`;

  return { weekStart, weekEnd, generated, digest, recipients, ...(error ? { error } : {}) };
}
