import { THEME_COOKIE, type Theme } from "@/lib/theme";

/**
 * Aplica o tema no DOM (dataset) e persiste em cookie. Função pura de DOM —
 * client-safe (sem "use client" necessário) — reusada pelo menu de tema da
 * sidebar (`components/theme/theme-menu.tsx`) e pela seção Tema de
 * Configurações (`app/(dashboard)/settings/theme-section.tsx`).
 */
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
}
