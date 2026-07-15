import { CSV_TEMPLATE_HEADERS } from "@/lib/integrations/csv-connector";
import { getCurrentProfile } from "@/lib/auth/session";

const EXAMPLE_ROW = [
  "João Silva",
  "pf",
  "12345678900",
  "Curitiba",
  "PR",
  "Curitiba",
  "Evolve",
  "lead_generated",
  "new",
  "warm",
  "Ligar para agendar",
  "2026-08-01",
  "EXT-1",
  "Indicação",
  "WhatsApp",
];

function toCsvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export async function GET(): Promise<Response> {
  // Route handlers sob (dashboard)/ NÃO herdam o guard de sessão do layout e
  // o matcher do middleware não cobre este caminho (mesma lacuna corrigida em
  // /reports/export no M5) — este GET precisa se autoguardar explicitamente.
  const profile = await getCurrentProfile();
  if (!profile || (profile.role !== "admin" && profile.role !== "direction")) {
    return new Response("Não autorizado", { status: 401 });
  }

  const body =
    "﻿" +
    CSV_TEMPLATE_HEADERS.join(",") +
    "\r\n" +
    EXAMPLE_ROW.map(toCsvCell).join(",") +
    "\r\n";

  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="modelo-leads.csv"',
    },
  });
}
