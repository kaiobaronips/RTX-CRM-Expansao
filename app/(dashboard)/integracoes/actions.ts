"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { importLeads, type ImportResult } from "@/lib/data/import-leads";
import { csvConnector } from "@/lib/integrations/csv-connector";

export type ImportActionState = { ok?: true; error?: string; result?: ImportResult };

/**
 * Importação de CSV é caminho privilegiado: requireRole ANTES de qualquer
 * getDb() (que conecta direto no Postgres e bypassa RLS).
 */
export async function importLeadsAction(
  _prev: ImportActionState,
  formData: FormData,
): Promise<ImportActionState> {
  let actorId: string;
  try {
    const profile = await requireRole(["admin", "direction"]);
    actorId = profile.id;
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return { error: "Sem permissão." };
    }
    throw err;
  }

  const file = formData.get("file");
  if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".csv") || file.size === 0) {
    return { error: "Envie um arquivo CSV." };
  }

  try {
    const text = await file.text();
    const { records, issues } = csvConnector.parse(text);
    const result = await importLeads(getDb(), {
      records,
      issues,
      source: "csv",
      actorId,
    });

    revalidatePath("/integracoes");
    return { ok: true, result };
  } catch (err) {
    console.error("importLeadsAction falhou:", err);
    return { error: "Falha ao importar." };
  }
}
