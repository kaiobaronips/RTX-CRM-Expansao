export type NavItem = { label: string; href: string; enabled: boolean };

export const NAV_ITEMS: NavItem[] = [
  { label: "Visão Geral", href: "/dashboard", enabled: true },
  { label: "Cidades", href: "/branches", enabled: true },
  { label: "CRM", href: "/crm", enabled: true }, // M2
  { label: "Pipeline", href: "/pipeline", enabled: true },
  { label: "Comissões", href: "/comissoes", enabled: true },
  { label: "Financeiro", href: "/financial", enabled: true },
  { label: "Metas", href: "/metas", enabled: true },
  { label: "Leads", href: "/leads", enabled: true },
  { label: "Executivos", href: "/executives", enabled: true },
  { label: "Assessores", href: "/advisors", enabled: true },
  { label: "Relatórios", href: "/reports", enabled: true },
  { label: "Integrações", href: "/integracoes", enabled: true },
  { label: "Governança", href: "/governanca", enabled: true },
  { label: "Configurações", href: "/settings", enabled: true },
];
