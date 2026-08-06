import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/lib/db";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getEmailSender } from "@/lib/email/resend";
import { runWeeklyGovernance } from "@/lib/data/weekly-governance-run";

export const dynamic = "force-dynamic";

/** Comparação em tempo constante — evita vazar o segredo por timing. */
function secretMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Execução semanal automática da governança (Vercel Cron, segunda 11:00 UTC).
 * Rotas em `app/api/` NÃO são cobertas pelo layout-guard de `(dashboard)`
 * nem pelo matcher do middleware — por isso o guard é próprio e explícito.
 * O segredo é conferido ANTES de qualquer conexão a banco, mesmo princípio
 * do `requireRole` antes de `getDb()` nas server actions.
 */
export async function GET(request: Request): Promise<Response> {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return Response.json({ error: "Cron não configurado." }, { status: 503 });
  }

  const header = request.headers.get("authorization") ?? "";
  const provided = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!provided || !secretMatches(provided, expected)) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const result = await runWeeklyGovernance({
      db: getDb(),
      supabase: createAdminSupabase(),
      sender: getEmailSender(),
      now: new Date(),
    });
    return Response.json(result, { status: 200 });
  } catch (err) {
    // nunca logar o objeto cru nem o segredo
    console.error("cron weekly-governance falhou:", err instanceof Error ? err.message : "erro");
    return Response.json({ error: "Falha na execução." }, { status: 500 });
  }
}
