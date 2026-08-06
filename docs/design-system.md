# RTX CRM Expansão — Design System (Carbon)

**Fonte de verdade visual do projeto.** Descreve o sistema **como ele está implementado** após o marco M10 (2026-08-06), que adotou a linguagem visual do projeto **Soren-Consorcio-dashboard** (camada `.enterprise-shell`, base **IBM Carbon**).

Valores extraídos de `src/styles/tokens.css` e `components/`, verificados contra o CSS servido em produção.

| Documento | Situação |
|---|---|
| `_archive/design-system-flat-pre-m10.md` | Visual anterior (flat Salesforce/NetSuite, Inter, radius 0). **Revogado no M10.** |
| `_archive/design-system-close-crm.md` | Close CRM. Revogado antes disso. |
| `docs/specs/2026-08-06-m10-redesign-carbon.md` | Spec da adoção, com o mapeamento antes→depois. |

Stack: Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4 + Radix UI + `lucide-react`.

---

## 1. Princípio visual

SaaS B2B enterprise, **denso, técnico e operacional**. Header e sidebar pretos, conteúdo em cinza claro, superfícies brancas. Ferramenta de gestão — não peça de marketing.

Sem hero, glassmorphism, sombra pesada, gradiente decorativo ou canto muito arredondado. Radius é **2px**, e existe só para tirar a aspereza da borda — não para "amaciar" a interface.

**Números usam `tabular-nums` na aplicação inteira.** É marca do Carbon e o motivo de colunas de dinheiro alinharem verticalmente sem esforço.

## 2. Cor

Componentes consomem **somente variáveis semânticas**. Hex literal é proibido fora de `tokens.css` (onde os tokens nascem) e do HTML de e-mail (clientes de e-mail não suportam custom properties).

### Paleta Carbon — tema `light` (padrão)

| Papel | Token | Valor |
|---|---|---|
| Fundo da aplicação | `--bg-app` | `#f4f4f4` |
| Superfície | `--bg-surface` | `#ffffff` |
| Superfície sutil (header de card, footer de modal, toolbar) | `--bg-surface-subtle` | `#f8f8f8` |
| Borda | `--border` | `#e0e0e0` |
| Borda forte (inputs, controles) | `--border-strong` | `#c6c6c6` |
| Texto | `--text` | `#161616` |
| Texto secundário | `--text-secondary` | `#525252` |
| Texto suave | `--text-muted` | `#6f6f6f` |
| Ação / foco / seleção | `--accent` | `#0f62fe` |
| Hover da ação | `--accent-hover` | `#0353e9` |
| Texto sobre seleção | `--accent-text` | `#0043ce` |
| Seleção suave | `--accent-soft` | `#edf5ff` |
| Desabilitado | `--disabled` | `#8d8d8d` |

### Shell (invariante nos 3 temas)

Header e sidebar são **sempre escuros**, independente do tema — por isso têm tokens próprios, que não mudam entre temas:

`--bg-shell: #161616` · `--bg-shell-hover: #262626` · `--border-shell: #393939` · `--text-shell: #f4f4f4` · `--text-shell-muted: #c6c6c6` · `--text-shell-faint: #a8a8a8` · `--focus-shell: #78a9ff` · `--border-shell-strong: #525252` · `--text-separator: #8d8d8d`

Usar um token de tema (ex.: `--bg-sidebar-active`) dentro do header quebraria no tema invertido. Este é o motivo da separação.

### Status

| Estado | Fundo | Texto |
|---|---|---|
| `success` | `#defbe6` | `#198038` |
| `warning` | `#fff1c2` | `#8a5d00` |
| `danger` | `#fff1f1` | `#da1e28` |
| `neutral` | `#e0e0e0` | `#525252` |

### Os três temas

`light` (padrão, valores Carbon literais do Soren) · `inverted` (conteúdo escuro, sidebar clara) · `dark` (tudo escuro). Vivem em `[data-theme]` no `<html>`, persistidos por cookie, trocáveis pelo menu da conta no header.

Nos temas escuros o acento clareia para `#78a9ff` — `#0f62fe` não atinge contraste sobre `#161616`.

## 3. Tipografia

**IBM Plex Sans** (`--font-ibm-plex-sans` via `next/font/google`, pesos 400/500/600), fallback Inter.

| Uso | Tamanho | Peso |
|---|---|---|
| Título de página | **32px** | **400** (line-height 40px) |
| Título de modal | 18px | 400 |
| Título de card | 16px | 500 |
| Valor de métrica | **32px** | 400 (line-height 38px) |
| Corpo, tabela, botão | **13px** | 400 |
| Navegação, descrição de página | 14px | 400 |
| Label de formulário, route bar, badge | 12px | 500 |

Título de página é **grande e leve** — 32px com peso 400. É o oposto da convenção "título = negrito"; no Carbon a hierarquia vem do tamanho, não do peso. Labels **não são caixa-alta**.

## 4. Shell

```
┌────────────────────────────────────────────────────────┐
│ header 52px  #161616 — marca · produto · busca · conta │  fixed, z-40
├────┬───────────────────────────────────────────────────┤
│ 50 │ route bar 28px — "Seção | Página"                 │
│ px ├───────────────────────────────────────────────────┤
│ ↕  │  conteúdo — padding 24px, scroll interno          │
│240 │  height: calc(100dvh - 80px)                      │
└────┴───────────────────────────────────────────────────┘
```

**Header** (`components/dashboard/global-header.tsx`): 52px, `--bg-shell`, borda inferior `--border-shell`, `print:hidden`. Marca 36×36, rótulo do produto 13px, busca global de 32px com borda `--border-shell-strong` e foco `--focus-shell`, menu da conta à direita (troca de tema e logout).

**Sidebar** (`components/dashboard/sidebar.tsx`): fixa em `top: 52px`, **50px** recolhida / **240px** expandida, `useState` local, transição de 150ms. Item: 44px, gap 14px, ícone Lucide 20px, 14px. Ativo: fundo `--bg-sidebar-active`, texto `--text-sidebar-active` e **barra esquerda de 3px em `--accent`**. Recolhida: ícones centralizados, rótulos ocultos, `title` para não virar ícone mudo. Expandida **sobrepõe** o conteúdo (é `fixed z-30`).

Filtro por papel via `navItemsForRole(role)` — Financeiro e Integrações não aparecem para executivo. É conveniência; o guard da página e a RLS continuam sendo a barreira real.

**Route bar** (`components/dashboard/route-bar.tsx`): 28px, branca, 12px; segmentos derivados do `pathname` por mapa explícito, separados por `|`; primeiro segmento em `--text` peso 600.

## 5. Componentes

Nove primitivos em `components/ui/`. **Reuse antes de criar o décimo** — foi a estabilidade das assinaturas que permitiu reestilizar 20 telas sem reescrevê-las.

| Componente | Especificação |
|---|---|
| `Button` | 40px, radius 2px, padding `0 16px`, 13px/400. `primary` fundo `--accent`; `secondary` borda `--border-strong` sobre branco; `ghost`; `danger` contorno `--danger`. `size="sm"` é o compacto de 20px. |
| `Panel` | Borda `--border`, radius 2px. Header 57px com fundo `--bg-surface-subtle` e título 16px/500. Corpo `p-4`. |
| `StatRow` | Grade de métricas: borda superior+esquerda no contêiner, cada célula com borda direita+inferior. Label 12px; valor **32px/400** com `tabular-nums`. Célula `accent` ganha borda superior de 3px `--accent`, fundo `--accent-soft` e valor `--accent-text`. |
| `DataTable<T>` | 13px. `th` 40px fundo `--bg-app`, 12px/500. `td` **48px**. **Borda só horizontal.** Hover `--bg-surface-subtle`. Renderiza `EmptyState` sozinha quando vazia — passe `emptyMessage`. |
| `Chip` | Badge Carbon: radius 12px, fundo sólido suave + **ponto de 6px** (`::before`), 12px, sem caixa-alta. Único lugar com cor de status. |
| `SemaforoChip` | Semântica sobre o `Chip`: verde "No ritmo", amarelo "Atenção", vermelho "Crítico". |
| `Field`/`Input`/`Textarea` | Input 40px, radius 0, borda `--border-strong`, 13px; foco borda `--accent` + `outline 2px` offset `-1px`. Label 12px/500 sem caixa-alta. |
| `Select` | Nativo com aparência Carbon, 40px. Substituiu o `SELECT_CLASS` que estava duplicado nas páginas. |
| `PageHeader` | **Obrigatório em toda página.** `min-height 84px`, borda inferior; eyebrow 12px opcional, título 32px/400, descrição 14px (max 680px), ações à direita. |
| `EmptyState` | Título 13px secundário, descrição 12px suave. Também é o estado de erro — leitura que falha vira `EmptyState`, nunca tela quebrada. |

**Diálogos** (Radix): contêiner sem padding, radius 2px, borda `--border-strong`. Header `px-5 py-4` com borda inferior e título 18px/400. Corpo `px-5 py-5` com scroll interno quando longo. **Footer `--bg-surface-subtle`, `px-5 py-3`, ações à direita**, Cancelar antes de confirmar. Largura acompanha o conteúdo (420–760px), sempre `max-w-[95vw]`. `Dialog.Title` e `Dialog.Description` obrigatórios; fechar-no-sucesso é ajustado durante o render, sem `useEffect`.

## 6. Gráficos

Sem biblioteca de gráfico. SVG inline (ver `app/(dashboard)/financial/aum-chart.tsx`): `viewBox` fixo em contêiner `overflow-x-auto`, cor por `var(--...)` no atributo de apresentação, `role="img"` + `aria-label` com o valor, guardas para série vazia e máximo zero.

## 7. Formatação

Interface em pt-BR; banco em inglês/snake_case. `Intl.NumberFormat("pt-BR")` para moeda e percentual. Ausência exibe `—`.

Datas nunca passam por `new Date(stringDeData)` — use `formatDateBR` (`lib/format.ts`) ou o constructor numérico. Entrada numérica passa por `parseNumberBR` (`lib/format-number.ts`), que aceita `1.234,56` e `5000.50`.

## 8. Impressão

`/reports/print` e `/governanca/print` reusam as telas com header e sidebar em `print:hidden`. As views de impressão têm tipografia própria, deliberadamente fora do padrão de tela.

## 9. Acessibilidade

Foco sempre visível (`outline 2px` em `--accent`, ou `--focus-shell` sobre o shell escuro). Ícones da sidebar recolhida têm `title`. Tabela usa `<th scope="col">`. Gráfico tem `role="img"` + `aria-label`. Diálogo Radix exige `Title` e `Description`.

## 10. Faça / Não faça

**Faça:** consuma variáveis semânticas · use os nove primitivos · dê `PageHeader` a toda página · mantenha a densidade Carbon (tabela 48px, botão 40px) · alinhe número à direita · trate `.error` como `EmptyState` · use os tokens `--*-shell` dentro do header/sidebar.

**Não faça:** hex literal em componente · radius acima de 2px · sombra, gradiente, emoji · badge colorido fora de `Chip`/`SemaforoChip` · label em caixa-alta · título de página em negrito (é 32px/400) · dependência nova de UI ou gráfico · `<Button>` dentro de `<Link>`.

## 11. Processo

Antes de construir **qualquer layout ou tela nova**, pare e alinhe com o Kaio — ele fornece instruções e modelos de referência. Portão obrigatório. Lógica, dados e arquitetura seguem com autonomia.

## 12. Arquivos relacionados

```txt
src/styles/tokens.css                        fonte técnica dos tokens
docs/specs/2026-08-06-m10-redesign-carbon.md spec da adoção (mapeamento antes→depois)
docs/design/referencias/                     capturas de referência
_archive/design-system-flat-pre-m10.md       visual anterior (revogado)
_archive/design-system-close-crm.md          Close CRM (revogado)
```

**Origem da cópia:** `/Users/kaiobp/Documents/Soren-Consorcio-dashboard` — `src/app/globals.css` (bloco `.enterprise-shell`), `src/components/layout/operational-shell.tsx` e `docs/DESIGN_SYSTEM.md`.
