"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { importLeads, type ImportResult } from "@/lib/data/import-leads";
import { csvConnector } from "@/lib/integrations/csv-connector";
import { createServerSupabase } from "@/lib/supabase/server";
import { getRemoteConnector } from "@/lib/integrations/remote-registry";
import { syncRemoteConnector } from "@/lib/data/sync-connector";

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

export type SyncActionState = { ok?: true; error?: string; result?: ImportResult };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Sync de CRM externo é caminho privilegiado: requireRole ANTES de getDb(). */
export async function syncConnectorAction(
  _prev: SyncActionState,
  formData: FormData,
): Promise<SyncActionState> {
  let actorId: string;
  try {
    const profile = await requireRole(["admin", "direction"]);
    actorId = profile.id;
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") return { error: "Sem permissão." };
    throw err;
  }

  const connectorKey = String(formData.get("connectorKey") ?? "").trim();
  const connector = getRemoteConnector(connectorKey);
  if (!connector) return { error: "Conector inválido." };

  const branchId = String(formData.get("branchId") ?? "").trim();
  if (!UUID_RE.test(branchId)) return { error: "Escolha uma praça de destino." };

  const supabase = await createServerSupabase();
  const { data: branch, error: branchErr } = await supabase
    .from("branches").select("name").eq("id", branchId).single();
  if (branchErr || !branch) return { error: "Escolha uma praça de destino." };

  if (!connector.isConfigured()) {
    return { error: `Conector ${connector.label} não configurado.` };
  }

  try {
    const result = await syncRemoteConnector({ connector, branchName: branch.name, db: getDb(), actorId });
    revalidatePath("/integracoes");
    return { ok: true, result };
  } catch (err) {
    console.error("syncConnectorAction falhou:", err); // NUNCA logar o token
    return { error: `Falha ao sincronizar com ${connector.label}.` };
  }
}
