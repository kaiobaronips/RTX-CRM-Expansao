# M10 — Redesign visual Carbon Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a linguagem visual do RTX CRM Expansão pela do Soren-Consorcio-dashboard (IBM Carbon), copiando cores, botões, sidebar e componentes 100% — sem alterar nenhuma regra de negócio.

**Architecture:** Três camadas em ordem: (1) tokens + fonte + dependência de ícones; (2) shell novo (header 52px, sidebar de ícones 50↔240px, route bar 28px); (3) os oito primitivos reestilizados mantendo nome e assinatura, o que faz as 14 telas herdarem o novo visual sem reescrita. Uma varredura final alinha o que ficou inline nas páginas.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, Radix UI, `lucide-react` (novo), IBM Plex Sans via `next/font/google`. Gerenciador: **pnpm**.

**Spec:** `docs/specs/2026-08-06-m10-redesign-carbon.md`
**Fonte da cópia:** `/Users/kaiobp/Documents/Soren-Consorcio-dashboard/src/app/globals.css` (bloco `.enterprise-shell`, linhas 239–468) e `src/components/layout/operational-shell.tsx`.

## Global Constraints

- **Transcreva, não interprete.** Todo valor de cor, altura, padding e peso vem do CSS do Soren. Quando o plano der um valor, use-o literalmente.
- **Nada de lógica muda.** Nenhuma query, action, RLS, fórmula ou rota é tocada. Se um arquivo de dados precisar mudar para a UI compilar, PARE e relate.
- Os **340 testes existentes devem continuar passando sem edição**. Se um teste quebrar, é sinal de que você mudou comportamento — reverta e relate.
- UI em pt-BR. Sem emoji. Sem gradiente decorativo.
- **Cor sempre por `var(--...)`** nos componentes do RTX. Hex literal só no `tokens.css` (onde os tokens são definidos) e no HTML de e-mail.
- Projeto é **pnpm**: `pnpm test`, `pnpm typecheck`, `pnpm build`, `pnpm lint`.
- Nunca `new Date(stringDeData)`.

## File Structure

| Arquivo | Ação |
|---|---|
| `package.json` | + `lucide-react` |
| `app/layout.tsx` | + IBM Plex Sans (`next/font/google`) |
| `src/styles/tokens.css` | reescrito: paleta Carbon, radius 2px, **remove a trava `!important`** |
| `components/dashboard/global-header.tsx` | **novo** — header 52px |
| `components/dashboard/sidebar.tsx` | reescrito — barra de ícones 50↔240px |
| `components/dashboard/route-bar.tsx` | **novo** — trilha 28px |
| `components/dashboard/nav-items.ts` | + campo `icon` |
| `components/dashboard/topbar.tsx` | removido (absorvido pelo header) |
| `app/(dashboard)/layout.tsx` | nova composição do shell |
| `components/ui/*.tsx` | os 8 primitivos reestilizados |
| `components/ui/page-header.tsx` | **novo** |
| `app/(dashboard)/**/page.tsx` | varredura (Task 4) |

---

### Task 1: Fundação — dependência, fonte e tokens Carbon

**Files:**
- Modify: `package.json`, `app/layout.tsx`, `src/styles/tokens.css`

**Interfaces:**
- Produces, consumido por todas as tasks seguintes: variável CSS `--font-ibm-plex-sans`; tokens semânticos com valores Carbon (nomes inalterados: `--bg-app`, `--bg-surface`, `--bg-surface-subtle`, `--bg-control`, `--bg-sidebar`, `--text`, `--text-secondary`, `--text-muted`, `--border`, `--border-strong`, `--accent`, `--accent-hover`, `--accent-text`, `--accent-soft`, `--danger`, `--success`, `--warning` e os `--*-bg` de status); `--radius: 2px`.

- [ ] **Step 1: Instalar a dependência de ícones**

```bash
pnpm add lucide-react
```

- [ ] **Step 2: Carregar IBM Plex Sans**

Em `app/layout.tsx`, leia o arquivo antes de editar. Acrescente ao import de fontes existente (o projeto já usa `next/font`; siga o mesmo padrão que já estiver lá):

```ts
import { IBM_Plex_Sans } from "next/font/google";

const ibmPlexSans = IBM_Plex_Sans({
  variable: "--font-ibm-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});
```

E adicione `ibmPlexSans.variable` à lista de classes do `<html>` (junto com o que já existir).

- [ ] **Step 3: Reescrever os tokens**

Substitua **todo** o conteúdo de `src/styles/tokens.css` por:

```css
/* RTX CRM Expansão — Tokens v3 (M10, 2026-08-06)
   Design system copiado de Soren-Consorcio-dashboard (.enterprise-shell), base IBM Carbon.
   Três temas via [data-theme]; o tema `light` usa os valores Carbon literais do Soren. */

:root {
  --font-sans: var(--font-ibm-plex-sans), Inter, Arial, sans-serif;

  /* Escala tipográfica Carbon */
  --text-xs: 10px; --text-sm: 12px; --text-md: 13px; --text-lg: 14px;
  --text-xl: 16px; --text-2xl: 18px; --text-3xl: 24px; --text-4xl: 32px;
  --tracking-md: 0.16px; --tracking-lg: 0.32px;
  --font-regular: 400; --font-medium: 500; --font-semibold: 600;

  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 20px;
  --space-6: 24px; --space-8: 32px; --space-10: 40px; --space-12: 48px;

  /* Layout Carbon */
  --layout-header-height: 52px;
  --layout-sidebar-collapsed: 50px;
  --layout-sidebar-expanded: 240px;
  --layout-route-bar-height: 28px;
  --layout-content-padding: 24px;
  --layout-table-row-height: 48px;
  --layout-table-header-height: 40px;

  --size-icon-sm: 16px; --size-icon-md: 18px; --size-icon-lg: 20px; --size-avatar: 32px;
  --size-control-height: 40px; --size-input-height: 40px;

  --radius: 2px;
  --shadow: none;
}

/* ===== TEMA 1 (padrão): Carbon claro — valores literais do Soren ===== */
:root, [data-theme="light"] {
  --bg-app: #f4f4f4;
  --bg-surface: #ffffff;
  --bg-surface-subtle: #f8f8f8;
  --bg-surface-raised: #ffffff;
  --bg-control: #f4f4f4;

  --bg-shell: #161616;
  --bg-shell-hover: #262626;
  --border-shell: #393939;
  --text-shell: #f4f4f4;
  --text-shell-muted: #c6c6c6;
  --text-shell-faint: #a8a8a8;
  --focus-shell: #78a9ff;

  --bg-sidebar: #161616;
  --bg-sidebar-active: #262626;
  --text-sidebar: #c6c6c6;
  --text-sidebar-active: #ffffff;

  --text: #161616;
  --text-secondary: #525252;
  --text-muted: #6f6f6f;
  --text-inverse: #ffffff;

  --border: #e0e0e0;
  --border-strong: #c6c6c6;

  --accent: #0f62fe;
  --accent-hover: #0353e9;
  --accent-text: #0043ce;
  --accent-soft: #edf5ff;

  --success: #198038; --success-bg: #defbe6;
  --warning: #8a5d00; --warning-bg: #fff1c2;
  --danger:  #da1e28; --danger-bg:  #fff1f1;
  --neutral: #525252; --neutral-bg: #e0e0e0;
}

/* ===== TEMA 2: conteúdo escuro + sidebar clara ===== */
[data-theme="inverted"] {
  --bg-app: #161616;
  --bg-surface: #262626;
  --bg-surface-subtle: #333333;
  --bg-surface-raised: #333333;
  --bg-control: #333333;

  --bg-shell: #161616;
  --bg-shell-hover: #262626;
  --border-shell: #393939;
  --text-shell: #f4f4f4;
  --text-shell-muted: #c6c6c6;
  --text-shell-faint: #a8a8a8;
  --focus-shell: #78a9ff;

  --bg-sidebar: #ffffff;
  --bg-sidebar-active: #e0e0e0;
  --text-sidebar: #525252;
  --text-sidebar-active: #161616;

  --text: #f4f4f4;
  --text-secondary: #c6c6c6;
  --text-muted: #a8a8a8;
  --text-inverse: #161616;

  --border: #393939;
  --border-strong: #525252;

  --accent: #78a9ff;
  --accent-hover: #a6c8ff;
  --accent-text: #a6c8ff;
  --accent-soft: #002d9c;

  --success: #42be65; --success-bg: #044317;
  --warning: #f1c21b; --warning-bg: #483700;
  --danger:  #fa4d56; --danger-bg:  #520408;
  --neutral: #c6c6c6; --neutral-bg: #393939;
}

/* ===== TEMA 3: tudo escuro ===== */
[data-theme="dark"] {
  --bg-app: #161616;
  --bg-surface: #262626;
  --bg-surface-subtle: #333333;
  --bg-surface-raised: #333333;
  --bg-control: #333333;

  --bg-shell: #161616;
  --bg-shell-hover: #262626;
  --border-shell: #393939;
  --text-shell: #f4f4f4;
  --text-shell-muted: #c6c6c6;
  --text-shell-faint: #a8a8a8;
  --focus-shell: #78a9ff;

  --bg-sidebar: #161616;
  --bg-sidebar-active: #262626;
  --text-sidebar: #c6c6c6;
  --text-sidebar-active: #ffffff;

  --text: #f4f4f4;
  --text-secondary: #c6c6c6;
  --text-muted: #a8a8a8;
  --text-inverse: #161616;

  --border: #393939;
  --border-strong: #525252;

  --accent: #78a9ff;
  --accent-hover: #a6c8ff;
  --accent-text: #a6c8ff;
  --accent-soft: #002d9c;

  --success: #42be65; --success-bg: #044317;
  --warning: #f1c21b; --warning-bg: #483700;
  --danger:  #fa4d56; --danger-bg:  #520408;
  --neutral: #c6c6c6; --neutral-bg: #393939;
}

@theme inline {
  --font-sans: var(--font-sans);
  --color-app: var(--bg-app);
  --color-surface: var(--bg-surface);
  --color-subtle: var(--bg-surface-subtle);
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
}

@layer base {
  html { font-family: var(--font-sans); background: var(--bg-app); color: var(--text); }
  body {
    margin: 0; background: var(--bg-app); color: var(--text);
    font-size: var(--text-md); line-height: 1.4;
    /* Marca do Carbon: números alinham por coluna em toda a interface. */
    font-variant-numeric: tabular-nums;
  }
  input, button, select, textarea { font: inherit; }
}
```

**Note a remoção deliberada:** a linha `* { border-radius: 0 !important; box-shadow: none !important; }` **não existe mais**. Ela anularia o `radius: 2px` do Carbon em todos os componentes, silenciosamente.

Note também que `.bg-dot-grid` some — o Carbon não usa textura de fundo.

- [ ] **Step 4: Verificar**

```bash
pnpm typecheck && pnpm build
```
Espera-se limpo. A aparência estará quebrada neste ponto (os componentes ainda usam tokens antigos como `--bg-sidebar-top`) — é esperado; as Tasks 2 e 3 corrigem. Se o build acusar token inexistente, apenas anote; não conserte componente aqui.

- [ ] **Step 5: Commit**

```bash
git add package.json pnpm-lock.yaml app/layout.tsx src/styles/tokens.css
git commit -m "feat(ui): tokens Carbon + IBM Plex Sans + lucide-react"
```

---

### Task 2: Shell — header, sidebar de ícones e route bar

**Files:**
- Create: `components/dashboard/global-header.tsx`, `components/dashboard/route-bar.tsx`
- Modify: `components/dashboard/sidebar.tsx`, `components/dashboard/nav-items.ts`, `app/(dashboard)/layout.tsx`
- Delete: `components/dashboard/topbar.tsx`

**Interfaces:**
- Consumes: tokens da Task 1; `navItemsForRole(role)` e o tipo `NavItem` existentes; `AccountMenu` existente; `signOut` de `@/app/login/actions`.
- Produces: `<GlobalHeader profileName role />`, `<Sidebar profileName profileRole />` (assinatura preservada), `<RouteBar />`.

- [ ] **Step 1: Acrescentar ícones ao mapa de navegação**

Em `components/dashboard/nav-items.ts`, acrescente ao tipo `NavItem` o campo:

```ts
  icon: LucideIcon;
```
com `import type { LucideIcon } from "lucide-react";`

E atribua a cada item (import dos ícones no topo):

| Rota | Ícone |
|---|---|
| `/dashboard` | `LayoutDashboard` |
| `/branches` | `Building2` |
| `/crm` | `KanbanSquare` |
| `/pipeline` | `Filter` |
| `/comissoes` | `Percent` |
| `/financial` | `Wallet` |
| `/metas` | `Target` |
| `/leads` | `UserPlus` |
| `/executives` | `Users` |
| `/advisors` | `UserCheck` |
| `/reports` | `FileChartColumn` |
| `/integracoes` | `Plug` |
| `/governanca` | `ClipboardList` |
| `/settings` | `Settings` |

**Preserve** `roles?` e `navItemsForRole` exatamente como estão.

- [ ] **Step 2: Criar o header global**

`components/dashboard/global-header.tsx` — server ou client conforme precisar do `AccountMenu`. Estrutura, com os valores do Soren:

- `<header>` fixo (`fixed inset-x-0 top-0 z-40`), altura **52px**, `bg-[var(--bg-shell)]`, `border-b border-[var(--border-shell)]`, `text-[var(--text-shell)]`, `px-3`, `flex items-center justify-between`, `print:hidden`.
- Esquerda: bloco de marca 36×36 (`RTX` em 13px semibold, `hover:bg-[var(--bg-shell-hover)]`) + rótulo do produto: `RTX` em 13px semibold seguido de `CRM Expansão` em 13px regular `text-[var(--text-shell-muted)]`, `gap-1`, `whitespace-nowrap`.
- Centro: busca global — `flex h-8 w-[min(440px,100%)] items-center gap-2 border border-[#525252] px-[9px] text-[var(--text-shell-faint)]`, com `<input>` transparente 13px, placeholder "Buscar…", **desabilitada** (mantém o comportamento atual). Ícone `Search` de 16px. Foco: `focus-within:border-[var(--focus-shell)] focus-within:outline-2 focus-within:outline-[var(--focus-shell)] focus-within:-outline-offset-1`.
- Direita: `AccountMenu` existente (reaproveite; ajuste só as cores para o header escuro).

Use `var(--border-shell)` etc. Onde o Soren tem `#525252` na borda da busca, use `var(--border-strong)` **apenas se** o valor bater no tema claro; caso contrário use um token novo. Não invente cor fora da tabela da spec.

- [ ] **Step 3: Reescrever a sidebar como barra de ícones**

`components/dashboard/sidebar.tsx` (mantém `"use client"` e a assinatura `{ profileName, profileRole }`):

- Estado local `expanded` (`useState(false)`), botão de alternância com `PanelLeftOpen`/`PanelLeftClose`.
- `<aside>` fixo em `top-[52px] bottom-0 left-0 z-30`, largura `50px` (recolhida) ou `240px` (expandida), `bg-[var(--bg-sidebar)]`, `border-r border-[var(--border-shell)]`, `transition-[width] duration-150`, `overflow-hidden`, `print:hidden`.
- Item: `<Link>` com `relative flex h-11 items-center gap-[14px] px-[18px] text-[14px] text-[var(--text-sidebar)] hover:bg-[var(--bg-sidebar-active)] hover:text-[var(--text-sidebar-active)]`; ícone 20px; rótulo em `<span>` escondido quando recolhida; quando recolhida o item usa `justify-center px-0`.
- **Ativo**: `bg-[var(--bg-sidebar-active)] text-[var(--text-sidebar-active)]` **mais a barra esquerda de 3px**:
  `before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-[var(--accent)] before:content-['']`.
  Ativo casa a rota exata **ou** subrota (`pathname.startsWith(href + "/")`) — preserve a lógica atual.
- Item desabilitado (`!item.enabled`): mesma altura, `text-[var(--text-muted)]`, `cursor-not-allowed`, sufixo "Em breve" só quando expandida.
- Rodapé: botão "Sair" (form com `signOut`), com ícone `LogOut`, mesmas classes de item, acima de `border-t border-[var(--border-shell)]`.
- Quando recolhida, cada item precisa de `title={item.label}` para não virar ícone mudo.

- [ ] **Step 4: Criar a route bar**

`components/dashboard/route-bar.tsx` (`"use client"`, usa `usePathname`):

- `<div>` com `flex h-7 items-center border-b border-[var(--border)] bg-[var(--bg-surface)] px-3 text-[12px] leading-4 text-[var(--text-secondary)] whitespace-nowrap overflow-x-auto print:hidden`.
- Deriva os segmentos do `pathname` por um mapa explícito rota→`{ section, page }`, no mesmo espírito do Soren:

```ts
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
```

Subrota (ex.: `/branches/<id>`, `/financial/rentabilidade`) substitui a página pelo último segmento com hífens trocados por espaço; para UUID, use o rótulo "Detalhe".

- Primeiro segmento: `text-[var(--text)] font-semibold`. Demais: `text-[var(--text-secondary)]`.
- Separador `|` entre segmentos, via `[&>span+span]:before:content-['|']` com margem 10px e cor `#8d8d8d` — ou implemente o separador como elemento próprio, o que for mais legível.

- [ ] **Step 5: Recompor o layout**

`app/(dashboard)/layout.tsx` — preserve **exatamente** o guard existente (`getCurrentProfile` → `redirect("/login")`). Só a composição visual muda:

```tsx
  return (
    <div>
      <GlobalHeader profileName={profile.name} profileRole={profile.role} />
      <Sidebar profileName={profile.name} profileRole={profile.role} />
      <div className="pt-[52px] pl-[50px] transition-[padding] duration-150">
        <RouteBar />
        <main className="h-[calc(100dvh-80px)] overflow-y-auto bg-[var(--bg-app)] p-6">
          {children}
        </main>
      </div>
    </div>
  );
```

**Nota sobre o padding esquerdo:** o Soren muda o padding do main conforme a sidebar expande. Como o estado de expansão é local da sidebar (client) e o layout é server component, mantenha o padding fixo em `50px` e faça a sidebar **sobrepor** o conteúdo quando expandida (ela já é `fixed` com `z-30`). Se preferir empurrar o conteúdo, será necessário elevar o estado — nesse caso PARE e relate em vez de reestruturar por conta própria.

Remova `components/dashboard/topbar.tsx` e seu import.

- [ ] **Step 6: Verificar**

```bash
pnpm typecheck && pnpm build && pnpm test
```
Build limpo, 340 testes verdes (nenhum teste toca UI).

- [ ] **Step 7: Commit**

```bash
git add components/dashboard "app/(dashboard)/layout.tsx"
git rm components/dashboard/topbar.tsx
git commit -m "feat(ui): shell Carbon — header 52px, sidebar de ícones, route bar"
```

---

### Task 3: Os oito primitivos + PageHeader

**Files:**
- Modify: `components/ui/button.tsx`, `panel.tsx`, `stat-row.tsx`, `data-table.tsx`, `chip.tsx`, `input.tsx`, `empty-state.tsx`
- Create: `components/ui/page-header.tsx`
- `semaforo-chip.tsx` fica **inalterado** (herda o novo `Chip`)

**Interfaces:**
- **Assinaturas preservadas**, sem exceção: `Button({variant,size,...})`, `Panel({title,actions,children,className})`, `StatRow({items})` com `{value,label,sublabel?,accent?}`, `DataTable({columns,rows,rowKey,emptyMessage})`, `Chip({children,tone})`, `Field/Input/Textarea`, `EmptyState({title,description?})`. Mudar assinatura quebraria as 14 telas.
- Produces: `PageHeader({ eyebrow?, title, description?, actions? })`.

- [ ] **Step 1: `Button` — 40px, radius 2px**

Mantenha a API. Novos estilos (valores do Soren):

- Base: `inline-flex items-center justify-center gap-2 h-10 min-h-10 px-4 text-[13px] font-normal leading-[18px] rounded-[2px] transition-colors duration-[120ms] disabled:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1`
- `primary`: `border border-[var(--accent)] bg-[var(--accent)] text-white hover:border-[var(--accent-hover)] hover:bg-[var(--accent-hover)]`; desabilitado `border-[#8d8d8d] bg-[#8d8d8d] text-white` → use um token `--disabled` se preferir, mas o valor é `#8d8d8d`.
- `secondary`: `border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text)] hover:bg-[var(--bg-app)]`
- `ghost`: `border border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-app)]`
- `danger`: `border border-[var(--danger)] bg-transparent text-[var(--danger)] hover:bg-[var(--danger-bg)]`
- `size: "sm"` vira o compacto do Soren: `h-5 min-h-5 min-w-[52px] px-2 text-[9px] leading-3`. `size: "md"` é o de 40px.

- [ ] **Step 2: `Panel` — card Carbon**

- Contêiner: `min-w-0 border border-[var(--border)] rounded-[2px] bg-[var(--bg-surface)]`
- Header (quando há `title`): `flex min-h-[57px] items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg-surface-subtle)] px-4 py-[14px]`; título `text-[16px] font-medium leading-[22px] text-[var(--text)]`
- Corpo: `p-4`

- [ ] **Step 3: `StatRow` — grade de métricas Carbon**

Troca a faixa dividida pela grade do Soren (`.enterprise-simulation-metrics`):

- Contêiner: `grid border-t border-l border-[var(--border)]` com colunas responsivas (`grid-cols-2 md:grid-cols-3 lg:grid-cols-4` ou `repeat(auto-fit,minmax(180px,1fr))` — escolha uma e use consistentemente).
- Célula: `min-w-0 border-r border-b border-[var(--border)] bg-[var(--bg-surface)] p-3`
- Label: `text-[12px] leading-4 text-[var(--text-secondary)]`
- Valor: `mt-[5px] block text-[32px] font-normal leading-[38px] text-[var(--text)] tabular-nums whitespace-nowrap`
- Sublabel (quando houver): `mt-1 text-[12px] leading-4 text-[var(--text-muted)]`
- Célula com `accent: true`: `border-t-[3px] border-t-[var(--accent)] bg-[var(--accent-soft)] pt-[9px]` e valor em `text-[var(--accent-text)]`

- [ ] **Step 4: `DataTable` — tabela Carbon**

- `<table>`: `w-full border-collapse text-[13px]`
- `<th>`: `h-10 bg-[var(--bg-app)] px-4 text-left text-[12px] font-medium text-[var(--text-secondary)]` + `border-b border-[var(--border)]`; respeite `align === "right"` → `text-right`
- `<td>`: `h-12 px-4 text-[var(--text)] border-b border-[var(--border)] whitespace-nowrap`
- `<tr>` do corpo: `hover:bg-[var(--bg-surface-subtle)]`
- **Borda só horizontal** — nenhuma borda vertical entre células.
- Mantenha o comportamento de `EmptyState` quando `rows` está vazio.

- [ ] **Step 5: `Chip` — status badge Carbon**

Mesma API (`tone`), aparência nova:

- Base: `inline-flex items-center gap-[6px] rounded-[12px] px-2 py-[3px] text-[12px] leading-4` **sem uppercase e sem tracking**
- Ponto: `before:h-[6px] before:w-[6px] before:rounded-full before:bg-current before:content-['']`
- Tons (fundo sólido suave + texto):
  - `success`: `bg-[var(--success-bg)] text-[var(--success)]`
  - `warning`: `bg-[var(--warning-bg)] text-[var(--warning)]`
  - `danger`: `bg-[var(--danger-bg)] text-[var(--danger)]`
  - `neutral`: `bg-[var(--neutral-bg)] text-[var(--neutral)]`
  - `accent`: `bg-[var(--accent-soft)] text-[var(--accent-text)]`

- [ ] **Step 6: `Field` / `Input` / `Textarea`**

- `Field` label: `block text-[12px] font-medium leading-4 text-[var(--text)] mb-1` — **remova `uppercase` e `tracking`** (Carbon não usa label caixa-alta).
- `Input`: `h-10 w-full px-3 rounded-none border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[13px] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1`
- `Textarea`: mesma linguagem, `min-h-[80px] py-2`.

- [ ] **Step 7: `EmptyState`**

Mantém a estrutura; tipografia: título `text-[13px] font-medium text-[var(--text-secondary)]`, descrição `text-[12px] text-[var(--text-muted)] mt-1`.

- [ ] **Step 8: Criar `PageHeader`**

`components/ui/page-header.tsx`:

```tsx
import { type ReactNode } from "react";

type Props = {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
};

/** Cabeçalho padrão de página (Carbon): título grande e leve, descrição opcional
 *  e ações à direita, separado do conteúdo por uma linha. */
export function PageHeader({ eyebrow, title, description, actions }: Props) {
  return (
    <div className="flex min-h-[84px] items-start justify-between gap-5 border-b border-[var(--border)] pb-5">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="m-0 mb-[6px] text-[12px] leading-4 text-[var(--text-muted)]">{eyebrow}</p>
        ) : null}
        <h1 className="m-0 text-[32px] font-normal leading-10 text-[var(--text)]">{title}</h1>
        {description ? (
          <p className="mt-[6px] mb-0 max-w-[680px] text-[14px] leading-5 text-[var(--text-secondary)]">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
```

- [ ] **Step 9: Verificar**

```bash
pnpm typecheck && pnpm build && pnpm test
```
340 testes verdes. Se algum teste falhar, você mudou comportamento — reverta e relate.

- [ ] **Step 10: Commit**

```bash
git add components/ui
git commit -m "feat(ui): primitivos Carbon (botão 40px, card, métrica, tabela 48px, badge)"
```

---

### Task 4: Varredura das 14 telas

**Files:** todas as `app/(dashboard)/**/page.tsx` e os diálogos em `app/(dashboard)/**/*-dialog.tsx`, `*-form.tsx`.

**Interfaces:** consome `PageHeader` e os primitivos da Task 3.

**Objetivo:** eliminar o visual antigo que ficou inline nas páginas. Os primitivos já cobrem a maior parte; aqui vai o que não passa por eles.

- [ ] **Step 1: Levantar o que está inline**

```bash
rg -n "text-\[24px\]|font-bold|uppercase tracking-\[0\.28px\]|h-8 px-3 bg-\[var\(--bg-surface\)\]" "app/(dashboard)" | tee /tmp/m10-sweep.txt
wc -l /tmp/m10-sweep.txt
```
Anote no relatório quantas ocorrências existem antes e depois.

- [ ] **Step 2: Extrair o select duplicado**

A classe de `<select>` está repetida como `SELECT_CLASS` em várias páginas. Crie `components/ui/select.tsx`:

```tsx
import { type SelectHTMLAttributes } from "react";

/** Select nativo com a aparência Carbon (trigger 40px, borda forte, foco azul). */
export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`h-10 rounded-none border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-[13px] text-[var(--text)] focus:outline-none focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1 ${className}`}
      {...props}
    />
  );
}
```

Substitua os usos de `SELECT_CLASS` por `<Select>` e apague as constantes duplicadas.

- [ ] **Step 3: Dar `PageHeader` a cada tela**

Para cada página, acrescente `<PageHeader>` no topo, com título em pt-BR coerente com a navegação e descrição curta de uma linha. Use a mesma tabela de rótulos da route bar (Task 2, Step 4) como referência de nomes. Onde a página já tiver um título solto (`<h1>`, `text-[24px] font-bold`), **substitua** — não empilhe dois títulos.

Exemplo (`/financial`):
```tsx
<PageHeader
  title="Financeiro"
  description="Capital captado, AUM e custo do capital consolidados por praça."
  actions={<Link href={`/financial/rentabilidade?mes=${monthKey}`} className="text-[13px] text-[var(--accent)] hover:underline">Lançar rentabilidade</Link>}
/>
```

- [ ] **Step 4: Alinhar tipografia solta**

Troque `text-[24px] font-bold` por `text-[32px] font-normal` apenas onde for título de página (o `PageHeader` já resolve). Labels que usavam `text-[12px] font-semibold uppercase tracking-[0.28px]` viram `text-[12px] font-medium` (sem caixa-alta) — Carbon não usa label uppercase.

- [ ] **Step 5: Diálogos**

Em cada `*-dialog.tsx`, ajuste o `Dialog.Content` para o padrão Carbon:
- contêiner: `border border-[var(--border-strong)] rounded-[2px] bg-[var(--bg-surface)] p-0` (o padding sai do contêiner e vai para as seções)
- header: `border-b border-[var(--border)] px-5 py-4`; título `text-[18px] font-normal leading-6`
- corpo: `px-5 py-5` com `max-h-[calc(90vh-126px)] overflow-y-auto`
- footer: `flex justify-end gap-2 border-t border-[var(--border)] bg-[var(--bg-surface-subtle)] px-5 py-3`

Mantenha `Dialog.Title` e `Dialog.Description` (acessibilidade) e a lógica de fechar-no-sucesso.

- [ ] **Step 6: Verificar**

```bash
pnpm typecheck && pnpm build && pnpm test && pnpm lint
```
340 testes verdes; build lista as mesmas rotas de antes.

- [ ] **Step 7: Commit**

```bash
git add "app/(dashboard)" components/ui/select.tsx
git commit -m "feat(ui): varredura Carbon nas telas (PageHeader, select, diálogos)"
```

---

### Task 5: Gate final

- [ ] **Step 1: Suíte, tipos e build em banco limpo**

```bash
supabase db reset
pnpm test && pnpm typecheck && pnpm build
```
Se der `AuthRetryableFetchError`, reinicie o Kong: `docker restart supabase_auth_RTX-CRM-Expansao supabase_kong_RTX-CRM-Expansao`, espere `/auth/v1/health` = 200 e rode de novo.

- [ ] **Step 2: E2E visual no browser**

Popular dados de demonstração e conferir, com `admin@rtx.local` / `Admin@12345`:
1. Header preto de 52px com marca, rótulo do produto e busca.
2. Sidebar recolhida (50px, só ícones) e expandida (240px, com rótulos); item ativo com barra azul de 3px.
3. Route bar mostrando "Seção | Página" e acompanhando a navegação.
4. `PageHeader` com título 32px em todas as telas.
5. Tabela com header 40px cinza e linhas de 48px, hover.
6. Botão primário azul `#0f62fe` de 40px com radius 2px.
7. Badge de status com ponto (semáforo em `/dashboard` e `/metas`).
8. Métricas em grade, valor 32px, célula de destaque azul.
9. Diálogo com footer cinza e ações à direita.
10. Os **3 temas** pelo menu da conta.
11. Nenhum resquício do visual antigo (dot-grid, labels uppercase, botões de 32px).

- [ ] **Step 3: Review final opus INLINE + merge**

Review do diff completo pelo controlador. Depois merge ff em `main`, push, e smoke de produção (as rotas devem responder igual: `/login` 200, protegidas 307). **Sem migration** — nada de banco muda.

---

## Self-Review

**Cobertura da spec:** tokens+fonte+dependência → Task 1. Shell (header/sidebar/route bar) → Task 2. Oito primitivos + PageHeader → Task 3. Varredura das telas e diálogos → Task 4. Critérios de aceitação → Task 5.

**Risco conhecido registrado no plano:** a remoção da trava `!important` é o ponto de maior alcance; o Step 2 da Task 5 confere tela a tela.

**Consistência:** as assinaturas dos oito primitivos são explicitamente preservadas (Task 3, bloco Interfaces) — é o que permite a Task 4 ser varredura e não reescrita.
