import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { renderWeeklyDigestEmail, type DigestRow, type DigestDecision } from "@/lib/email/weekly-digest-html";
import type { EmailSender } from "@/lib/email/resend";
import { logAudit } from "@/lib/data/audit";

export type SendWeeklyDigestInput = {
  supabase: SupabaseClient<Database>;
  sender: EmailSender;
  week: string;
  weekEnd: string;
  actorId: string | null;
};

/**
 * Monta e envia o digest semanal (one-pager + decisões) para admin/diretoria
 * ativos. Puramente orquestrador: lê via `supabase` (RLS-scoped), renderiza
 * com `renderWeeklyDigestEmail`, envia via `sender` injetado (nunca chama a
 * rede diretamente — testável com um fake) e audita o envio.
 */
export async function sendWeeklyDigest(
  input: SendWeeklyDigestInput,
): Promise<{ ok: true; recipients: number } | { error: string }> {
  const { supabase, sender, week, weekEnd } = input;

  const reportsRes = await supabase
    .from("weekly_reports")
    .select(
      "branch_id, weekly_target, realized_amount, achievement_percentage, open_pipeline, traffic_light_status, branches(name)",
    )
    .eq("week_start", week);

  if (reportsRes.error) {
    console.error("sendWeeklyDigest: falha ao carregar one-pager:", reportsRes.error);
    return { error: "Falha ao carregar o one-pager." };
  }
  if (!reportsRes.data || reportsRes.data.length === 0) {
    return { error: "Sem one-pager para esta semana. Gere primeiro." };
  }

  const rows: DigestRow[] = reportsRes.data.map((r) => {
    const b = r.branches as { name: string } | { name: string }[] | null;
    const branchName = Array.isArray(b) ? (b[0]?.name ?? "—") : (b?.name ?? "—");
    return {
      branchName,
      weeklyTarget: Number(r.weekly_target),
      realizedAmount: Number(r.realized_amount),
      achievementPercentage: r.achievement_percentage === null ? null : Number(r.achievement_percentage),
      openPipeline: Number(r.open_pipeline),
      trafficLightStatus: r.traffic_light_status as DigestRow["trafficLightStatus"],
    };
  });

  const decisionsRes = await supabase
    .from("governance_decisions")
    .select(
      "decision, next_step, due_date, status, branches(name), responsible:profiles!governance_decisions_responsible_user_id_fkey(name)",
    )
    .eq("week_start", week)
    .order("created_at");

  let decisions: DigestDecision[] = [];
  if (decisionsRes.error) {
    console.error("sendWeeklyDigest: falha ao carregar decisões:", decisionsRes.error);
  } else {
    decisions = (decisionsRes.data ?? []).map((r) => {
      const b = r.branches as { name: string } | { name: string }[] | null;
      const branchName = Array.isArray(b) ? (b[0]?.name ?? null) : (b?.name ?? null);
      const resp = r.responsible as { name: string } | { name: string }[] | null;
      const responsibleName = Array.isArray(resp) ? (resp[0]?.name ?? null) : (resp?.name ?? null);
      return {
        decision: r.decision,
        branchName,
        responsibleName,
        nextStep: r.next_step,
        dueDate: r.due_date,
        status: r.status,
      };
    });
  }

  const { data: roleRows } = await supabase.from("roles").select("id,name").in("name", ["admin", "direction"]);
  const roleIds = (roleRows ?? []).map((r) => r.id);

  const recipients: string[] = [];
  if (roleIds.length > 0) {
    const { data: profileRows } = await supabase
      .from("profiles")
      .select("email, status, role_id")
      .in("role_id", roleIds)
      .eq("status", "active");

    const seen = new Set<string>();
    for (const p of profileRows ?? []) {
      if (p.email && !seen.has(p.email)) {
        seen.add(p.email);
        recipients.push(p.email);
      }
    }
  }

  if (recipients.length === 0) {
    return { error: "Nenhum destinatário (admin/diretoria) ativo." };
  }

  const { subject, html } = renderWeeklyDigestEmail({ week, weekEnd, rows, decisions });

  const r = await sender.send({ to: recipients, subject, html });
  if ("error" in r) {
    return { error: "Falha ao enviar: " + r.error };
  }

  await logAudit(supabase, {
    resource: "weekly_digest",
    resourceId: null,
    action: "email",
    newValue: { week, recipients: recipients.length },
  });

  return { ok: true, recipients: recipients.length };
}
