# Direção Visual — RTX CRM Expansão (checkpoint aprovado em 2026-07-03)

Registro do checkpoint de UI com o Kaio. **Este documento sobrescreve, onde conflitar, o `docs/design-system.md` e o `src/styles/tokens.css` originais (Close CRM).** As referências visuais estão em `docs/design/referencias/`.

## Objetivo de percepção

Sistema corporativo **robusto**, estilo Salesforce / Oracle NetSuite. Explicitamente **NÃO** pode parecer "feito com IA": nada de gradientes, glassmorphism, sombras decorativas, cantos arredondados amigáveis, emojis ou badges coloridos.

## 1. Estrutura (referência: `referencias/layout-base-close/`)

- Sidebar escura estreita (256px expandida / 68px colapsada) com bloco de conta no topo.
- Topbar clara com busca global (~58px).
- Page header com título 24px bold + ações à direita; linha de filtros (~32px).
- Metric tiles em grade; tabelas densas (linhas ~34px); kanban no pipeline.
- Navegação (pt-BR, README §24): Visão Geral, Cidades, CRM*, Pipeline*, Leads*, Executivos, Assessores, Relatórios*, Configurações. (* = desabilitado "em breve" até seus marcos.)

## 2. Linguagem de cards/telas (referência: `referencias/telas-e-cards/`)

- **Cantos retos: `border-radius: 0` em cards, painéis, tabelas, dialogs.**
- **Zero `box-shadow`.** Separação apenas por borda hairline 1px e divisórias.
- Botões e inputs **retangulares** (radius 0; sem pill). Altura 32px (controles) / 36-40px (inputs de formulário).
- Stat-row: números grandes lado a lado separados por divisores verticais (ex.: "125 | 12 | 44").
- Listas como faixas full-width: ícone + título + descrição + chips de metadados + kebab à direita.
- Formulários: label pequeno acima, input de contorno fino, seções separadas por linha horizontal.

## 3. Efeito de fundo (referência: `referencias/efeitos-background/`)

Dot-grid sutil (bolinhas ~1px, espaçamento ~24px) no fundo da **área de conteúdo** — quase imperceptível, estilo canvas Attio. Nunca sobre cards/tabelas, apenas no fundo da página.

## 4. Temas (decisão do Kaio)

**Seletor com 3 temas** (acessível pelo dropdown do bloco de conta na sidebar — como a referência "Change Themes" — e depois em Configurações). Persistência via cookie (SSR sem flash).

| Tema | Conteúdo | Sidebar | Observação |
|---|---|---|---|
| `light` **(default)** | Branco/`#f9f9f9` | Eerie Black `#1b1b1b` | Padrão Close CRM/Salesforce |
| `inverted` | Eerie Black `#1b1b1b` | Branca | Invertido distintivo |
| `dark` | Eerie Black `#1b1b1b` | Eerie Black `#1b1b1b` | Dark total (referência telas-e-cards) |

- **Eerie Black `#1b1b1b`** substitui o `#191919` dos tokens originais.
- Superfícies elevadas no dark: `#212121`/`#242424` com borda `#333`.
- Acento único: azul `#3780B7` para valores de métrica, links e estados ativos — sobre base monocromática. Verde/vermelho apenas para semáforo/status funcional (M3).
- Componentes consomem SOMENTE variáveis semânticas (`--bg-app`, `--bg-surface`, `--bg-sidebar`, `--text-*`, `--border-*`, `--accent`); os 3 temas são definidos por `[data-theme]` no `<html>`.

## 5. Tipografia

Inter. Título de página 24px/700 · título de card 16-20px/600 · UI padrão 14px · labels/metadados 12px (uppercase com letter-spacing 0.24-0.48px quando label). Números de KPI 24-28px/700.

## 6. Regra de processo

Toda tela nova deve ser comparada com as referências antes de ser dada como pronta. Primeira entrega visual (login + shell + Visão Executiva nos 3 temas) passa por **aprovação do Kaio via screenshots** antes de construir as demais telas.
