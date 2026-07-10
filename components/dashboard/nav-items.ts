export type NavItem = { label: string; href: string; enabled: boolean };

export const NAV_ITEMS: NavItem[] = [
  { label: "Visão Geral", href: "/dashboard", enabled: true },
  { label: "Cidades", href: "/branches", enabled: true },
  { label: "CRM", href: "/crm", enabled: true }, // M2
  { label: "Pipeline", href: "/pipeline", enabled: false }, // M3
  { label: "Metas", href: "/metas", enabled: true },
  { label: "Leads", href: "/leads", enabled: true },
  { label: "Executivos", href: "/executives", enabled: true },
  { label: "Assessores", href: "/advisors", enabled: true },
  { label: "Relatórios", href: "/reports", enabled: false }, // M5
  { label: "Configurações", href: "/settings", enabled: true },
];
