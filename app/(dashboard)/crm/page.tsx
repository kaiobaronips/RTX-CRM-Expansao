import { createServerSupabase } from "@/lib/supabase/server";
import { ACTIVE_FUNNEL_STAGES, type FunnelStage } from "@/lib/formulas/pipeline";
import { FUNNEL_STAGE_LABELS } from "../leads/status";
import { OpportunityDialog } from "./opportunity-dialog";
import { OpportunityCard, type OpportunityCardData } from "./opportunity-card";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export default async function CrmPage() {
  const supabase = await createServerSupabase();

  const [opportunitiesRes, leadsRes, branchesRes, executivesRes, advisorsRes, productsRes] =
    await Promise.all([
      supabase
        .from("opportunities")
        .select(
          "id,lead_id,branch_id,executive_id,advisor_id,stage,potential_value,probability,expected_close_date,status",
        )
        .eq("status", "open"),
      supabase.from("leads").select("id,full_name,branch_id"),
      supabase.from("branches").select("id,name"),
      supabase.from("executives").select("id,name"),
      supabase.from("advisors").select("id,name,branch_id"),
      supabase.from("products").select("id,name").order("name"),
    ]);

  if (opportunitiesRes.error) console.error("crm: fetch opportunities falhou:", opportunitiesRes.error);
  if (leadsRes.error) console.error("crm: fetch leads falhou:", leadsRes.error);

  const opportunities = opportunitiesRes.data ?? [];
  const leads = leadsRes.data ?? [];
  const branches = branchesRes.data ?? [];
  const executives = executivesRes.data ?? [];
  const advisors = advisorsRes.data ?? [];
  const products = productsRes.data ?? [];

  const leadNameById = new Map(leads.map((l) => [l.id, l.full_name]));
  const executiveNameById = new Map(executives.map((e) => [e.id, e.name]));
  const advisorNameById = new Map(advisors.map((a) => [a.id, a.name]));
  const advisorsByBranchId = new Map<string, { id: string; name: string }[]>();
  for (const advisor of advisors) {
    const list = advisorsByBranchId.get(advisor.branch_id) ?? [];
    list.push({ id: advisor.id, name: advisor.name });
    advisorsByBranchId.set(advisor.branch_id, list);
  }

  const columns = ACTIVE_FUNNEL_STAGES.map((stage) => {
    const rows = opportunities
      .filter((o) => o.stage === stage)
      .map((o): OpportunityCardData => {
        const currentIndex = ACTIVE_FUNNEL_STAGES.indexOf(o.stage as FunnelStage);
        return {
          id: o.id,
          leadName: leadNameById.get(o.lead_id) ?? "—",
          branchId: o.branch_id,
          potentialValue: o.potential_value,
          probability: o.probability,
          expectedCloseDate: o.expected_close_date,
          executiveName: o.executive_id ? executiveNameById.get(o.executive_id) ?? null : null,
          advisorId: o.advisor_id,
          advisorName: o.advisor_id ? advisorNameById.get(o.advisor_id) ?? null : null,
          canPrev: currentIndex > 0,
          canNext: currentIndex < ACTIVE_FUNNEL_STAGES.length - 1,
        };
      });

    const total = rows.reduce((sum, r) => sum + r.potentialValue, 0);

    return { stage, rows, total };
  });

  return (
    <div className="flex flex-col min-h-full">
      <header className="h-16 shrink-0 flex items-center justify-between px-6 bg-[var(--bg-surface)] border-b border-[var(--border)]">
        <h1 className="text-[20px] font-bold text-[var(--text)]">CRM — Funil de Oportunidades</h1>
        <OpportunityDialog leads={leads} branches={branches} />
      </header>

      <div className="flex gap-4 overflow-x-auto p-6">
        {columns.map(({ stage, rows, total }) => (
          <div key={stage} className="flex flex-col min-w-[300px] shrink-0">
            <div className="bg-[var(--bg-surface)] border border-[var(--border)] px-3 py-2 flex items-center justify-between">
              <span className="text-[12px] font-semibold uppercase tracking-[0.28px] text-[var(--text-secondary)]">
                {FUNNEL_STAGE_LABELS[stage] ?? stage}{" "}
                <span className="text-[var(--text-muted)]">({rows.length})</span>
              </span>
              <span className="text-[12px] font-semibold text-[var(--text)]">
                {currency.format(total)}
              </span>
            </div>
            <div className="flex flex-col gap-2 p-2 border border-t-0 border-[var(--border)] flex-1">
              {rows.length === 0 ? (
                <p className="text-[12px] text-[var(--text-muted)] px-1 py-2">Sem oportunidades</p>
              ) : (
                rows.map((row) => (
                  <OpportunityCard
                    key={row.id}
                    opportunity={row}
                    products={products}
                    advisors={advisorsByBranchId.get(row.branchId) ?? []}
                  />
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
