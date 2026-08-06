# RTX CRM Expansão — Design System

**Fonte de verdade visual do projeto.** Descreve o sistema **como ele está implementado**, não uma intenção de design. Cada valor aqui foi extraído do código em `src/styles/tokens.css` e `components/`, e pode ser verificado lá.

Substitui e consolida três documentos que se contradiziam:

| Documento | Situação |
|---|---|
| `docs/design-system.md` (Close CRM SaaS UI) | **Revogado.** Arquivado em `_archive/design-system-close-crm.md`. Descrevia botões pill, cantos arredondados e sombras — todos abandonados no checkpoint de 03/07/2026. |
| `docs/design/ui-direcao-visual.md` | **Vigente como registro histórico** do checkpoint aprovado. Suas decisões estão absorvidas aqui. |
| `src/styles/tokens.css` | **Fonte técnica.** Este documento descreve o que aquele arquivo define. |

Stack: Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4 + Radix UI.

---

## 1. Princípio visual

Sistema corporativo **robusto e denso**, na linhagem Salesforce / Oracle NetSuite. É uma ferramenta de trabalho para a diretoria de uma holding financeira, não um produto de consumo.

O requisito de percepção é explícito e inegociável: **não pode parecer "feito por IA"**. Isso significa, na prática, ausência de todos os sinais que hoje denunciam interface gerada — gradientes, glassmorphism, sombras decorativas, cantos amigáveis, emojis, badges coloridos espalhados, ilustrações genéricas, muito respiro vertical.

A separação entre elementos é feita **exclusivamente por borda hairline de 1px e por divisórias**. Nunca por elevação.

Muita informação em tela, hierarquia por peso tipográfico e por contraste de superfície — não por tamanho e cor.

## 2. As duas travas invioláveis

```css
--radius: 0px;
--shadow: none;
```

E, no `@layer base` do `tokens.css`, a trava global:

```css
* { border-radius: 0 !important; box-shadow: none !important; }
```

**Leia isto antes de tentar qualquer mudança de arredondamento ou elevação:** esse seletor universal com `!important` anula silenciosamente qualquer `border-radius` ou `box-shadow` declarado em qualquer componente, biblioteca ou inline style. Não gera erro, não gera aviso — o estilo simplesmente não aparece.

É intencional: garante que nenhum componente de terceiros (Radix, um snippet copiado, um componente novo escrito às pressas) reintroduza o visual arredondado por descuido. Se algum dia a direção visual mudar, **essa linha é o primeiro lugar a mexer** — antes dela, nenhuma outra alteração de radius/sombra terá efeito.

## 3. Cor

### 3.1 Regra de consumo

Componentes consomem **somente variáveis semânticas**: `var(--bg-app)`, `var(--bg-surface)`, `var(--text)`, `var(--border)`, `var(--accent)` e afins.

**Hex literal é proibido no código de UI.** A única exceção documentada é o HTML de e-mail (`lib/email/weekly-digest-html.ts`), porque clientes de e-mail não suportam custom properties.

O motivo não é estético: os três temas trocam de valor por `[data-theme]`, então um hex literal fica preso a um tema e quebra nos outros dois.

### 3.2 Paleta bruta

| Token | Valor | Papel |
|---|---|---|
| `--eerie` | `#1b1b1b` | Preto institucional. Substituiu o `#191919` do Close CRM. |
| `--accent-blue` | `#3780b7` | Acento único do sistema. |

### 3.3 Os três temas

O tema vive em `[data-theme]` no `<html>`, persistido por cookie (SSR sem flash). Trocável pelo menu da conta na sidebar.

| Variável | `light` (padrão) | `inverted` | `dark` |
|---|---|---|---|
| `--bg-app` | `#f7f7f7` | `#1b1b1b` | `#1b1b1b` |
| `--bg-surface` | `#ffffff` | `#212121` | `#212121` |
| `--bg-surface-raised` | `#ffffff` | `#242424` | `#242424` |
| `--bg-control` | `#f1f1f1` | `#2a2a2a` | `#2a2a2a` |
| `--bg-sidebar` | `#1b1b1b` | `#ffffff` | `#1b1b1b` |
| `--bg-sidebar-top` | `#000000` | `#f1f1f1` | `#000000` |
| `--bg-sidebar-active` | `#2e2e2e` | `#e8e8e8` | `#2e2e2e` |
| `--text` | `#2e2e2e` | `#ececec` | `#ececec` |
| `--text-secondary` | `#5e5e5e` | `#b0b0b0` | `#b0b0b0` |
| `--text-muted` | `#8a8a8a` | `#8a8a8a` | `#8a8a8a` |
| `--text-inverse` | `#ffffff` | `#1b1b1b` | `#1b1b1b` |
| `--text-sidebar` | `#c6c6c6` | `#4a4a4a` | `#c6c6c6` |
| `--text-sidebar-muted` | `#919191` | `#767676` | `#919191` |
| `--text-sidebar-active` | `#ffffff` | `#1b1b1b` | `#ffffff` |
| `--border` | `#e2e2e2` | `#333333` | `#333333` |
| `--border-strong` | `#cfcfcf` | `#454545` | `#454545` |
| `--border-sidebar` | `#3a3a3a` | `#e2e2e2` | `#3a3a3a` |
| `--accent` | `#3780b7` | `#5f9fd0` | `#5f9fd0` |
| `--accent-hover` | `#2f6f9f` | `#7db4dd` | `#7db4dd` |
| `--danger` | `#b3261e` | `#e5484d` | `#e5484d` |
| `--success` | `#1e7d32` | `#46a758` | `#46a758` |
| `--warning` | `#b58900` | `#d4b106` | `#d4b106` |

O acento clareia nos temas escuros (`#3780b7` → `#5f9fd0`) porque o azul original não atinge contraste suficiente sobre `#212121`.

### 3.4 Disciplina de cor

O sistema é **monocromático com um acento**. Cor tem função, nunca decoração.

- `--accent`: valores de métrica, links de entidade, estado ativo, foco.
- `--success` / `--warning` / `--danger`: **exclusivamente semáforo e status funcional**. Verde não significa "bonito", significa "no ritmo".
- Nenhuma outra cor entra no sistema sem passar por token.

**Badge colorido só existe dentro de `Chip` ou `SemaforoChip`.** Fora deles, nada colorido — essa regra é o que impede o dashboard de virar um mosaico.

## 4. Tipografia

Família única: **Inter** (`--font-sans`, com fallback de sistema).

| Token | Valor | Uso |
|---|---|---|
| `--text-xs` | 10px | "Em breve" na navegação |
| `--text-sm` | 12px | Labels uppercase, metadados, hints |
| `--text-md` | 14px | **Padrão de toda a UI** |
| `--text-lg` | 16px | Título de painel |
| `--text-xl` | 20px | Raro |
| `--text-2xl` | 24px | Número de KPI, título de página |

Pesos: `400` regular · `500` medium · `600` semibold · `700` bold.

Letter-spacing: `--tracking-md: 0.28px` e `--tracking-lg: 0.48px`, aplicados **apenas em labels uppercase**.

**Padrão de label:** 12px, `font-semibold`, `uppercase`, `tracking-[0.28px]`, cor `--text-secondary`. Aparece em `Field`, `StatRow`, cabeçalho de `DataTable` e seletores de filtro. É a assinatura tipográfica do sistema — reutilize em vez de inventar variação.

A escala é curta de propósito. Hierarquia se faz com **peso e cor**, não com mais tamanhos.

## 5. Espaçamento e medidas

```
--space-1: 4px   --space-2: 8px   --space-3: 12px  --space-4: 16px
--space-5: 20px  --space-6: 24px  --space-8: 32px  --space-10: 40px  --space-12: 48px
```

| Medida | Token | Valor |
|---|---|---|
| Sidebar expandida | `--layout-sidebar-expanded` | 256px |
| Sidebar colapsada | `--layout-sidebar-collapsed` | 68px |
| Topbar | `--layout-topbar-height` | 58px |
| Page header | `--layout-page-header-height` | 88px |
| Linha de filtros | `--layout-filter-height` | 32px |
| Linha de tabela | `--layout-table-row-height` | 34px |
| Altura de controle | `--size-control-height` | 32px |
| Altura de input | `--size-input-height` | 36px |
| Ícone pequeno / médio | `--size-icon-sm` / `--size-icon-md` | 16px / 20px |
| Avatar | `--size-avatar` | 34px |

**Densidade é requisito, não preferência.** Linha de tabela de 34px e controle de 32px existem para caber muita informação sem rolagem. Não aumente "para respirar" — respiro aqui lê como produto de consumo, que é exatamente o que o sistema não pode parecer.

## 6. Shell da aplicação

```
┌──────────┬──────────────────────────────────────────┐
│ conta    │ topbar — busca global (58px)             │
│ (57px)   ├──────────────────────────────────────────┤
├──────────┤                                          │
│          │  main                                    │
│ nav      │  bg-app + dot-grid                       │
│ 256px    │                                          │
│          │  (páginas: flex-col gap-4)               │
├──────────┤                                          │
│ Sair     │                                          │
└──────────┴──────────────────────────────────────────┘
```

Implementado em `app/(dashboard)/layout.tsx`: `flex min-h-screen`, sidebar `sticky top-0 h-screen`, conteúdo `flex-1 min-w-0`.

**Sidebar** (`components/dashboard/sidebar.tsx`)
- 256px fixos, fundo `--bg-sidebar`, `print:hidden`.
- Bloco de conta: 57px, fundo `--bg-sidebar-top`, abre menu com troca de tema.
- Itens: 34px de altura, `px-4`, 14px medium, sem ícone.
- Ativo: fundo `--bg-sidebar-active` + texto `--text-sidebar-active`. Casa também as subrotas (`pathname.startsWith(href + "/")`).
- Item desabilitado: `--text-sidebar-muted`, `cursor-not-allowed`, sufixo "Em breve" em 10px uppercase.
- Rodapé: "Sair" acima de borda `--border-sidebar`.
- **Filtro por papel:** `navItemsForRole(role)` esconde itens marcados com `roles`. É conveniência de navegação — o guard da página e a RLS continuam sendo a barreira real de acesso.

**Topbar** (`components/dashboard/topbar.tsx`)
- 58px, fundo `--bg-surface`, borda inferior `--border`, `print:hidden`.
- Busca global de 42px, `max-w-[420px]`, fundo `--bg-control` (hoje desabilitada).

**Dot-grid**
```css
.bg-dot-grid {
  background-image: radial-gradient(circle, var(--dot-grid-color) 1px, transparent 1px);
  background-size: 24px 24px;
}
```
Aplicado **só no `<main>`**. Nunca sobre card, painel ou tabela. Opacidade deliberadamente no limite da percepção (8% no claro, 7% no escuro): dá textura de canvas sem virar padrão decorativo.

## 7. Componentes

Oito primitivos em `components/ui/`. **Antes de escrever um componente novo, verifique se um destes resolve** — a consistência do sistema vem de reusá-los, não de variá-los.

### `Panel`
Contêiner padrão de seção. Fundo `--bg-surface`, borda `--border`. Cabeçalho opcional de 48px (`h-12`) com título 16px semibold e slot `actions` à direita, separado por borda inferior. Corpo com `p-5`.

### `StatRow`
Faixa horizontal de números grandes divididos por linhas verticais (`divide-x`). Cada item: valor 24px bold (`--accent` quando `accent: true`, senão `--text`), label 14px semibold, sublabel opcional 12px uppercase. `min-w-[140px]` por item e scroll horizontal no contêiner.

É o componente de KPI do sistema — **não crie "cards de métrica"**; a linguagem é a faixa dividida.

### `DataTable<T>`
Tabela densa genérica. Cabeçalho 34px com fundo `--bg-app` e texto 12px semibold uppercase; linhas 34px com borda inferior `--border`; células 14px. Colunas declaram `align: "left" | "right"` (dinheiro e número sempre à direita) e um `render` opcional que devolve `ReactNode` — é assim que ações e chips entram na tabela.

**Já renderiza `EmptyState` sozinha** quando `rows` está vazio; passe `emptyMessage`. Não envolva a tabela num condicional de vazio.

### `Chip`
Único lugar onde badge colorido é permitido. Altura 22px, borda 1px, fundo transparente, texto 12px semibold uppercase com tracking. Tons: `neutral`, `accent`, `success`, `warning`, `danger` — todos só borda + texto, nunca preenchimento sólido.

### `SemaforoChip`
Aplica a semântica de negócio sobre o `Chip`: `green → "No ritmo"`, `yellow → "Atenção"`, `red → "Crítico"`. Use este, nunca um `Chip` cru, para semáforo — assim o rótulo não diverge entre telas.

### `Button`
Retangular, sem pill. `sm` = 28px (`h-7`, 12px) · `md` = 32px (`h-8`, 14px). Variantes: `primary` (fundo `--accent`), `secondary` (padrão — fundo `--bg-surface`, borda `--border-strong`), `ghost`, `danger` (texto e borda `--danger`, fundo transparente). Foco visível por `outline` de 2px em `--accent`.

### `Field` / `Input` / `Textarea`
`Field` provê o label uppercase e o hint. `Input` tem 36px (`h-9`), borda `--border-strong`, fundo `--bg-surface`. `Textarea` tem `min-h-[80px]` e a mesma linguagem.

### `EmptyState`
Título 14px medium em `--text-secondary` e descrição opcional 12px em `--text-muted`, centralizados com `py-10`. **É também o estado de erro do sistema** — leitura que falha renderiza `EmptyState`, nunca tela quebrada.

### Diálogos
Radix Dialog. Overlay `bg-black/50`; conteúdo centrado (`fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2`), fundo `--bg-surface`, borda `--border-strong`, `p-6`.

Largura acompanha o conteúdo, sempre com `max-w-[95vw]`: **420–480px** para confirmação e formulário curto, **560px** para formulário padrão, **720–760px** para formulário largo ou lote. Formulário longo acrescenta `max-h-[85vh] overflow-y-auto`.

Título 16px semibold; `Dialog.Description` obrigatório (`sr-only` quando não houver texto visível). Fecha no sucesso da action ajustando estado durante o render, sem `useEffect`.

### Select
Não há primitivo. Use `<select>` nativo com a classe compartilhada:
```
h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px]
focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)]
focus-visible:-outline-offset-1
```

### Links
Texto acentuado: `text-[var(--accent)] hover:underline`. **Nunca `<Button>` dentro de `<Link>`** — é HTML inválido (botão dentro de âncora).

## 8. Gráficos

Sem biblioteca de gráfico. `package.json` não tem nenhuma, e não deve ganhar.

Gráficos são **SVG inline** (referência: `app/(dashboard)/financial/aum-chart.tsx`):
- `viewBox` fixo + classe responsiva (`w-full h-[220px] min-w-[560px]`) dentro de contêiner com `overflow-x-auto`.
- Cor por `var(--...)` direto no atributo de apresentação (`fill="var(--accent)"`) — funciona porque o SVG é inline no HTML.
- Barras retas, linha de base em `--border-strong`, rótulos 11px em `--text-secondary`.
- `role="img"` + `aria-label` descrevendo a série **com o valor**, já que o desenho é inacessível a leitor de tela.
- Guardas obrigatórias para série vazia e para máximo zero (divisão por zero).

## 9. Idioma e formatação

Interface **inteiramente em pt-BR**; banco em inglês/snake_case.

```ts
new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
new Intl.NumberFormat("pt-BR", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 })
```

Valor ausente exibe `—` (travessão), nunca "N/A", "null" ou vazio.

Datas nunca passam por `new Date(stringDeData)` — o parse ISO assume UTC e desloca o dia. Use `formatDateBR` (`lib/format.ts`), que fatia a string, ou o constructor numérico.

Entrada numérica digitada passa por `parseNumberBR` (`lib/format-number.ts`), que aceita `1.234,56` e também `5000.50`.

## 10. Impressão

Views de impressão (`/reports/print`, `/governanca/print`) reusam as telas com o shell escondido: sidebar e topbar carregam `print:hidden`. Não existe folha de estilo de impressão separada.

## 11. Acessibilidade

- Foco sempre visível: `focus-visible:outline-2 outline-[var(--accent)] -outline-offset-1`. Não remova sem substituir.
- Contraste é o motivo de `--accent` clarear nos temas escuros.
- Tabela usa `<th scope="col">`.
- Gráfico SVG carrega `role="img"` + `aria-label`.
- Diálogo Radix exige `Dialog.Title` e `Dialog.Description`.

## 12. Faça / Não faça

**Faça**
- Consuma apenas variáveis semânticas.
- Reuse os oito primitivos antes de criar o nono.
- Mantenha a densidade: 34px de linha, 32px de controle.
- Deixe `DataTable` cuidar do estado vazio.
- Alinhe número e dinheiro à direita.
- Trate `.error` de leitura como `EmptyState`.

**Não faça**
- Hex literal em UI (exceção: HTML de e-mail).
- Radius, sombra, gradiente, glassmorphism, emoji.
- Badge colorido fora de `Chip` / `SemaforoChip`.
- Card de métrica — a linguagem é `StatRow`.
- Dependência nova de UI ou de gráfico.
- Aumentar espaçamento "para respirar".
- `<Button>` dentro de `<Link>`.

## 13. Processo

Antes de construir **qualquer layout ou tela nova**, pare e alinhe com o Kaio — ele fornece instruções e modelos de referência. É portão obrigatório, não etapa opcional. Lógica, dados e arquitetura seguem com autonomia; o visual é onde ele mantém controle e revisão.

Toda tela nova é comparada com `docs/design/referencias/` antes de ser dada como pronta.

## 14. Arquivos relacionados

```txt
src/styles/tokens.css              fonte técnica dos tokens
docs/design/ui-direcao-visual.md   registro do checkpoint de 03/07/2026
docs/design/referencias/           capturas de referência visual
docs/design/previews/              screenshots das telas entregues
docs/dashboard-spec.md             composição de telas (anterior ao checkpoint; onde conflitar, este documento vence)
_archive/design-system-close-crm.md  design system revogado
```
