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
import { ExecutiveDialog, type ExecutiveRecord } from "./executive-dialog";
import {
  EXECUTIVE_STATUS_LABELS,
  EXECUTIVE_STATUS_TONES,
  PERFORMANCE_STATUS_LABELS,
  PERFORMANCE_STATUS_TONES,
} from "./status";

type ExecutiveRow = ExecutiveRecord & {
  branchName: string;
  performance_status: string;
  semaforo: Semaforo;
};

export default async function ExecutivesPage() {
  const supabase = await createServerSupabase();
  const ref = new Date();

  const [executivesRes, branchesRes, goalsRes, contribsRes, oppsRes] = await Promise.all([
    supabase
      .from("executives")
      .select(
        "id,name,branch_id,status,start_date,management_fee_rate,commission_rate,performance_status,branches!executives_branch_id_fkey(name)",
      )
      .order("name"),
    supabase.from("branches").select("id,name").order("name"),
    supabase
      .from("goals")
      .select("executive_id,period_start,target_amount")
      .eq("period_type", "month")
      .not("executive_id", "is", null)
      .is("advisor_id", null)
      .order("period_start"),
    supabase
      .from("capital_contributions")
      .select("amount,contribution_date,branch_id,executive_id,advisor_id")
      .not("executive_id", "is", null),
    supabase
      .from("opportunities")
      .select("potential_value,stage,status,branch_id,executive_id,advisor_id")
      .eq("status", "open")
      .not("executive_id", "is", null),
  ]);

  if (executivesRes.error) console.error("executives: falha ao buscar executivos", executivesRes.error);
  if (branchesRes.error) console.error("executives: falha ao buscar praças", branchesRes.error);
  if (goalsRes.error) console.error("executives: falha ao buscar metas", goalsRes.error);
  if (contribsRes.error) console.error("executives: falha ao buscar aportes", contribsRes.error);
  if (oppsRes.error) console.error("executives: falha ao buscar oportunidades", oppsRes.error);

  const branches = branchesRes.data ?? [];

  const goalsByExecutive = new Map<string, { periodStart: string; targetAmount: number }[]>();
  for (const g of goalsRes.data ?? []) {
    if (!g.executive_id) continue;
    const list = goalsByExecutive.get(g.executive_id) ?? [];
    list.push({ periodStart: g.period_start, targetAmount: Number(g.target_amount) });
    goalsByExecutive.set(g.executive_id, list);
  }
  const contribsByExecutive = new Map<string, ContribAttr[]>();
  for (const c of contribsRes.data ?? []) {
    if (!c.executive_id) continue;
    const list = contribsByExecutive.get(c.executive_id) ?? [];
    list.push({
      amount: Number(c.amount),
      contributionDate: c.contribution_date,
      branchId: c.branch_id,
      executiveId: c.executive_id,
      advisorId: c.advisor_id,
    });
    contribsByExecutive.set(c.executive_id, list);
  }
  const oppsByExecutive = new Map<string, OppLike[]>();
  for (const o of oppsRes.data ?? []) {
    if (!o.executive_id) continue;
    const list = oppsByExecutive.get(o.executive_id) ?? [];
    list.push({
      potentialValue: Number(o.potential_value),
      stage: o.stage,
      status: o.status,
      branchId: o.branch_id,
      executiveId: o.executive_id,
      advisorId: o.advisor_id,
    });
    oppsByExecutive.set(o.executive_id, list);
  }

  const execBranchIds = (executivesRes.data ?? [])
    .map((e) => e.branch_id)
    .filter((x): x is string => !!x);
  const streaks = await weeklyStreakByBranch(supabase, execBranchIds);

  const rows: ExecutiveRow[] = (executivesRes.data ?? []).map((e) => {
    const branch = e.branches as unknown as { name: string } | null;
    const semaforo = computeSemaforo({
      monthlyTargets: goalsByExecutive.get(e.id) ?? [],
      contribs: contribsByExecutive.get(e.id) ?? [],
      opps: oppsByExecutive.get(e.id) ?? [],
      ref,
      weeklyBelowStreak: streaks.get(e.branch_id) ?? 0,
    }).status;
    return {
      id: e.id,
      name: e.name,
      branch_id: e.branch_id,
      status: e.status,
      start_date: e.start_date,
      management_fee_rate: e.management_fee_rate,
      commission_rate: e.commission_rate,
      performance_status: e.performance_status,
      branchName: branch?.name ?? "—",
      semaforo,
    };
  });

  const columns: DataTableColumn<ExecutiveRow>[] = [
    {
      key: "name",
      header: "Nome",
      render: (r) => (
        <Link href={`/executives/${r.id}`} className="text-[var(--accent)] hover:underline">
          {r.name}
        </Link>
      ),
    },
    { key: "branchName", header: "Praça" },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <Chip tone={EXECUTIVE_STATUS_TONES[r.status] ?? "neutral"}>
          {EXECUTIVE_STATUS_LABELS[r.status] ?? r.status}
        </Chip>
      ),
    },
    {
      key: "start_date",
      header: "Início",
      render: (r) => formatDateBR(r.start_date),
    },
    {
      key: "performance_status",
      header: "Performance",
      render: (r) => (
        <Chip tone={PERFORMANCE_STATUS_TONES[r.performance_status] ?? "neutral"}>
          {PERFORMANCE_STATUS_LABELS[r.performance_status] ?? r.performance_status}
        </Chip>
      ),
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
      render: (r) => <ExecutiveDialog branches={branches} executive={r} />,
    },
  ];

  return (
    <div className="p-6 flex flex-col gap-4">
      <PageHeader
        title="Executivos"
        description="Equipe de executivos por praça, com performance, semáforo e fee de gestão."
        actions={<ExecutiveDialog branches={branches} />}
      />
      <Panel>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyMessage="Nenhum executivo cadastrado"
        />
      </Panel>
    </div>
  );
}
