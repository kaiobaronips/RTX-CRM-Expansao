# M1 · Parte B1 — Fundação Visual (temas, shell, login, Visão Executiva) · Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar a fundação visual do dashboard — sistema de 3 temas, primitivos de UI flat, shell (sidebar escura + topbar), tela de login funcional e a Visão Executiva com KPIs reais — terminando num **gate de aprovação visual com o Kaio** (screenshots nos 3 temas) antes de qualquer outra tela.

**Architecture:** Temas via CSS variables semânticas sob `[data-theme]` no `<html>`, persistidos em cookie (SSR sem flash). Componentes consomem apenas variáveis semânticas. Páginas são Server Components lendo Supabase (RLS aplica por papel); agregação de KPI é função pura testada. Auth via Supabase (server actions), admin local semeado por script.

**Tech Stack:** Next.js 16 App Router, React 19, TS 5, Tailwind 4 (tokens CSS-first), Supabase local (Docker) já rodando, Vitest.

## Global Constraints

- **LEI VISUAL: `docs/design/ui-direcao-visual.md`** (checkpoint aprovado pelo Kaio) + referências em `docs/design/referencias/`. Onde conflitar com `docs/design-system.md`/`docs/dashboard-spec.md`, a direção visual vence.
- **`border-radius: 0` e `box-shadow: none` em TUDO** (cards, painéis, tabelas, dialogs, botões, inputs). Botões retangulares, sem pill.
- **Eerie Black `#1b1b1b`** (não `#191919`). Acento único `#3780B7`. Fonte Inter. UI em **pt-BR**.
- **3 temas:** `light` (default: conteúdo claro + sidebar preta), `inverted` (conteúdo escuro + sidebar branca), `dark` (tudo escuro). Cookie `rtx_theme`.
- **Dot-grid sutil** apenas no fundo da área de conteúdo, nunca sobre superfícies.
- Sem emojis, sem gradientes, sem badges coloridos decorativos, sem ilustrações.
- Navegação (pt-BR): Visão Geral, Cidades, CRM*, Pipeline*, Leads*, Executivos, Assessores, Relatórios*, Configurações (* = item desabilitado "Em breve").
- Regra de negócio KPI (decisão Kaio 2026-07-03): executivo ativo = somente status `active`; assessor ativo = tudo menos `dismissed`. NÃO alterar.
- Supabase LOCAL para dev/test (`127.0.0.1:54321/54322`); segredos nunca no git; `pnpm test && pnpm typecheck && pnpm build` antes de cada commit.
- **⛔ GATE FINAL: screenshots (login + dashboard nos 3 temas) apresentados ao Kaio. NENHUMA tela além das deste plano é construída sem a aprovação dele.**

---

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `src/styles/tokens.css` | REESCRITO: vars semânticas + 3 temas + dot-grid + base flat. |
| `lib/theme.ts` | Tipos/validação de tema, cookie name, default. |
| `tests/theme.test.ts` | Unit: validação de tema. |
| `app/layout.tsx` | Lê cookie do tema → `<html data-theme>`; fonte Inter. |
| `components/ui/button.tsx` · `input.tsx` · `panel.tsx` · `stat-row.tsx` · `empty-state.tsx` · `chip.tsx` | Primitivos flat (radius 0, sem sombra). |
| `components/dashboard/sidebar.tsx` · `topbar.tsx` · `nav-items.ts` · `account-menu.tsx` | Shell + navegação + menu de conta com troca de tema. |
| `components/theme/theme-menu.tsx` | Troca de tema client-side (dataset + cookie). |
| `app/(dashboard)/layout.tsx` | Shell autenticado (perfil atual + sidebar + topbar). |
| `app/login/page.tsx` · `app/login/actions.ts` | Tela + server actions signIn/signOut. |
| `scripts/seed-admin.mjs` | Cria admin local (auth + profiles) via service role. |
| `lib/formulas/dashboard.ts` · `tests/formulas/dashboard.test.ts` | Agregação pura dos KPIs da Visão Executiva (TDD). |
| `app/(dashboard)/dashboard/page.tsx` | Visão Executiva: StatRow + painéis estruturais. |
| `.env.local` | Apontado para o Supabase LOCAL (remoto fica comentado). |

---

## Task 1: Tokens v2 — 3 temas, flat, dot-grid

**Files:**
- Rewrite: `src/styles/tokens.css`
- Create: `lib/theme.ts`, `tests/theme.test.ts`
- Modify: `app/layout.tsx`

**Interfaces:**
- Produces: vars semânticas (`--bg-app`, `--bg-surface`, `--bg-surface-raised`, `--bg-sidebar`, `--bg-sidebar-top`, `--bg-sidebar-active`, `--bg-control`, `--text`, `--text-secondary`, `--text-muted`, `--text-sidebar`, `--text-sidebar-active`, `--text-inverse`, `--border`, `--border-strong`, `--border-sidebar`, `--accent`, `--accent-hover`, `--danger`, `--success`, `--warning`, `--dot-grid-color`) + classe `.bg-dot-grid`.
- Produces: `THEMES`, `type Theme`, `DEFAULT_THEME`, `THEME_COOKIE`, `isTheme(v): v is Theme` em `lib/theme.ts`.

- [ ] **Step 1: Teste do util de tema (falha primeiro)**

`tests/theme.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { isTheme, DEFAULT_THEME, THEMES, THEME_COOKIE } from "@/lib/theme";

describe("theme util", () => {
  it("valida os 3 temas e rejeita valores inválidos", () => {
    expect(THEMES).toEqual(["light", "inverted", "dark"]);
    expect(isTheme("light")).toBe(true);
    expect(isTheme("inverted")).toBe(true);
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("blue")).toBe(false);
    expect(isTheme(undefined)).toBe(false);
  });
  it("default é light e o cookie tem nome estável", () => {
    expect(DEFAULT_THEME).toBe("light");
    expect(THEME_COOKIE).toBe("rtx_theme");
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** — `pnpm test` → FAIL (módulo não existe).

- [ ] **Step 3: `lib/theme.ts`**

```ts
export const THEMES = ["light", "inverted", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const DEFAULT_THEME: Theme = "light";
export const THEME_COOKIE = "rtx_theme";

export function isTheme(v: unknown): v is Theme {
  return typeof v === "string" && (THEMES as readonly string[]).includes(v);
}
```

- [ ] **Step 4: Reescrever `src/styles/tokens.css`**

Manter o cabeçalho de comentário e as escalas de espaçamento/tipografia/layout do arquivo atual, substituindo cores/radius/sombras pelo sistema de temas:

```css
/* RTX CRM Expansão — Tokens v2 (direção visual 2026-07-03: docs/design/ui-direcao-visual.md)
   Flat corporativo: radius 0, sem sombras, Eerie Black #1b1b1b, 3 temas via [data-theme]. */

:root {
  --font-sans: "Inter", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;

  /* Escalas (inalteradas do v1) */
  --text-xs: 10px; --text-sm: 12px; --text-md: 14px; --text-lg: 16px; --text-xl: 20px; --text-2xl: 24px;
  --tracking-md: 0.28px; --tracking-lg: 0.48px;
  --font-regular: 400; --font-medium: 500; --font-semibold: 600; --font-bold: 700;
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 20px;
  --space-6: 24px; --space-8: 32px; --space-10: 40px; --space-12: 48px;
  --layout-sidebar-expanded: 256px; --layout-sidebar-collapsed: 68px;
  --layout-topbar-height: 58px; --layout-page-header-height: 88px;
  --layout-filter-height: 32px; --layout-table-row-height: 34px;
  --size-icon-sm: 16px; --size-icon-md: 20px; --size-avatar: 34px;
  --size-control-height: 32px; --size-input-height: 36px;

  /* FLAT: sem radius, sem sombra — em NENHUM componente */
  --radius: 0px;
  --shadow: none;

  /* Paleta bruta */
  --eerie: #1b1b1b;
  --accent-blue: #3780b7;
}

/* ===== TEMA 1 (default): conteúdo claro + sidebar preta ===== */
:root, [data-theme="light"] {
  --bg-app: #f7f7f7;
  --bg-surface: #ffffff;
  --bg-surface-raised: #ffffff;
  --bg-control: #f1f1f1;
  --bg-sidebar: var(--eerie);
  --bg-sidebar-top: #000000;
  --bg-sidebar-active: #2e2e2e;
  --text: #2e2e2e;
  --text-secondary: #5e5e5e;
  --text-muted: #8a8a8a;
  --text-inverse: #ffffff;
  --text-sidebar: #c6c6c6;
  --text-sidebar-muted: #919191;
  --text-sidebar-active: #ffffff;
  --border: #e2e2e2;
  --border-strong: #cfcfcf;
  --border-sidebar: #3a3a3a;
  --accent: var(--accent-blue);
  --accent-hover: #2f6f9f;
  --danger: #b3261e; --success: #1e7d32; --warning: #b58900;
  --dot-grid-color: rgba(27, 27, 27, 0.08);
}

/* ===== TEMA 2: conteúdo escuro + sidebar branca ===== */
[data-theme="inverted"] {
  --bg-app: var(--eerie);
  --bg-surface: #212121;
  --bg-surface-raised: #242424;
  --bg-control: #2a2a2a;
  --bg-sidebar: #ffffff;
  --bg-sidebar-top: #f1f1f1;
  --bg-sidebar-active: #e8e8e8;
  --text: #ececec;
  --text-secondary: #b0b0b0;
  --text-muted: #8a8a8a;
  --text-inverse: #1b1b1b;
  --text-sidebar: #4a4a4a;
  --text-sidebar-muted: #767676;
  --text-sidebar-active: #1b1b1b;
  --border: #333333;
  --border-strong: #454545;
  --border-sidebar: #e2e2e2;
  --accent: #5f9fd0;
  --accent-hover: #7db4dd;
  --danger: #e5484d; --success: #46a758; --warning: #d4b106;
  --dot-grid-color: rgba(255, 255, 255, 0.07);
}

/* ===== TEMA 3: tudo escuro ===== */
[data-theme="dark"] {
  --bg-app: var(--eerie);
  --bg-surface: #212121;
  --bg-surface-raised: #242424;
  --bg-control: #2a2a2a;
  --bg-sidebar: var(--eerie);
  --bg-sidebar-top: #000000;
  --bg-sidebar-active: #2e2e2e;
  --text: #ececec;
  --text-secondary: #b0b0b0;
  --text-muted: #8a8a8a;
  --text-inverse: #1b1b1b;
  --text-sidebar: #c6c6c6;
  --text-sidebar-muted: #919191;
  --text-sidebar-active: #ffffff;
  --border: #333333;
  --border-strong: #454545;
  --border-sidebar: #3a3a3a;
  --accent: #5f9fd0;
  --accent-hover: #7db4dd;
  --danger: #e5484d; --success: #46a758; --warning: #d4b106;
  --dot-grid-color: rgba(255, 255, 255, 0.07);
}

@theme inline {
  --font-sans: var(--font-sans);
  --color-app: var(--bg-app);
  --color-surface: var(--bg-surface);
  --color-raised: var(--bg-surface-raised);
  --color-control: var(--bg-control);
  --color-sidebar: var(--bg-sidebar);
  --color-body: var(--text);
  --color-secondary: var(--text-secondary);
  --color-muted: var(--text-muted);
  --color-line: var(--border);
  --color-line-strong: var(--border-strong);
  --color-accent: var(--accent);
  --color-danger: var(--danger);
  --color-success: var(--success);
  --color-warning: var(--warning);
  --radius-none: 0px;
}

@layer base {
  html { font-family: var(--font-sans); background: var(--bg-app); color: var(--text); }
  body { margin: 0; background: var(--bg-app); color: var(--text);
         font-size: var(--text-md); line-height: 1.4; }
  * { border-radius: 0 !important; box-shadow: none !important; } /* trava flat global */
  input, button, select, textarea { font-family: inherit; }
}

@layer components {
  .bg-dot-grid {
    background-image: radial-gradient(circle, var(--dot-grid-color) 1px, transparent 1px);
    background-size: 24px 24px;
  }
}
```

> Nota: a trava `* { border-radius: 0 !important; box-shadow: none !important; }` garante a direção visual mesmo se um componente escorregar. Se causar problema real (ex.: avatar circular do bloco de conta), o avatar usa `clip-path: circle(50%)` — exceção única documentada.

- [ ] **Step 5: `app/layout.tsx` lê o cookie do tema**

```tsx
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { DEFAULT_THEME, THEME_COOKIE, isTheme } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "RTX CRM Expansão",
  description: "Dashboard Operacional de Expansão — Grupo RTX.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const raw = cookieStore.get(THEME_COOKIE)?.value;
  const theme = isTheme(raw) ? raw : DEFAULT_THEME;
  return (
    <html lang="pt-BR" data-theme={theme} className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
```

- [ ] **Step 6: Verificar** — `pnpm test && pnpm typecheck && pnpm build` → tudo verde.
- [ ] **Step 7: Commit** — `git add -A && git commit -m "feat(ui): tokens v2 com 3 temas (light/inverted/dark), flat radius-0 e dot-grid"`

---

## Task 2: Primitivos de UI flat

**Files:**
- Create: `components/ui/button.tsx`, `components/ui/input.tsx`, `components/ui/panel.tsx`, `components/ui/stat-row.tsx`, `components/ui/empty-state.tsx`, `components/ui/chip.tsx`

**Interfaces (Produces):**
- `Button({ variant?: "primary"|"secondary"|"ghost"|"danger", size?: "sm"|"md", ...buttonProps })`
- `Field({ label, htmlFor, children, hint? })` e `Input(props)` — label 12px acima, input contorno fino 36px.
- `Panel({ title?, actions?, children, className? })` — superfície com borda 1px, sem sombra; header com divisória.
- `StatRow({ items: { value: string; label: string; sublabel?: string; accent?: boolean }[] })` — números grandes com divisores verticais.
- `EmptyState({ title, description? })` — texto 12-14px muted, centrado, sem ilustração.
- `Chip({ children, tone?: "neutral"|"accent"|"success"|"warning"|"danger" })` — retangular, 22px, uppercase 12px.

- [ ] **Step 1: Implementar os 6 componentes** (todos client-agnostic, sem "use client" exceto onde houver handler). Código de referência do Button e StatRow (os demais seguem o mesmo padrão de tokens):

`components/ui/button.tsx`:
```tsx
import { type ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
};

const styles: Record<string, string> = {
  primary: "bg-[var(--accent)] text-white border border-[var(--accent)] hover:bg-[var(--accent-hover)]",
  secondary: "bg-[var(--bg-surface)] text-[var(--text)] border border-[var(--border-strong)] hover:bg-[var(--bg-control)]",
  ghost: "bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-control)]",
  danger: "bg-transparent text-[var(--danger)] border border-[var(--danger)] hover:bg-[var(--bg-control)]",
};

export function Button({ variant = "secondary", size = "md", className = "", ...props }: Props) {
  const h = size === "sm" ? "h-7 px-2 text-[12px]" : "h-8 px-3 text-[14px]";
  return (
    <button
      className={`inline-flex items-center gap-2 font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${h} ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
```

`components/ui/stat-row.tsx`:
```tsx
type Item = { value: string; label: string; sublabel?: string; accent?: boolean };

export function StatRow({ items }: { items: Item[] }) {
  return (
    <div className="flex bg-[var(--bg-surface)] border border-[var(--border)] divide-x divide-[var(--border)] overflow-x-auto">
      {items.map((it) => (
        <div key={it.label} className="flex-1 min-w-[140px] px-5 py-4">
          <div className={`text-[24px] font-bold leading-tight ${it.accent ? "text-[var(--accent)]" : "text-[var(--text)]"}`}>
            {it.value}
          </div>
          <div className="text-[14px] font-semibold text-[var(--text)] mt-1">{it.label}</div>
          {it.sublabel ? (
            <div className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)] mt-0.5">{it.sublabel}</div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
```

`panel.tsx`: `<section>` com `bg-[var(--bg-surface)] border border-[var(--border)]`; header opcional `px-5 h-12 flex items-center justify-between border-b border-[var(--border)]` com título 16px/600; body `p-5`.
`empty-state.tsx`: div centrada `py-10 text-center`; título 14px/500 `--text-secondary`; descrição 12px `--text-muted`.
`chip.tsx`: `inline-flex h-[22px] items-center px-2 text-[12px] font-semibold uppercase tracking-[0.28px] border` com mapa de tons (neutral = borda `--border-strong` texto secundário; accent/success/warning/danger = texto e borda na cor, fundo transparente).
`input.tsx`: `Field` (label 12px/600 uppercase tracking, `--text-secondary`, mb-1) + `Input` (`h-9 w-full px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]`).

- [ ] **Step 2: Verificar** — `pnpm typecheck && pnpm build` (componentes ainda sem página; build garante compilação).
- [ ] **Step 3: Commit** — `feat(ui): primitivos flat (button, input, panel, stat-row, empty-state, chip)`

---

## Task 3: Shell — sidebar, topbar, menu de conta com temas

**Files:**
- Create: `components/dashboard/nav-items.ts`, `components/dashboard/sidebar.tsx`, `components/dashboard/topbar.tsx`, `components/dashboard/account-menu.tsx`, `components/theme/theme-menu.tsx`
- Create: `app/(dashboard)/layout.tsx`

**Interfaces:**
- Consumes: `getCurrentProfile()` (Task 9/M1-A), primitivos da Task 2, `THEMES/isTheme` (Task 1).
- Produces: `DashboardLayout` server component: valida sessão (redirect `/login` se nula — defesa em profundidade além do middleware), renderiza Sidebar (perfil) + Topbar + `<main className="bg-dot-grid">`.

- [ ] **Step 1: `nav-items.ts`**

```ts
export type NavItem = { label: string; href: string; enabled: boolean };
export const NAV_ITEMS: NavItem[] = [
  { label: "Visão Geral", href: "/dashboard", enabled: true },
  { label: "Cidades", href: "/branches", enabled: false },      // habilita no B2
  { label: "CRM", href: "/crm", enabled: false },               // M2
  { label: "Pipeline", href: "/pipeline", enabled: false },     // M3
  { label: "Leads", href: "/leads", enabled: false },           // M2
  { label: "Executivos", href: "/executives", enabled: false }, // B2
  { label: "Assessores", href: "/advisors", enabled: false },   // B2
  { label: "Relatórios", href: "/reports", enabled: false },    // M5
  { label: "Configurações", href: "/settings", enabled: false } // B2
];
```

- [ ] **Step 2: `sidebar.tsx`** (client component — usa `usePathname`)

Estrutura obrigatória (referência layout-base-close):
- `<aside>` largura 256px, `bg-[var(--bg-sidebar)]`, altura total, coluna flex.
- Bloco de conta no topo: 57px, `bg-[var(--bg-sidebar-top)]`, avatar 34px (iniciais do nome em círculo via `clip-path: circle(50%)`, fundo `--bg-sidebar-active`), nome 14px/500 `--text-sidebar-active` + papel em 12px `--text-sidebar-muted`, chevron à direita → abre `AccountMenu`.
- Nav: itens 34px de altura, texto 14px/500; ativo = `bg-[var(--bg-sidebar-active)] text-[var(--text-sidebar-active)]` (retangular, SEM pill); inativo = `text-[var(--text-sidebar)]`; desabilitado = `text-[var(--text-sidebar-muted)] cursor-not-allowed` com sufixo `<span className="text-[10px] uppercase ml-auto">Em breve</span>`.
- Rodapé: divisória `--border-sidebar` + item "Sair" (form → server action `signOut`).

- [ ] **Step 3: `account-menu.tsx` + `theme-menu.tsx`** (client)

`AccountMenu`: dropdown próprio (useState + onBlur/click-outside; NÃO instalar Radix DropdownMenu). Painel `bg-[var(--bg-surface)] border border-[var(--border-strong)]` ancorado ao bloco de conta com itens 36px: "Alterar tema ▸" (submenu com os 3), divisória, "Sair".
`ThemeMenu` (os 3 itens): rótulos "Claro + sidebar preta", "Escuro + sidebar branca", "Escuro total"; item ativo com check textual `✓` no início (texto, não emoji). Ao clicar:
```ts
function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
}
```

- [ ] **Step 4: `topbar.tsx`** — 58px, `bg-[var(--bg-surface)] border-b border-[var(--border)]`; busca à esquerda (input 42px alto × 420px máx, `bg-[var(--bg-control)]`, placeholder "Buscar…", `disabled` com tooltip title "Disponível no M2"); área direita vazia por ora.

- [ ] **Step 5: `app/(dashboard)/layout.tsx`**

```tsx
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/session";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  return (
    <div className="flex min-h-screen">
      <Sidebar profileName={profile.name} profileRole={profile.role} />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar />
        <main className="flex-1 bg-[var(--bg-app)] bg-dot-grid">{children}</main>
      </div>
    </div>
  );
}
```

- [ ] **Step 6: Verificar** — `pnpm typecheck && pnpm build`.
- [ ] **Step 7: Commit** — `feat(ui): shell do dashboard (sidebar #1b1b1b, topbar, menu de conta com 3 temas)`

---

## Task 4: Login + server actions + seed do admin local + env local

**Files:**
- Create: `app/login/page.tsx`, `app/login/actions.ts`, `scripts/seed-admin.mjs`
- Modify: `.env.local` (NÃO commitado — apontar para o Supabase LOCAL; bloco remoto fica comentado)

**Interfaces:**
- Produces: `signIn(prevState, formData)` (useActionState) e `signOut()` server actions.
- Produces: admin local `admin@rtx.local` (senha via env `ADMIN_PASSWORD`, default gerado e impresso).

- [ ] **Step 1: Apontar `.env.local` para o LOCAL** — obter valores com `supabase status -o json`: `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<anon/publishable local>`. Manter o bloco do projeto remoto **comentado** com aviso. (Arquivo é gitignored.)

- [ ] **Step 2: `app/login/actions.ts`**

```ts
"use server";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

export type LoginState = { error: string | null };

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Informe e-mail e senha." };
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Credenciais inválidas." };
  redirect("/dashboard");
}

export async function signOut(): Promise<void> {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect("/login");
}
```

- [ ] **Step 3: `app/login/page.tsx`** (client form com `useActionState`)

Painel central 380px: `bg-[var(--bg-surface)] border border-[var(--border)]`, padding 32px, sobre `bg-[var(--bg-app)] bg-dot-grid` full-screen. Conteúdo: wordmark "GRUPO RTX" (18px/700, tracking 1px, uppercase) + subtítulo "Dashboard Operacional de Expansão" (12px, `--text-secondary`) + `Field`/`Input` de e-mail e senha + erro em 12px `--danger` + `Button variant="primary"` full-width "Entrar". Sem link de cadastro (provisionamento é do Admin).

- [ ] **Step 4: `scripts/seed-admin.mjs`**

```js
// Cria/garante o admin local. Uso:
//   SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=... \
//   ADMIN_EMAIL=admin@rtx.local ADMIN_PASSWORD=... node scripts/seed-admin.mjs
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

const url = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const dbUrl = process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const email = process.env.ADMIN_EMAIL ?? "admin@rtx.local";
const password = process.env.ADMIN_PASSWORD ?? crypto.randomUUID().slice(0, 12);
if (!key) { console.error("SUPABASE_SERVICE_ROLE_KEY obrigatório"); process.exit(1); }

const admin = createClient(url, key);
const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
let userId = created?.user?.id;
if (error) {
  if (!/already/i.test(error.message)) { console.error(error.message); process.exit(1); }
  const { data } = await admin.auth.admin.listUsers();
  userId = data.users.find((u) => u.email === email)?.id;
}
const sql = postgres(dbUrl, { max: 1 });
const [role] = await sql`select id from public.roles where name = 'admin'`;
await sql`insert into public.profiles (id, name, email, role_id)
          values (${userId}, 'Administrador Geral', ${email}, ${role.id})
          on conflict (id) do update set role_id = ${role.id}, status = 'active'`;
await sql.end();
console.log(`Admin pronto: ${email} / senha: ${password}`);
```

- [ ] **Step 5: Rodar o seed** (service role local vem de `supabase status -o json`) e **verificar login manualmente**: `pnpm dev` → `http://localhost:3000/login` → entrar → deve cair em `/dashboard` (placeholder). Logout pela sidebar (após Task 3) → volta ao login. Rotas protegidas sem sessão → redirect `/login`.
- [ ] **Step 6: Gate + commit** — `pnpm test && pnpm typecheck && pnpm build` → `feat(auth): tela de login, actions signIn/signOut e seed do admin local`

---

## Task 5: KPIs da Visão Executiva (fórmula pura TDD + página)

**Files:**
- Create: `lib/formulas/dashboard.ts`, `tests/formulas/dashboard.test.ts`
- Create: `app/(dashboard)/dashboard/page.tsx`
- Delete: `app/page.tsx` placeholder → redirect para `/dashboard` (`import { redirect } from "next/navigation"; export default function Home(){ redirect("/dashboard"); }`)

**Interfaces:**
- Consumes: `activeCounts`, `consolidatedMonthlyGoal` (M1-A), primitivos Task 2.
- Produces: `buildDashboardKpis(input, ref: Date): DashboardKpis` onde `input = { branches: {status}[], executives: {status}[], advisors: {status}[], goalsByBranch: MonthlyGoal[][], realizedMonth: number }` e `DashboardKpis = { aum: number; monthCaptation: number; monthlyGoal: number; goalPct: number | null; investors: number; avgTicket: number; activeExecutives: number; activeAdvisors: number; activeBranches: number }`.

- [ ] **Step 1: Teste (falha primeiro)** — `tests/formulas/dashboard.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { buildDashboardKpis } from "@/lib/formulas/dashboard";

const base = {
  branches: [{ status: "active" }, { status: "planning" }],
  executives: [{ status: "active" }, { status: "attention" }], // attention NÃO conta (decisão Kaio)
  advisors: [{ status: "active" }, { status: "attention" }, { status: "dismissed" }], // attention conta
  goalsByBranch: [
    [{ periodStart: "2026-07-01", targetAmount: 100000 }],
    [{ periodStart: "2026-07-01", targetAmount: 50000 }],
  ],
  realizedMonth: 0,
};

describe("buildDashboardKpis", () => {
  it("consolida contagens e meta do mês; financeiros zerados no M1", () => {
    const k = buildDashboardKpis(base, new Date("2026-07-15"));
    expect(k.activeBranches).toBe(1);
    expect(k.activeExecutives).toBe(1);
    expect(k.activeAdvisors).toBe(2);
    expect(k.monthlyGoal).toBe(150000);
    expect(k.goalPct).toBe(0);            // meta > 0 e realizado 0
    expect(k.aum).toBe(0); expect(k.monthCaptation).toBe(0);
    expect(k.investors).toBe(0); expect(k.avgTicket).toBe(0);
  });
  it("goalPct é null quando não há meta no mês", () => {
    const k = buildDashboardKpis({ ...base, goalsByBranch: [] }, new Date("2026-07-15"));
    expect(k.monthlyGoal).toBe(0);
    expect(k.goalPct).toBeNull();
  });
});
```

- [ ] **Step 2: RED** → **Step 3: `lib/formulas/dashboard.ts`**

```ts
import { activeCounts, consolidatedMonthlyGoal } from "./kpis";
import type { MonthlyGoal } from "./goals";

export type DashboardKpis = {
  aum: number; monthCaptation: number; monthlyGoal: number; goalPct: number | null;
  investors: number; avgTicket: number;
  activeExecutives: number; activeAdvisors: number; activeBranches: number;
};

export function buildDashboardKpis(
  input: {
    branches: { status: string }[]; executives: { status: string }[]; advisors: { status: string }[];
    goalsByBranch: MonthlyGoal[][]; realizedMonth: number;
  },
  ref: Date,
): DashboardKpis {
  const counts = activeCounts(input);
  const monthlyGoal = consolidatedMonthlyGoal(input.goalsByBranch, ref);
  return {
    aum: 0, monthCaptation: input.realizedMonth, investors: 0, avgTicket: 0, // financeiro real chega no M2
    monthlyGoal,
    goalPct: monthlyGoal > 0 ? (input.realizedMonth / monthlyGoal) * 100 : null,
    activeBranches: counts.branches,
    activeExecutives: counts.executives,
    activeAdvisors: counts.advisors,
  };
}
```

- [ ] **Step 4: GREEN** → `pnpm test`.

- [ ] **Step 5: `app/(dashboard)/dashboard/page.tsx`** (Server Component)

- Busca via `createServerSupabase()`: `branches(status)`, `executives(status)`, `advisors(status)`, `goals(period_start,target_amount,branch_id)` do mês corrente (`period_type='month'` e `period_start` = primeiro dia do mês) — agrupar por branch para `goalsByBranch`. RLS aplica automaticamente o escopo por papel.
- Page header: fundo `--bg-surface`, borda inferior, altura ~88px, título "Visão Geral" 24px/700 + subtítulo 12px com data por extenso pt-BR.
- `StatRow` com os 7 KPIs do README §6 (formatação BRL via `Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})`): AUM Consolidado · Captação do Mês · Meta do Mês (+ sublabel `goalPct === null ? "Sem meta definida" : pct.toFixed(0)+"% da meta"`) · Cotistas Integralizados · Ticket Médio · Executivos Ativos · Assessores Ativos. Valores financeiros com `accent: true`.
- Grid 2 colunas (`gap-6 p-6`) de `Panel` com `EmptyState`: "Evolução do AUM" (→ "Disponível a partir do M2"), "Captação por Praça" (M2), "Ranking de Praças" (M3), "Ranking de Executivos" (M2), "Ranking de Assessores" (M2), "Alertas Críticos" (→ "Regras de semáforo entram no M3").
- Se `activeBranches === 0`: banner `Panel` no topo com "Nenhuma praça cadastrada — o módulo Cidades chega na próxima etapa (B2)".

- [ ] **Step 6: Verificação manual** — `pnpm dev`, login, conferir dashboard nos 3 temas (menu de conta), dot-grid visível, zero cantos arredondados/sombras.
- [ ] **Step 7: Gate + commit** — `pnpm test && pnpm typecheck && pnpm build` → `feat(ui): Visão Executiva com KPIs reais e estrutura de painéis`

---

## Task 6: Screenshots nos 3 temas → GATE DE APROVAÇÃO DO KAIO

**Files:** nenhum de produção; screenshots em `docs/design/previews/`.

- [ ] **Step 1:** `pnpm dev` rodando + admin logado. Via Playwright (MCP), capturar **7 screenshots** 1440×900: `login.png`, `dashboard-light.png`, `dashboard-inverted.png`, `dashboard-dark.png`, `sidebar-menu-temas.png`, `dashboard-light-full.png` (página inteira), `login-dark.png`. Salvar em `docs/design/previews/`.
- [ ] **Step 2:** Conferir contra `docs/design/ui-direcao-visual.md`: radius 0 em tudo · zero sombra · dot-grid sutil · sidebar `#1b1b1b` (tema 1/3) · acento azul só em valores/ativos · sem emoji/gradiente/badge colorido.
- [ ] **Step 3:** Commit — `docs(design): previews da fundação visual nos 3 temas`. Push do branch.
- [ ] **Step 4: ⛔ PARAR. Apresentar os screenshots ao Kaio** e coletar aprovação/ajustes. O Plano B2 (Cidades, página da praça, Executivos, Assessores, Configurações) só é escrito depois do veredito dele.

---

## Critérios de aceite (B1)

- [ ] 3 temas funcionais trocáveis pelo menu de conta, persistidos em cookie, sem flash no SSR.
- [ ] Zero `border-radius` e zero `box-shadow` renderizados.
- [ ] Dot-grid sutil no fundo do conteúdo e do login.
- [ ] Login real (admin local) + logout; rotas protegidas redirecionam.
- [ ] Visão Executiva com 7 KPIs (contagens/meta reais; financeiros 0) e painéis estruturais com empty states.
- [ ] Suíte + typecheck + build verdes; nenhum segredo no git.
- [ ] Screenshots entregues ao Kaio e aprovação registrada.

## Fora de escopo (B2, após aprovação)

Cidades/`[+ Nova Praça]` (grid de 24 metas + lote), página da praça, Executivos, Assessores, Configurações (usuários + tema + auditoria), habilitação dos itens de nav correspondentes, sidebar colapsada/responsiva completa, push do schema para o Supabase remoto.

## Riscos / notas

- `supabase status -o json` fornece as chaves locais (anon/publishable e service_role) — usar nos Steps da Task 4; nunca commitar.
- A trava CSS global de radius/sombra pode conflitar com estilos internos de bibliotecas; B1 não usa Radix visual pesado, então o risco é baixo — validar no gate.
- `signInWithPassword` grava cookies via `@supabase/ssr` (já configurado no server client). Se o redirect dentro da action der problema com cookies, mover o redirect para o client após sucesso — anotar no report.
