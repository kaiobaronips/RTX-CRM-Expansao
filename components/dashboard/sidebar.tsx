"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/login/actions";
import type { RoleName } from "@/lib/auth/session";
import { AccountMenu } from "./account-menu";
import { navItemsForRole } from "./nav-items";

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  direction: "Diretoria",
  executive: "Executivo",
};

type Props = {
  profileName: string;
  profileRole: RoleName;
};

export function Sidebar({ profileName, profileRole }: Props) {
  const pathname = usePathname();
  const navItems = navItemsForRole(profileRole);

  return (
    <aside className="w-[256px] shrink-0 h-screen sticky top-0 flex flex-col bg-[var(--bg-sidebar)] print:hidden">
      <div className="h-[57px] shrink-0 bg-[var(--bg-sidebar-top)]">
        <AccountMenu
          profileName={profileName}
          profileRoleLabel={ROLE_LABELS[profileRole] ?? profileRole}
        />
      </div>

      <nav className="flex-1 overflow-y-auto py-2">
        <ul>
          {navItems.map((item) => {
            if (!item.enabled) {
              return (
                <li key={item.href}>
                  <span className="flex items-center h-[34px] px-4 text-[14px] font-medium text-[var(--text-sidebar-muted)] cursor-not-allowed">
                    {item.label}
                    <span className="text-[10px] uppercase ml-auto">Em breve</span>
                  </span>
                </li>
              );
            }

            const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`flex items-center h-[34px] px-4 text-[14px] font-medium focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1 ${
                    active
                      ? "bg-[var(--bg-sidebar-active)] text-[var(--text-sidebar-active)]"
                      : "text-[var(--text-sidebar)] hover:bg-[var(--bg-sidebar-active)] hover:text-[var(--text-sidebar-active)]"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-[var(--border-sidebar)] py-2">
        <form action={signOut}>
          <button
            type="submit"
            className="flex items-center w-full h-[34px] px-4 text-[14px] font-medium text-[var(--text-sidebar)] hover:bg-[var(--bg-sidebar-active)] hover:text-[var(--text-sidebar-active)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1"
          >
            Sair
          </button>
        </form>
      </div>
    </aside>
  );
}
