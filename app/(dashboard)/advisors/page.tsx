import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { formatDateBR } from "@/lib/format";
import { Panel } from "@/components/ui/panel";
import { PageHeader } from "@/components/ui/page-header";
import { Chip } from "@/components/ui/chip";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { SemaforoChip } from "@/components/ui/semaforo-chip";
import { computeSemaforo } from "@/lib/data/semaforo-status";
import { weeklyStreakByBranch } from "@/lib/data/weekly-streak";
import type { ContribAttr } from "@/lib/formulas/metas";
import type { OppLike } from "@/lib/formulas/forecast";
import type { Semaforo } from "@/lib/formulas/semaforo";
import { AdvisorDialog, type AdvisorRecord } from "./advisor-dialog";
import { ADVISOR_STATUS_LABELS, ADVISOR_STATUS_TONES, formatAdvisorCommission } from "./status";

type AdvisorRow = AdvisorRecord & {
  branchName: string;
  executiveName: string;
  semaforo: Semaforo;
};

export default async function AdvisorsPage() {
  const supabase = await createServerSupabase();
  const ref = new Date();

  const [advisorsRes, branchesRes, executivesRes, goalsRes, contribsRes, oppsRes] =
    await Promise.all([
      supabase
        .from("advisors")
        .select("id,name,branch_id,executive_id,status,onboarding_start_date,commission_rate")
        .order("name"),
      supabase.from("branches").select("id,name").order("name"),
      supabase.from("executives").select("id,name,branch_id").order("name"),
      supabase
        .from("goals")
        .select("advisor_id,period_start,target_amount")
        .eq("period_type", "month")
        .not("advisor_id", "is", null)
        .is("executive_id", null)
        .order("period_start"),
      supabase
        .from("capital_contributions")
        .select("amount,contribution_date,branch_id,executive_id,advisor_id")
        .not("advisor_id", "is", null),
      supabase
        .from("opportunities")
        .select("potential_value,stage,status,branch_id,executive_id,advisor_id")
        .eq("status", "open")
        .not("advisor_id", "is", null),
    ]);

  if (advisorsRes.error) console.error("advisors: falha ao buscar assessores", advisorsRes.error);
  if (branchesRes.error) console.error("advisors: falha ao buscar praças", branchesRes.error);
  if (executivesRes.error) console.error("advisors: falha ao buscar executivos", executivesRes.error);
  if (goalsRes.error) console.error("advisors: falha ao buscar metas", goalsRes.error);
  if (contribsRes.error) console.error("advisors: falha ao buscar aportes", contribsRes.error);
  if (oppsRes.error) console.error("advisors: falha ao buscar oportunidades", oppsRes.error);

  const branches = branchesRes.data ?? [];
  const executives = executivesRes.data ?? [];

  const branchNameById = new Map(branches.map((b) => [b.id, b.name]));
  const executiveNameById = new Map(executives.map((e) => [e.id, e.name]));

  const goalsByAdvisor = new Map<string, { periodStart: string; targetAmount: number }[]>();
  for (const g of goalsRes.data ?? []) {
    if (!g.advisor_id) continue;
    const list = goalsByAdvisor.get(g.advisor_id) ?? [];
    list.push({ periodStart: g.period_start, targetAmount: Number(g.target_amount) });
    goalsByAdvisor.set(g.advisor_id, list);
  }
  const contribsByAdvisor = new Map<string, ContribAttr[]>();
  for (const c of contribsRes.data ?? []) {
    if (!c.advisor_id) continue;
    const list = contribsByAdvisor.get(c.advisor_id) ?? [];
    list.push({
      amount: Number(c.amount),
      contributionDate: c.contribution_date,
      branchId: c.branch_id,
      executiveId: c.executive_id,
      advisorId: c.advisor_id,
    });
    contribsByAdvisor.set(c.advisor_id, list);
  }
  const oppsByAdvisor = new Map<string, OppLike[]>();
  for (const o of oppsRes.data ?? []) {
    if (!o.advisor_id) continue;
    const list = oppsByAdvisor.get(o.advisor_id) ?? [];
    list.push({
      potentialValue: Number(o.potential_value),
      stage: o.stage,
      status: o.status,
      branchId: o.branch_id,
      executiveId: o.executive_id,
      advisorId: o.advisor_id,
    });
    oppsByAdvisor.set(o.advisor_id, list);
  }

  const advBranchIds = (advisorsRes.data ?? [])
    .map((a) => a.branch_id)
    .filter((x): x is string => !!x);
  const streaks = await weeklyStreakByBranch(supabase, advBranchIds);

  const rows: AdvisorRow[] = (advisorsRes.data ?? []).map((a) => ({
    ...a,
    branchName: branchNameById.get(a.branch_id) ?? "—",
    executiveName: a.executive_id ? executiveNameById.get(a.executive_id) ?? "—" : "—",
    semaforo: computeSemaforo({
      monthlyTargets: goalsByAdvisor.get(a.id) ?? [],
      contribs: contribsByAdvisor.get(a.id) ?? [],
      opps: oppsByAdvisor.get(a.id) ?? [],
      ref,
      weeklyBelowStreak: streaks.get(a.branch_id) ?? 0,
    }).status,
  }));

  const columns: DataTableColumn<AdvisorRow>[] = [
    {
      key: "name",
      header: "Nome",
      render: (r) => (
        <Link href={`/advisors/${r.id}`} className="text-[var(--accent)] hover:underline">
          {r.name}
        </Link>
      ),
    },
    { key: "branchName", header: "Praça" },
    { key: "executiveName", header: "Executivo responsável" },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <Chip tone={ADVISOR_STATUS_TONES[r.status] ?? "neutral"}>
          {ADVISOR_STATUS_LABELS[r.status] ?? r.status}
        </Chip>
      ),
    },
    {
      key: "onboarding_start_date",
      header: "Entrada",
      render: (r) => formatDateBR(r.onboarding_start_date),
    },
    {
      key: "commission_rate",
      header: "Comissão",
      render: (r) => formatAdvisorCommission(r.commission_rate),
    },
    {
      key: "semaforo",
      header: "Semáforo",
      render: (r) => <SemaforoChip status={r.semaforo} />,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (r) => <AdvisorDialog branches={branches} executives={executives} advisor={r} />,
    },
  ];

  return (
    <div className="p-6 flex flex-col gap-4">
      <PageHeader
        title="Assessores"
        description="Equipe de assessores por praça, com comissão, semáforo e histórico de entrada."
        actions={<AdvisorDialog branches={branches} executives={executives} />}
      />
      <Panel>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyMessage="Nenhum assessor cadastrado"
        />
      </Panel>
    </div>
  );
}
