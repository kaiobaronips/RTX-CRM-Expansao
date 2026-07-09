import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/session";
import { DEFAULT_THEME, THEME_COOKIE, isTheme } from "@/lib/theme";
import { createServerSupabase } from "@/lib/supabase/server";
import { Panel } from "@/components/ui/panel";
import { Chip } from "@/components/ui/chip";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { UserDialog } from "./user-dialog";
import { ToggleStatusButton } from "./toggle-status-button";
import { ThemeSection } from "./theme-section";
import { ProbabilitiesSection } from "./probabilities-section";
import { ROLE_LABELS, USER_STATUS_LABELS, USER_STATUS_TONES } from "./status";
import { getStageProbabilities } from "@/lib/data/stage-probabilities";

const dateTimeFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

type UserRow = {
  id: string;
  name: string;
  email: string;
  status: string;
  roleName: string;
};

type AuditRow = {
  id: string;
  created_at: string;
  userName: string;
  resource: string;
  action: string;
};

export default async function SettingsPage() {
  const profile = await getCurrentProfile();
  // Admin e Diretoria (mesmo par usado pelo RLS is_direction_or_admin() em
  // profiles/audit_logs/stage_probabilities) — executivo não acessa
  // Configurações.
  if (!profile || (profile.role !== "admin" && profile.role !== "direction")) {
    redirect("/dashboard");
  }

  // Tema atual via cookie (SSR-safe): ThemeSection não pode ler `document` no
  // initializer porque este componente renderiza no servidor em toda request.
  const cookieStore = await cookies();
  const rawTheme = cookieStore.get(THEME_COOKIE)?.value;
  const initialTheme = isTheme(rawTheme) ? rawTheme : DEFAULT_THEME;

  const supabase = await createServerSupabase();

  const [profilesRes, auditRes, stageProbabilities] = await Promise.all([
    supabase.from("profiles").select("id,name,email,status,roles(name)").order("name"),
    supabase
      .from("audit_logs")
      .select("id,created_at,user_id,resource,action")
      .order("created_at", { ascending: false })
      .limit(50),
    getStageProbabilities(supabase),
  ]);

  const userRows: UserRow[] = (profilesRes.data ?? []).map((p) => {
    const role = p.roles as unknown as { name: string } | null;
    return {
      id: p.id,
      name: p.name,
      email: p.email,
      status: p.status,
      roleName: role?.name ?? "",
    };
  });

  const auditLogs = auditRes.data ?? [];
  const nameById = new Map(userRows.map((u) => [u.id, u.name]));

  // Join manual: nomes de usuários referenciados na auditoria que não vieram
  // na lista acima (ex.: usuário inativo listado igual, mas defensivo contra
  // qualquer paginação futura da lista de usuários).
  const missingIds = Array.from(
    new Set(auditLogs.map((l) => l.user_id).filter((id): id is string => Boolean(id))),
  ).filter((id) => !nameById.has(id));

  if (missingIds.length > 0) {
    const { data: extra } = await supabase.from("profiles").select("id,name").in("id", missingIds);
    for (const row of extra ?? []) nameById.set(row.id, row.name);
  }

  const auditRows: AuditRow[] = auditLogs.map((l) => ({
    id: l.id,
    created_at: l.created_at,
    userName: l.user_id ? nameById.get(l.user_id) ?? "—" : "—",
    resource: l.resource,
    action: l.action,
  }));

  const userColumns: DataTableColumn<UserRow>[] = [
    { key: "name", header: "Nome" },
    { key: "email", header: "E-mail" },
    { key: "roleName", header: "Papel", render: (r) => ROLE_LABELS[r.roleName] ?? r.roleName },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <Chip tone={USER_STATUS_TONES[r.status] ?? "neutral"}>
          {USER_STATUS_LABELS[r.status] ?? r.status}
        </Chip>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (r) => <ToggleStatusButton id={r.id} status={r.status} />,
    },
  ];

  const auditColumns: DataTableColumn<AuditRow>[] = [
    {
      key: "created_at",
      header: "Data",
      render: (r) => dateTimeFmt.format(new Date(r.created_at)),
    },
    { key: "userName", header: "Usuário" },
    { key: "resource", header: "Recurso" },
    { key: "action", header: "Ação" },
  ];

  return (
    <div className="flex flex-col min-h-full">
      <header className="h-[88px] shrink-0 flex flex-col justify-center px-6 bg-[var(--bg-surface)] border-b border-[var(--border)]">
        <h1 className="text-[24px] font-bold text-[var(--text)]">Configurações</h1>
      </header>

      <div className="p-6 flex flex-col gap-6">
        {profile.role === "admin" ? (
          <Panel title="Usuários" actions={<UserDialog />}>
            <DataTable
              columns={userColumns}
              rows={userRows}
              rowKey={(r) => r.id}
              emptyMessage="Nenhum usuário cadastrado"
            />
          </Panel>
        ) : null}

        <Panel title="Tema">
          <ThemeSection initialTheme={initialTheme} />
        </Panel>

        {profile.role === "admin" || profile.role === "direction" ? (
          <Panel title="Probabilidades do funil">
            <ProbabilitiesSection current={stageProbabilities} />
          </Panel>
        ) : null}

        <Panel title="Auditoria">
          <DataTable
            columns={auditColumns}
            rows={auditRows}
            rowKey={(r) => r.id}
            emptyMessage="Nenhum registro de auditoria"
          />
        </Panel>
      </div>
    </div>
  );
}
