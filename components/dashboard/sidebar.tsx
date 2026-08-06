"use client";

import { LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "@/app/login/actions";
import type { RoleName } from "@/lib/auth/session";
import { navItemsForRole } from "./nav-items";

type Props = {
  profileName: string;
  profileRole: RoleName;
};

export function Sidebar({ profileRole }: Props) {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);
  const navItems = navItemsForRole(profileRole);

  const itemBaseClass =
    "relative flex h-11 items-center gap-[14px] text-[14px] focus-visible:outline-2 focus-visible:outline-[var(--focus-shell)] focus-visible:-outline-offset-1";
  const itemLayoutClass = expanded ? "px-[18px]" : "justify-center px-0";

  return (
    <aside
      className={`fixed top-[52px] bottom-0 left-0 z-30 flex flex-col overflow-hidden border-r border-[var(--border-shell)] bg-[var(--bg-sidebar)] transition-[width] duration-150 print:hidden ${
        expanded ? "w-[240px]" : "w-[50px]"
      }`}
    >
      <div
        className={`flex h-11 shrink-0 items-center border-b border-[var(--border-shell)] ${
          expanded ? "justify-end px-[10px]" : "justify-center px-0"
        }`}
      >
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          title={expanded ? "Recolher menu" : "Expandir menu"}
          className="flex h-8 w-8 items-center justify-center text-[var(--text-sidebar)] hover:bg-[var(--bg-sidebar-active)] hover:text-[var(--text-sidebar-active)] focus-visible:outline-2 focus-visible:outline-[var(--focus-shell)] focus-visible:-outline-offset-1"
        >
          {expanded ? <PanelLeftClose size={18} aria-hidden="true" /> : <PanelLeftOpen size={18} aria-hidden="true" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-2">
        <ul>
          {navItems.map((item) => {
            const Icon = item.icon;

            if (!item.enabled) {
              return (
                <li key={item.href}>
                  <span
                    title={item.label}
                    className={`${itemBaseClass} ${itemLayoutClass} cursor-not-allowed text-[var(--text-muted)]`}
                  >
                    <Icon size={20} aria-hidden="true" className="shrink-0" />
                    {expanded ? (
                      <span className="flex-1 truncate">
                        {item.label}
                        <span className="ml-2 text-[10px] uppercase">Em breve</span>
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            }

            const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  title={item.label}
                  className={`${itemBaseClass} ${itemLayoutClass} ${
                    active
                      ? "bg-[var(--bg-sidebar-active)] text-[var(--text-sidebar-active)] before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-[var(--accent)] before:content-['']"
                      : "text-[var(--text-sidebar)] hover:bg-[var(--bg-sidebar-active)] hover:text-[var(--text-sidebar-active)]"
                  }`}
                >
                  <Icon size={20} aria-hidden="true" className="shrink-0" />
                  {expanded ? <span className="truncate">{item.label}</span> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-[var(--border-shell)] py-2">
        <form action={signOut}>
          <button
            type="submit"
            title="Sair"
            className={`${itemBaseClass} ${itemLayoutClass} w-full text-[var(--text-sidebar)] hover:bg-[var(--bg-sidebar-active)] hover:text-[var(--text-sidebar-active)]`}
          >
            <LogOut size={20} aria-hidden="true" className="shrink-0" />
            {expanded ? <span className="truncate">Sair</span> : null}
          </button>
        </form>
      </div>
    </aside>
  );
}
