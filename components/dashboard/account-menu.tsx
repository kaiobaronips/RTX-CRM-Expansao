"use client";

import { useState } from "react";
import { signOut } from "@/app/login/actions";
import { ThemeMenu } from "@/components/theme/theme-menu";

type Props = {
  profileName: string;
  profileRoleLabel: string;
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

function ChevronDownIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AccountMenu({ profileName, profileRoleLabel }: Props) {
  const [open, setOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);

  function closeAll() {
    setOpen(false);
    setThemeOpen(false);
  }

  return (
    <div className="relative h-full">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 h-full px-2 text-left text-[var(--text-shell)] hover:bg-[var(--bg-shell-hover)] focus-visible:outline-2 focus-visible:outline-[var(--focus-shell)] focus-visible:-outline-offset-1"
      >
        <span
          aria-hidden="true"
          style={{ clipPath: "circle(50%)" }}
          className="flex items-center justify-center w-[32px] h-[32px] shrink-0 bg-[var(--bg-shell-hover)] text-[var(--text-shell)] text-[12px] font-semibold"
        >
          {initials(profileName)}
        </span>
        <span className="min-w-0 hidden sm:block">
          <span className="block truncate text-[14px] font-medium text-[var(--text-shell)]">
            {profileName}
          </span>
          <span className="block truncate text-[12px] text-[var(--text-shell-muted)]">
            {profileRoleLabel}
          </span>
        </span>
        <ChevronDownIcon />
      </button>

      {open ? (
        <>
          <div className="fixed inset-0 z-40" onClick={closeAll} aria-hidden="true" />
          <div
            role="menu"
            className="absolute right-0 top-[calc(100%+4px)] z-50 w-60 bg-[var(--bg-surface)] border border-[var(--border-strong)]"
          >
            {!themeOpen ? (
              <ul>
                <li>
                  <button
                    type="button"
                    onClick={() => setThemeOpen(true)}
                    className="flex items-center w-full h-9 px-3 text-[14px] text-[var(--text)] hover:bg-[var(--bg-control)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1"
                  >
                    Alterar tema
                    <span className="ml-auto" aria-hidden="true">
                      ▸
                    </span>
                  </button>
                </li>
                <li className="border-t border-[var(--border)]">
                  <form action={signOut}>
                    <button
                      type="submit"
                      className="flex items-center w-full h-9 px-3 text-[14px] text-[var(--text)] hover:bg-[var(--bg-control)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1"
                    >
                      Sair
                    </button>
                  </form>
                </li>
              </ul>
            ) : (
              <ThemeMenu onBack={() => setThemeOpen(false)} onSelect={closeAll} />
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
