import type { Sql } from "postgres";
import type { RemoteLeadConnector } from "@/lib/integrations/types";
import { importLeads, type ImportResult } from "@/lib/data/import-leads";

export async function syncRemoteConnector(input: {
  connector: RemoteLeadConnector;
  branchName: string;
  db: Sql;
  actorId: string | null;
}): Promise<ImportResult> {
  const { records, issues } = await input.connector.fetchLeads({ branchName: input.branchName });
  return importLeads(input.db, {
    records,
    issues,
    source: input.connector.key,
    actorId: input.actorId,
  });
}
