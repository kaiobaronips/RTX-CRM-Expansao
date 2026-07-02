# Close CRM Dashboard Specification

Stack alvo:

- Next.js 16.2.9
- React 19.2.4
- React DOM 19.2.4
- TypeScript 5
- Tailwind CSS 4
- PostCSS com `@tailwindcss/postcss`
- Radix UI: Dialog, Select, Separator, Tabs, Tooltip

Fonte visual: Figma `Close - Sales CRM SaaS UI (Community)`.

Objetivo: implementar um dashboard CRM/Sales SaaS seguindo fielmente a linguagem visual do arquivo Close CRM: sidebar escura, topbar clara, área de trabalho cinza-clara, controles compactos, cards discretos, tabelas densas, pipeline tipo kanban e componentes B2B operacionais.

## 1. Estrutura de arquivos recomendada

```txt
/src/styles/tokens.css
/docs/design-system.md
/docs/dashboard-spec.md
/app/globals.css
/app/(dashboard)/layout.tsx
/app/(dashboard)/dashboard/page.tsx
/app/(dashboard)/contacts/page.tsx
/app/(dashboard)/opportunities/page.tsx
/app/(dashboard)/workflows/page.tsx
/components/dashboard/dashboard-shell.tsx
/components/dashboard/sidebar.tsx
/components/dashboard/top-search-bar.tsx
/components/dashboard/page-header.tsx
/components/dashboard/filter-bar.tsx
/components/dashboard/metric-tile.tsx
/components/dashboard/leaderboard-card.tsx
/components/dashboard/contacts-table.tsx
/components/dashboard/pipeline-board.tsx
/components/dashboard/pipeline-card.tsx
/components/dashboard/workflow-builder.tsx
/components/ui/action-button.tsx
/components/ui/icon-button.tsx
/components/ui/ds-badge.tsx
/components/ui/ds-card.tsx
/components/ui/ds-dropdown.tsx
/lib/dashboard-data.ts
```

## 2. Importação dos tokens

Em `/app/globals.css`, importar Tailwind e os tokens:

```css
@import "tailwindcss";
@import "../src/styles/tokens.css";
```

Ajuste o caminho conforme a estrutura real do projeto. Se `globals.css` estiver dentro de `/src/app`, o import dos tokens provavelmente será:

```css
@import "tailwindcss";
@import "../styles/tokens.css";
```

Não duplique tokens no `tailwind.config`. Como o projeto usa Tailwind CSS 4, priorize o CSS-first config via `@theme inline` já incluído em `tokens.css`.

## 3. Layout base

### DashboardShell

`DashboardShell` deve compor:

- Sidebar escura à esquerda.
- Área principal com fundo `var(--color-app-bg)`.
- TopSearchBar fixa no topo da área principal.
- Conteúdo de página abaixo do header/filtros.

Propriedades sugeridas:

```ts
type DashboardShellProps = {
  children: React.ReactNode;
  sidebarMode?: "expanded" | "collapsed";
  activeItem?: "inbox" | "opportunities" | "leads" | "contacts" | "workflows" | "conversations" | "reports" | "settings";
  activeSubItem?: string;
};
```

Use sidebar expandida em:

- `/dashboard`
- `/contacts`
- `/integrations`
- `/settings`

Use sidebar colapsada em:

- `/opportunities`
- `/workflows`
- telas com canvas horizontal amplo

## 4. Sidebar

### Itens principais

Itens obrigatórios:

- Inbox
- Opportunities
- Leads
- Contacts
- Workflows
- Conversations
- Reports
- Support & FAQs
- Integrations
- Settings
- Collapse / Logout

Submenus para Reports:

- Activity Overview
- Activity Comparison
- Opportunity Funnels
- Status Changes
- Explorer
- Sent Email

Smart Views para Contacts/Leads:

- Untouched Leads
- Leads to Call
- Leads Never Emailed
- Email Opened This Week

### Regras visuais

Expandida:

- Largura 256px.
- Fundo `#191919`.
- Bloco de conta no topo com fundo preto.
- Itens com altura 34px.
- Item ativo com `#2E2E2E`, radius 999px.
- Texto dos itens inativos `#C6C6C6`.
- Texto de subitens `#919191`.

Colapsada:

- Largura 68px.
- Ícones centralizados.
- Item ativo com cápsula `#2E2E2E`.
- Usar em pipeline e workflow.

## 5. TopSearchBar

Componente fixo no topo da área principal.

Elementos:

- Searchbox à esquerda.
- Ações à direita: phone/contact, help center e dropdown arrows.

Visual:

- Altura: 58px.
- Fundo: branco.
- Borda inferior: `#E2E2E2`.
- Searchbox: 534px x 42px.
- Radius: 8px.
- Fundo searchbox: `#F1F1F1` para páginas padrão; branco com borda em contextos de busca ativa.
- Placeholder: `Search...`, 14px, `#767676`.

## 6. PageHeader

Propriedades sugeridas:

```ts
type PageHeaderProps = {
  title: string;
  subtitle?: React.ReactNode;
  titleDropdown?: boolean;
  actions?: React.ReactNode;
};
```

Visual:

- Fundo branco.
- Borda superior e inferior `#F2F2F2`.
- Padding horizontal 20px/24px.
- Título 24px bold.
- Ações alinhadas à direita.

Exemplos:

Activity Overview:

- Título: `Activity Overview`
- Dropdown arrow ao lado.
- Ações: `Save As...`, menu dots, divider, link icon.

Contacts:

- Título: `Contacts`
- Subtitle com ícone user + `7 · Set limit`
- Ações: email, phone dropdown, workflow dropdown, divider, plus, link, dots.

## 7. FilterBar

Usar em todas as páginas com dados.

Activity Overview:

- This Week
- Compare to
- All Leads
- All Users with data
- View selector/table icon

Contacts:

- Add Filter
- Sort
- View selector/table icon

Pipeline:

- This Week
- Compare to
- All Leads
- All Users
- Actual Value (Annualized)
- Options

Visual:

- Altura 32px.
- Texto 14px medium.
- Ícones 20px.
- Dividers verticais de 20px/24px.
- Controles sem fundo pesado.

Implementação com Radix:

- Use `@radix-ui/react-select` para filtros com opções.
- Use `@radix-ui/react-separator` para dividers.
- Use `@radix-ui/react-tooltip` para ícones sem texto.

## 8. Página `/dashboard` — Activity Overview

Base visual: frame `Close - Activity - Overview`.

### Layout

- Sidebar expandida.
- TopSearchBar.
- PageHeader com título `Activity Overview`.
- FilterBar.
- Conteúdo com grid de métricas à esquerda e Leaderboard à direita.

### Métricas

Grid de 4 colunas de cards, cada card 178px x 160px, gap 24px.

Cards sugeridos:

```ts
const metrics = [
  { value: "2", label: "Created Leads" },
  { value: "0", label: "Outbound Calls", subnote: "All types" },
  { value: "0", label: "Inbound Calls", subnote: "All types" },
  { value: "0s", label: "All Calls", subnote: "Average duration" },
  { value: "0", label: "Sent Emails", subnote: "All types" },
  { value: "1", label: "Received Emails", subnote: "All types" },
  { value: "3", label: "Opportunities", subnote: "Created" },
  { value: "0", label: "Opportunities", subnote: "Won" },
  { value: "$0", label: "Opportunities", subnote: "Value won - annualized" },
  { value: "$0", label: "Opportunities", subnote: "Value lost - annualized" },
];
```

### MetricTile

Props:

```ts
type MetricTileProps = {
  value: string;
  label: string;
  subnote?: string;
  dropdown?: boolean;
  addTile?: boolean;
};
```

Visual:

- Valor: 24px bold, azul `#3780B7`.
- Label: 14px semibold.
- Subnote: 12px uppercase, `#5E5E5E`.
- Card com borda `#E2E2E2`, radius 4px.

### LeaderboardCard

Largura 328px.

Conteúdo:

- Título `Leaderboard`.
- Select/label `Opportunities`.
- Subnote `Won`.
- Placeholder de estado vazio.
- Texto de orientação.

Não usar gráfico real se não houver dados. O estado vazio é parte importante do design.

## 9. Página `/contacts` — Contacts Table

Base visual: frame `Close - Contacts`.

### Layout

- Sidebar expandida.
- TopSearchBar.
- PageHeader title `Contacts`.
- FilterBar.
- Tabela full-width.

### Dados sugeridos

```ts
const contacts = [
  { name: "Bruce Wayne", title: "The Dark Knight", lead: "Wayne Enterprises (Example Lead)" },
  { name: "Tobias Funke", title: "Blue Man Group (Understudy)", lead: "Bluth Company (Example Lead)" },
  { name: "Gob Bluth", title: "Magician", lead: "Bluth Company (Example Lead)" },
  { name: "Close Support Team", title: "", lead: "Close (Example Lead)" },
  { name: "Customer Success Team", title: "", lead: "Close (Example Lead)" },
  { name: "Nick Persico", title: "Director of Sales & Marketing", lead: "Close (Example Lead)" },
  { name: "Close Sales Team", title: "", lead: "Close (Example Lead)" },
];
```

### Colunas

- Name: 411px.
- Email icon: 42px.
- Phone icon: 42px.
- Title: 347px.
- Lead: flex.

### Visual

- Header: 34px, fundo `#F9F9F9`, texto 14px bold.
- Row: 34px, borda inferior `#F1F1F1`.
- Links de nomes: `#3780B7`.
- Células: 14px medium.
- Ícones em colunas estreitas centralizados.
- Tabela deve ter overflow horizontal em telas menores.

## 10. Página `/opportunities` — Opportunity Pipeline

Base visual: frame `Close - Opportunity Pipeline`.

### Layout

- Sidebar colapsada.
- TopSearchBar com modo search ativo opcional.
- Header/filtros no topo.
- Board horizontal com colunas de pipeline.

### Colunas sugeridas

```ts
const pipelineStages = [
  {
    name: "Annualized Value",
    value: "$4,000",
    status: "Active Opportunities",
    cards: [
      { lead: "Bluth Company (Example Lead)", value: "$3,000", probability: "75%", date: "30/5/2024" },
      { lead: "Close (Example Lead)", value: "$500", probability: "75%", date: "29/5/2024" },
      { lead: "Wayne Enterprises (Example Lead)", value: "$500", probability: "75%", date: "29/5/2024" },
    ],
  },
  { name: "Annualized Value", value: "$0", status: "No matching opportunities", cards: [] },
  { name: "Contract Sent", value: "$0", badge: "CONTRACT SENT", status: "0 opportunities", cards: [] },
  { name: "Annualized Value", value: "$0", status: "No matching opportunities", cards: [] },
];
```

### Pipeline board visual

- Fundo geral `#F9F9F9`.
- Colunas com largura aproximada 362px.
- Header de coluna com fundo `#E5F3FF`.
- Header com texto 12px semibold uppercase e letter-spacing 0.48px.
- Divisórias verticais `#E2E2E2` ou `#F1F1F1`.
- Cards com largura 336px, radius 8px, sombra leve.
- Empty state com texto 12px medium `#5E5E5E`.
- Board deve permitir scroll horizontal.

## 11. Página `/workflows` — Workflow Builder

Base visual: frame `Close - New Workflow`.

### Layout

- Sidebar colapsada.
- Topbar.
- Header com `Back to Workflows`, botão `Cancel`, botão `Save`.
- Área central com cards conectados verticalmente.

### Componentes

- TriggerCard.
- AssignUserCard.
- AddStepButton.
- ExitButton.

### Visual

- Cards com largura 384px.
- Trigger card: 384px x 80px.
- Assign User card: 384px x 109px.
- Dividers internos `#E2E2E2`.
- Conectores verticais no centro.
- Botões de ação com altura 32px e radius 999px.

## 12. Componentes UI necessários

### ActionButton

```ts
type ActionButtonProps = {
  children: React.ReactNode;
  icon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  variant?: "secondary" | "primary" | "ghost";
  size?: "sm" | "md";
};
```

Padrão visual:

- `secondary`: fundo branco, borda `#E2E2E2`, sombra `--shadow-button`, radius full.
- `primary`: fundo `#3780B7`, texto branco, radius full.
- `ghost`: sem fundo e sem borda.

### DsCard

```ts
type DsCardProps = {
  children: React.ReactNode;
  variant?: "metric" | "panel" | "pipeline" | "dashed";
};
```

### DsBadge

```ts
type DsBadgeProps = {
  children: React.ReactNode;
  tone?: "warning" | "neutral" | "success";
};
```

### Dropdown/Select

Usar Radix Select para filtros. Manter trigger sem fundo pesado, com ícone à direita.

Não adicionar `@radix-ui/react-dropdown-menu` sem autorização, porque a stack informada não lista esse pacote.

## 13. Estados

### Loading

Use skeletons discretos:

- Fundo `#F1F1F1`.
- Radius 4px/8px.
- Sem shimmer muito chamativo.

### Empty state

Usar texto 12px ou 14px medium, `#5E5E5E` ou `#919191`.

Não usar ilustrações grandes, salvo Leaderboard.

### Error state

Usar texto `#E5484D`, mas manter a superfície branca e bordas discretas.

## 14. Regras de implementação com Tailwind 4

Preferir classes semânticas do `tokens.css` quando disponíveis:

```tsx
<div className="ds-shell">
  <aside className="ds-sidebar ds-sidebar-expanded" />
</div>
```

Para ajustes específicos, usar Tailwind com variáveis:

```tsx
<div className="bg-[var(--color-app-bg)] text-[var(--color-text)]" />
```

Não hardcodar cores diretamente nos componentes, exceto em casos temporários. Usar sempre `var(--color-...)`.

## 15. Prompt pronto para Codex

Use este prompt no Codex dentro do repositório:

```txt
Leia e use como fonte de verdade os arquivos:

- /docs/design-system.md
- /docs/dashboard-spec.md
- /src/styles/tokens.css

O projeto usa Next.js 16, React 19, TypeScript 5, Tailwind CSS 4 e Radix UI com Dialog, Select, Separator, Tabs e Tooltip.

Implemente um dashboard CRM/Sales SaaS seguindo o design system extraído do Figma Close CRM. O resultado deve parecer uma aplicação B2B densa e operacional, não uma landing page.

Crie a estrutura:

- /app/(dashboard)/layout.tsx
- /app/(dashboard)/dashboard/page.tsx
- /app/(dashboard)/contacts/page.tsx
- /app/(dashboard)/opportunities/page.tsx
- /components/dashboard/dashboard-shell.tsx
- /components/dashboard/sidebar.tsx
- /components/dashboard/top-search-bar.tsx
- /components/dashboard/page-header.tsx
- /components/dashboard/filter-bar.tsx
- /components/dashboard/metric-tile.tsx
- /components/dashboard/leaderboard-card.tsx
- /components/dashboard/contacts-table.tsx
- /components/dashboard/pipeline-board.tsx
- /components/dashboard/pipeline-card.tsx
- /components/ui/action-button.tsx
- /components/ui/ds-card.tsx
- /components/ui/ds-badge.tsx
- /lib/dashboard-data.ts

Use os tokens CSS, não invente uma nova paleta. A sidebar deve usar #191919, o conteúdo principal #F9F9F9, os cards branco com borda #E2E2E2, os links/métricas #3780B7, e o badge de pipeline #FBCC09.

Mantenha a densidade visual do Figma: topbar compacta, tabela com linhas de 34px, botões pill de 32px, metric cards de 178x160, sidebar expandida de 256px e sidebar colapsada de 68px.

Não instale dependências novas. Use apenas React, Next, Tailwind e os pacotes Radix já existentes. Para ícones, se não houver biblioteca instalada, crie componentes SVG inline simples.

Implemente as páginas Activity Overview, Contacts e Opportunity Pipeline com dados mockados em /lib/dashboard-data.ts. Garanta responsividade: em telas pequenas, a tabela e o kanban devem ter overflow horizontal; a sidebar deve poder virar drawer usando Radix Dialog.

Após implementar, revise visualmente para garantir que o dashboard pareça derivado do Figma Close CRM, com sidebar escura, controles compactos, bordas finas, texto Inter e acento azul #3780B7.
```

## 16. Checklist de aceitação visual

- [ ] Sidebar expandida tem 256px.
- [ ] Sidebar colapsada tem 68px.
- [ ] Fundo principal é `#F9F9F9`.
- [ ] Topbar e headers são brancos.
- [ ] Searchbox tem 534px x 42px no desktop.
- [ ] Título de página tem 24px bold.
- [ ] Cards de métrica têm 178px x 160px.
- [ ] Tabela usa linhas de 34px.
- [ ] Links e métricas usam `#3780B7`.
- [ ] Pipeline usa headers azul-claro `#E5F3FF`.
- [ ] Badges amarelos usam `#FBCC09`.
- [ ] Botões são pill, 32px de altura.
- [ ] Não há gradientes, glassmorphism ou sombras fortes.
