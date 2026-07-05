"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { THEMES, type Theme } from "@/lib/theme";
import { applyTheme } from "@/lib/apply-theme";

const LABELS: Record<Theme, string> = {
  light: "Claro + sidebar preta",
  inverted: "Escuro + sidebar branca",
  dark: "Escuro total",
};

type Props = {
  /** Tema atual lido do cookie no servidor (page.tsx) — evita acesso a `document` durante SSR. */
  initialTheme: Theme;
};

export function ThemeSection({ initialTheme }: Props) {
  const [active, setActive] = useState<Theme>(initialTheme);

  function handleSelect(theme: Theme) {
    applyTheme(theme);
    setActive(theme);
  }

  return (
    <div className="flex flex-wrap gap-2">
      {THEMES.map((theme) => (
        <Button key={theme} type="button" variant="secondary" onClick={() => handleSelect(theme)}>
          <span className="w-3 shrink-0" aria-hidden="true">
            {active === theme ? "✓" : ""}
          </span>
          {LABELS[theme]}
        </Button>
      ))}
    </div>
  );
}
