import { getReport } from "@/lib/reports/registry";
import { parseReportFilters } from "@/lib/reports/filters";
import { toCsv } from "@/lib/export/csv";
import { toXlsx } from "@/lib/export/xlsx";
import { createServerSupabase } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/session";

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Data corrente `YYYY-MM-DD`, derivada via constructor numérico do Date (nunca de string). */
function todayStamp(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export async function GET(request: Request): Promise<Response> {
  // Route handlers NÃO são embrulhados pelo layout de `(dashboard)` (que faz o
  // guard de sessão das páginas), e o matcher do middleware não cobre /reports.
  // A RLS já impede vazamento (sem sessão = relatório vazio), mas guardamos a
  // borda explicitamente para o endpoint de exportação de dados.
  const profile = await getCurrentProfile();
  if (!profile) {
    return new Response("Não autorizado", { status: 401 });
  }

  const url = new URL(request.url);
  const sp = url.searchParams;

  const def = getReport(sp.get("report") ?? "");
  if (!def) {
    return new Response("Relatório inválido", { status: 400 });
  }

  const format = sp.get("format");
  if (format !== "csv" && format !== "xlsx") {
    return new Response("Formato inválido", { status: 400 });
  }

  const filters = parseReportFilters(sp, def);

  const supabase = await createServerSupabase();
  const result = await def.run(supabase, filters);

  const stamp = todayStamp();

  if (format === "csv") {
    const body = "﻿" + toCsv(result);
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${def.key}-${stamp}.csv"`,
      },
    });
  }

  const buf = await toXlsx(result);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${def.key}-${stamp}.xlsx"`,
    },
  });
}
