"use client";

import { useState } from "react";
import { THEMES, THEME_COOKIE, type Theme } from "@/lib/theme";

const LABELS: Record<Theme, string> = {
  light: "Claro + sidebar preta",
  inverted: "Escuro + sidebar branca",
  dark: "Escuro total",
};

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
}

type Props = {
  onBack: () => void;
  onSelect: () => void;
};

export function ThemeMenu({ onBack, onSelect }: Props) {
  const [active, setActive] = useState<Theme>(
    () => (document.documentElement.dataset.theme as Theme | undefined) ?? "light",
  );

  function handleSelect(theme: Theme) {
    applyTheme(theme);
    setActive(theme);
    onSelect();
  }

  return (
    <ul>
      <li className="border-b border-[var(--border)]">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 w-full h-9 px-3 text-[14px] text-[var(--text-secondary)] hover:bg-[var(--bg-control)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1"
        >
          <span aria-hidden="true">◂</span>
          Voltar
        </button>
      </li>
      {THEMES.map((theme) => (
        <li key={theme}>
          <button
            type="button"
            onClick={() => handleSelect(theme)}
            className="flex items-center gap-2 w-full h-9 px-3 text-[14px] text-[var(--text)] hover:bg-[var(--bg-control)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1"
          >
            <span className="w-3 shrink-0" aria-hidden="true">
              {active === theme ? "✓" : ""}
            </span>
            {LABELS[theme]}
          </button>
        </li>
      ))}
    </ul>
  );
}
