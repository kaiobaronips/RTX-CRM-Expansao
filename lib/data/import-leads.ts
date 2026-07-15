import type { Sql } from "postgres";
import type { RawLeadRecord, ParseIssue } from "@/lib/integrations/types";

export type ImportLeadsInput = {
  records: RawLeadRecord[];
  issues?: ParseIssue[];
  source: string;
  actorId: string | null;
};

export type ImportResult = {
  runId: string;
  total: number;
  created: number;
  updated: number;
  skipped: number;
  errors: ParseIssue[];
};

export async function importLeads(db: Sql, input: ImportLeadsInput): Promise<ImportResult> {
  if (!input.source) {
    throw new Error("source é obrigatório");
  }

  return db.begin(async (tx) => {
    const branchRows = await tx`select id, lower(name) as name from public.branches`;
    const branchMap = new Map<string, string>(branchRows.map((r) => [r.name, r.id]));

    const productRows = await tx`select id, lower(name) as name from public.products`;
    const productMap = new Map<string, string>(productRows.map((r) => [r.name, r.id]));

    let created = 0;
    let updated = 0;
    let skipped = input.issues?.length ?? 0;
    const errors: ParseIssue[] = [...(input.issues ?? [])];

    for (const r of input.records) {
      const branchId = branchMap.get(r.branchName.toLowerCase());
      if (!branchId) {
        skipped++;
        errors.push({ row: -1, message: `Praça não encontrada: ${r.branchName}` });
        continue;
      }

      const productId = r.productName ? (productMap.get(r.productName.toLowerCase()) ?? null) : null;

      let existing: { id: string } | undefined;
      if (r.externalCrmId) {
        [existing] = await tx`
          select id from public.leads
          where source = ${input.source} and external_crm_id = ${r.externalCrmId}`;
      } else if (r.documentNumber) {
        [existing] = await tx`
          select id from public.leads
          where document_number = ${r.documentNumber}
            and branch_id = ${branchId}
            and source is not distinct from ${input.source}`;
      }

      if (existing) {
        await tx`
          update public.leads set
            full_name = ${r.fullName},
            person_type = ${r.personType},
            document_number = ${r.documentNumber},
            city = ${r.city},
            state = ${r.state},
            product_id = ${productId},
            funnel_stage = ${r.funnelStage},
            lead_status = ${r.leadStatus},
            temperature = ${r.temperature},
            next_action = ${r.nextAction},
            next_action_date = ${r.nextActionDate},
            origin = ${r.origin},
            channel = ${r.channel},
            external_crm_id = ${r.externalCrmId},
            source = ${input.source},
            last_synced_at = now(),
            updated_at = now()
          where id = ${existing.id}`;
        updated++;
      } else {
        await tx`
          insert into public.leads
            (full_name, person_type, document_number, city, state, branch_id, product_id,
             funnel_stage, lead_status, temperature, next_action, next_action_date,
             origin, channel, external_crm_id, source, last_synced_at)
          values
            (${r.fullName}, ${r.personType}, ${r.documentNumber}, ${r.city}, ${r.state}, ${branchId}, ${productId},
             ${r.funnelStage}, ${r.leadStatus}, ${r.temperature}, ${r.nextAction}, ${r.nextActionDate},
             ${r.origin}, ${r.channel}, ${r.externalCrmId}, ${input.source}, now())`;
        created++;
      }
    }

    const status = errors.length === 0 ? "success" : created + updated === 0 ? "failed" : "partial";
    // Total de linhas de entrada = criadas + atualizadas + ignoradas. Cobre tanto os
    // registros parseados (records) quanto as linhas descartadas no parse (issues), sem
    // dupla contagem dos records que foram ignorados (ex.: praça inexistente). Garante
    // que total === created + updated + skipped reconcilie na tela e no integration_runs.
    const total = created + updated + skipped;

    const [run] = await tx`
      insert into public.integration_runs
        (source, kind, status, rows_total, rows_created, rows_updated, rows_skipped, errors, started_at, finished_at, user_id)
      values
        (${input.source}, 'lead_import', ${status}, ${total}, ${created}, ${updated}, ${skipped}, ${tx.json(errors)}, now(), now(), ${input.actorId})
      returning id`;
    const runId = run.id;

    await tx`
      insert into public.audit_logs (user_id, resource, resource_id, action, new_value)
      values (${input.actorId}, 'integration_runs', ${runId}, 'import', ${tx.json({ source: input.source, created, updated, skipped })})`;

    return {
      runId,
      total,
      created,
      updated,
      skipped,
      errors,
    };
  });
}
