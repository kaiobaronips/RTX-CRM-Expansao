# M10 — Redesign visual: adoção do design system Soren (IBM Carbon) (Design/Spec)

**Data:** 2026-08-06
**Projeto:** RTX CRM Expansão
**Marco:** M10 (redesign visual completo). Depende de M1–M9 + hardening, todos em produção.

## Objetivo

Substituir a linguagem visual atual (flat Salesforce/NetSuite, Inter, radius 0) pela do projeto
**Soren-Consorcio-dashboard** — camada `.enterprise-shell`, inspirada em **IBM Carbon**. Instrução do
Kaio: "copie 100% igual, cores, botões, sidebar".

**Nenhuma regra de negócio, consulta, RLS ou fórmula muda.** Este marco é exclusivamente de
apresentação. Os 340 testes existentes devem continuar passando sem alteração.

## Fonte da cópia

`/Users/kaiobp/Documents/Soren-Consorcio-dashboard/src/app/globals.css`, bloco `.enterprise-shell`
(linhas 239–468), mais `src/components/layout/operational-shell.tsx` e
`docs/DESIGN_SYSTEM.md`. Os valores abaixo são transcritos de lá, não interpretados.

## Decisões

| Questão | Decisão |
|---|---|
| Temas | **Mantidos os 3.** O tema `light` (padrão) recebe os valores Carbon exatos do Soren; `inverted` e `dark` são derivados da mesma paleta Carbon. O seletor, o cookie e os testes de tema permanecem. |
| Ícones | **`lucide-react` entra como dependência.** A sidebar do Soren é uma barra de ícones; sem biblioteca não há cópia fiel. Revoga, só para este marco, a regra "nenhuma dependência nova". |
| Fonte | **IBM Plex Sans** via `next/font/google` (sem dependência nova — `next/font` é nativo), exposta como `--font-ibm-plex-sans`. |
| Trava flat | **Removida.** `* { border-radius: 0 !important; box-shadow: none !important; }` sai do `tokens.css` — o Soren usa `radius: 2px` em botão, card e modal, e a trava anularia tudo silenciosamente. |
| Login | **Fora de escopo.** O Soren tem uma camada institucional separada (vidro, shimmer, orbs) que não faz parte do `.enterprise-shell`. O login do RTX é apenas realinhado à nova paleta. |

## Fora de escopo

- Animações do login institucional do Soren (`login-card-glow`, `soren-shimmer`, orbs).
- Componentes do Soren sem equivalente no RTX (`enterprise-simulation-*`, `enterprise-atendimento-*`, `enterprise-custom-credit-*`, side panel).
- Qualquer mudança de dado, rota, permissão ou cálculo.

## 1. Tokens

Substituem o conteúdo de cor/tipografia de `src/styles/tokens.css`, mantendo os nomes semânticos
já consumidos pelos componentes (`--bg-app`, `--text`, `--accent`, …) para que a troca não exija
reescrever cada `className`.

### Paleta Carbon (transcrita do Soren)

| Papel | Valor |
|---|---|
| Fundo da aplicação | `#f4f4f4` |
| Superfície | `#ffffff` |
| Superfície sutil (toolbar, footer, header de card) | `#f8f8f8` |
| Borda | `#e0e0e0` |
| Borda forte (inputs, controles) | `#c6c6c6` |
| Texto | `#161616` |
| Texto secundário | `#525252` |
| Texto suave | `#6f6f6f` |
| Azul de ação | `#0f62fe` |
| Azul hover | `#0353e9` |
| Azul texto sobre seleção | `#0043ce` |
| Seleção suave | `#edf5ff` |
| Header/sidebar | `#161616` |
| Header/sidebar hover | `#262626` |
| Borda do header/sidebar | `#393939` |
| Texto sobre escuro | `#f4f4f4` |
| Texto suave sobre escuro | `#c6c6c6` / `#a8a8a8` |
| Foco sobre escuro | `#78a9ff` |

### Status (transcritos)

| Estado | Fundo | Texto |
|---|---|---|
| Sucesso | `#defbe6` | `#198038` |
| Atenção | `#fff1c2` | `#8a5d00` |
| Perigo | `#fff1f1` | `#da1e28` |
| Neutro | `#e0e0e0` | `#525252` |

### Mapeamento para os 3 temas

`light` usa os valores acima **literalmente**. `inverted` e `dark` derivam: fundo `#161616`,
superfície `#262626`, superfície sutil `#333333`, borda `#393939`, borda forte `#525252`, texto
`#f4f4f4`, secundário `#c6c6c6`, suave `#a8a8a8`, acento `#78a9ff` (o `#0f62fe` não atinge
contraste sobre `#161616`), hover `#a6c8ff`. Em `inverted` a sidebar fica clara (`#ffffff`, texto
`#161616`); em `dark` a sidebar acompanha o fundo.

### Tipografia e medidas

- Fonte: `var(--font-ibm-plex-sans)`, fallback `Inter, Arial, sans-serif`.
- **`font-variant-numeric: tabular-nums` no shell inteiro** — números de tabela e métrica alinham
  por coluna. É uma marca do Carbon.
- Título de página **32px / peso 400 / line-height 40px**. (Hoje é 24px/700 — a mudança de peso é
  deliberada: Carbon usa títulos grandes e leves.)
- Título de card 16px/500/22px · modal 18px/400/24px · métrica 32px/400/38px.
- Corpo e tabela 13px · labels de formulário 12px/500 · route bar 12px/16px.
- Radius: **2px** (`--radius`). Zero sombra continua valendo (`box-shadow: none` no Soren também).

## 2. Shell

Estrutura nova, substituindo `sidebar` + `topbar` atuais:

```
┌────────────────────────────────────────────────────────┐
│ header 52px  #161616  logo · produto · busca · ações   │  fixed
├────┬───────────────────────────────────────────────────┤
│ s  │ route bar 28px  branco  "Seção | Página"          │
│ i  ├───────────────────────────────────────────────────┤
│ d  │                                                   │
│ e  │  conteúdo — padding 24px, scroll interno          │
│ 50 │  height: calc(100dvh - 80px)                      │
│ px │                                                   │
└────┴───────────────────────────────────────────────────┘
```

**Header** (`52px`): fixo, `#161616`, borda inferior `#393939`, texto `#f4f4f4`, padding `0 12px`.
Contém marca (36×36), rótulo do produto (13px/20px) e busca global de 32px com borda `#525252`
(foco: borda `#78a9ff` + outline 2px offset -1px).

**Sidebar**: fixa em `top: 52px`, largura **50px** (recolhida) / **240px** (expandida), `#161616`,
borda direita `#393939`, transição de largura 160ms. Item de navegação: **44px** de altura, gap
14px, padding `0 18px`, 14px, cor `#c6c6c6`; hover e ativo `#262626` + `#fff`; **ativo ganha barra
esquerda de 3px em `#0f62fe`** (`::before`). Recolhida: ícones centralizados, rótulo com
`display: none`. O estado (recolhida/expandida) é local do componente.

**Route bar** (`28px`): branca, borda inferior, 12px, `#525252`; segmentos separados por `|`
(`span + span::before`); o primeiro segmento é `#161616` peso 600. Derivada do `pathname` por um
mapa rota→{seção, página}.

**Main**: `padding: 52px 0 0 50px` (acompanha a largura da sidebar). Conteúdo com
`height: calc(100dvh - 80px)`, `overflow-y: auto`, `padding: 24px`.

**Ícones da navegação** (Lucide, 20px), mapeados por rota:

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

O filtro por papel (`navItemsForRole`) e o `print:hidden` são preservados.

## 3. Componentes

Os oito primitivos mantêm **nome e assinatura** — só a aparência muda. Isso é o que permite
reestilizar 14 telas sem reescrevê-las.

| Componente | Antes | Depois (Carbon) |
|---|---|---|
| `Button` | 32px, radius 0 | **40px**, radius **2px**, padding `0 16px`, 13px/400. `primary`: borda+fundo `#0f62fe`, hover `#0353e9`. `secondary`: borda `#c6c6c6`, fundo `#fff`, hover `#f4f4f4`. `danger` mantém semântica com `#da1e28`. Variante `sm` vira o "compact" (20px, 9px). |
| `Panel` | header 48px, corpo `p-5` | Card: borda `#e0e0e0`, radius 2px. Header **57px**, fundo **`#f8f8f8`**, borda inferior, padding `14px 16px`, título 16px/500. Corpo padding **16px**. |
| `StatRow` | faixa dividida, valor 24px/700 | Grade de métricas Carbon: borda superior+esquerda no contêiner, cada célula com borda direita+inferior, padding 12px, fundo `#fff`. Label 12px/16px secundário; valor **32px/400/38px** com `tabular-nums`. Célula com `accent` recebe **borda superior de 3px `#0f62fe`, fundo `#edf5ff`, valor `#0043ce`**. |
| `DataTable` | th 34px, td 34px | 13px. `th` **40px**, fundo `#f4f4f4`, texto `#525252` 12px/500. `td` **48px**. Borda **só horizontal** (`border-bottom`), padding `0 16px`, `white-space: nowrap`. Linha hover `#f8f8f8`. |
| `Chip` | borda + texto, 22px uppercase | `StatusBadge` Carbon: radius **12px**, padding `3px 8px`, 12px/16px, **fundo sólido suave** + ponto de 6px (`::before`) na cor do texto. Tons conforme a tabela de status. |
| `SemaforoChip` | usa `Chip` | Inalterado — herda o novo `Chip`. Rótulos "No ritmo/Atenção/Crítico" preservados. |
| `Input` / `Field` / `Textarea` | input 36px, label 12px uppercase | Input **40px**, radius 0, borda `#c6c6c6`, 13px; foco: borda `#0f62fe` + `outline: 2px` offset `-1px`. Label 12px/500 **sem uppercase e sem tracking** (Carbon não usa label caixa-alta). |
| `EmptyState` | py-10 centralizado | Mantido, tipografia ajustada (13px secundário / 12px suave). |

**Novo componente `PageHeader`**: `min-height 84px`, borda inferior, `padding-bottom 20px`;
eyebrow 12px/16px suave (opcional), título **32px/400/40px**, descrição 14px/20px secundária
(`max-width: 680px`), slot de ações à direita. Hoje as páginas não têm cabeçalho padronizado — este
componente passa a ser obrigatório em todas.

**Diálogos**: header padding `16px 20px` com borda inferior; título 18px/400/24px; corpo padding
20px com scroll interno; **footer `#f8f8f8`, padding `12px 20px`, ações à direita**. Radius 2px,
borda `#c6c6c6`.

**Select**: trigger 40px, borda `#c6c6c6`, radius 0; opção selecionada com borda esquerda de 3px
`#0f62fe`, fundo `#edf5ff`, texto `#0043ce`.

## 4. Estratégia de propagação

A troca funciona em duas camadas, e a ordem importa:

1. **Tokens + primitivos** cobrem a maior parte automaticamente, porque as 14 telas consomem
   `var(--...)` e os oito componentes.
2. **Varredura das páginas** para o resto. As telas têm classes utilitárias inline (`text-[14px]`,
   `h-8`, `text-[24px] font-bold`) que não passam por token e ficariam fora do padrão. Cada página
   ganha `PageHeader` e tem seus tamanhos alinhados à escala Carbon.

O `SELECT_CLASS` hoje está duplicado em várias páginas — vira um componente ou constante única.

## 5. Riscos

1. **Remover a trava `!important` é irreversível na prática**: componentes que dependiam dela para
   parecer retos podem passar a mostrar radius herdado do Radix ou do navegador. Mitigação: o novo
   `--radius: 2px` é aplicado explicitamente nos primitivos, e a varredura confere tela a tela.
2. **Densidade cresce**: linha de tabela vai de 34px para 48px (+41%) e botão de 32px para 40px.
   Telas com muitas linhas passam a exigir mais rolagem. É o padrão Carbon e foi pedido — mas é a
   mudança mais perceptível no dia a dia.
3. **`tabular-nums` global** altera a largura dos números em toda a interface.
4. Os 340 testes não cobrem aparência; a validação é E2E visual nas 14 telas e nos 3 temas.

## Critérios de aceitação

1. `lucide-react` e IBM Plex Sans instalados e em uso; `pnpm build` limpo.
2. `tokens.css` sem a trava `!important`; `--radius: 2px`.
3. Shell com header 52px `#161616`, sidebar de ícones 50px↔240px com barra ativa azul, route bar
   28px.
4. Botão 40px/radius 2px; tabela th 40px / td 48px; card com header `#f8f8f8`; badge com ponto;
   input 40px; título de página 32px/400.
5. As 14 telas renderizam sem sobra do visual antigo, nos 3 temas.
6. 340 testes verdes, typecheck e build limpos.
7. E2E visual: navegação, sidebar recolhida/expandida, tabela, diálogo, badge e métrica conferidos
   no browser.
