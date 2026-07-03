export type NavItem = { label: string; href: string; enabled: boolean };

export const NAV_ITEMS: NavItem[] = [
  { label: "Visão Geral", href: "/dashboard", enabled: true },
  { label: "Cidades", href: "/branches", enabled: false }, // habilita no B2
  { label: "CRM", href: "/crm", enabled: false }, // M2
  { label: "Pipeline", href: "/pipeline", enabled: false }, // M3
  { label: "Leads", href: "/leads", enabled: false }, // M2
  { label: "Executivos", href: "/executives", enabled: false }, // B2
  { label: "Assessores", href: "/advisors", enabled: false }, // B2
  { label: "Relatórios", href: "/reports", enabled: false }, // M5
  { label: "Configurações", href: "/settings", enabled: false }, // B2
];
