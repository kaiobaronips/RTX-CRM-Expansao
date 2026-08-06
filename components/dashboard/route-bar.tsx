"use client";

import { usePathname } from "next/navigation";

const ROUTE_LABELS: Record<string, { section: string; page: string }> = {
  dashboard: { section: "Operações", page: "Visão geral" },
  branches: { section: "Praças", page: "Cidades" },
  crm: { section: "CRM", page: "Funil" },
  pipeline: { section: "Pipeline", page: "Cobertura e forecast" },
  comissoes: { section: "Comissões", page: "Fechamento mensal" },
  financial: { section: "Financeiro", page: "Capital e custo" },
  metas: { section: "Metas", page: "Metas e ritmo" },
  leads: { section: "Leads", page: "Base de leads" },
  executives: { section: "Executivos", page: "Equipe" },
  advisors: { section: "Assessores", page: "Equipe" },
  reports: { section: "Relatórios", page: "Relatórios operacionais" },
  integracoes: { section: "Integrações", page: "Fontes de leads" },
  governanca: { section: "Governança", page: "Ciclo semanal" },
  settings: { section: "Configurações", page: "Preferências" },
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function humanize(segment: string): string {
  return segment.replace(/-/g, " ");
}

function getRouteSegments(pathname: string): string[] {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return [];

  const [sectionSegment, ...childSegments] = segments;
  const route = ROUTE_LABELS[sectionSegment];
  const section = route?.section ?? humanize(sectionSegment);

  let page = route?.page;
  if (childSegments.length > 0) {
    const last = childSegments[childSegments.length - 1];
    page = UUID_RE.test(last) ? "Detalhe" : humanize(last);
  }

  return page ? [section, page] : [section];
}

export function RouteBar() {
  const pathname = usePathname();
  const segments = getRouteSegments(pathname ?? "");

  if (segments.length === 0) return null;

  return (
    <div className="flex h-7 items-center whitespace-nowrap overflow-x-auto border-b border-[var(--border)] bg-[var(--bg-surface)] px-3 text-[12px] leading-4 text-[var(--text-secondary)] print:hidden">
      {segments.map((segment, index) => (
        <span
          key={`${segment}-${index}`}
          className={`inline-flex h-full items-center ${
            index === 0 ? "font-semibold text-[var(--text)]" : "text-[var(--text-secondary)]"
          } ${index > 0 ? "before:content-['|'] before:mx-[10px] before:text-[var(--text-separator)]" : ""}`}
        >
          {segment}
        </span>
      ))}
    </div>
  );
}
