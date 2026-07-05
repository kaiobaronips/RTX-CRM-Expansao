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

export function ThemeSection() {
  const [active, setActive] = useState<Theme>(
    () => (document.documentElement.dataset.theme as Theme | undefined) ?? "light",
  );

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
