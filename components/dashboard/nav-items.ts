import type { LucideIcon } from "lucide-react";
import {
  Building2,
  ClipboardList,
  FileChartColumn,
  Filter,
  KanbanSquare,
  LayoutDashboard,
  Percent,
  Plug,
  Settings,
  Target,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import type { RoleName } from "@/lib/auth/session";

export type NavItem = {
  label: string;
  href: string;
  enabled: boolean;
  icon: LucideIcon;
  roles?: RoleName[];
};

export const NAV_ITEMS: NavItem[] = [
  { label: "Visão Geral", href: "/dashboard", enabled: true, icon: LayoutDashboard },
  { label: "Cidades", href: "/branches", enabled: true, icon: Building2 },
  { label: "CRM", href: "/crm", enabled: true, icon: KanbanSquare }, // M2
  { label: "Pipeline", href: "/pipeline", enabled: true, icon: Filter },
  { label: "Comissões", href: "/comissoes", enabled: true, icon: Percent },
  {
    label: "Financeiro",
    href: "/financial",
    enabled: true,
    icon: Wallet,
    roles: ["admin", "direction"],
  },
  { label: "Metas", href: "/metas", enabled: true, icon: Target },
  { label: "Leads", href: "/leads", enabled: true, icon: UserPlus },
  { label: "Executivos", href: "/executives", enabled: true, icon: Users },
  { label: "Assessores", href: "/advisors", enabled: true, icon: UserCheck },
  { label: "Relatórios", href: "/reports", enabled: true, icon: FileChartColumn },
  {
    label: "Integrações",
    href: "/integracoes",
    enabled: true,
    icon: Plug,
    roles: ["admin", "direction"],
  },
  { label: "Governança", href: "/governanca", enabled: true, icon: ClipboardList },
  { label: "Configurações", href: "/settings", enabled: true, icon: Settings },
];

export function navItemsForRole(role: RoleName): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role));
}
