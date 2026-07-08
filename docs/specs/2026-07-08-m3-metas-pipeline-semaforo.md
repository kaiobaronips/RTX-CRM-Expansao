# M3 — Metas, Pipeline & Semáforo · Design (Spec)

> Marco 3 do RTX CRM Expansão. Fonte de verdade do produto: `README.md` (§9 Pipeline & Forecast, §11 Metas & Ritmo Comercial, §21 Regras de Semáforo). Fonte de verdade visual: `docs/design/ui-direcao-visual.md` (LEI VISUAL — flat, radius 0, sem sombra, Eerie Black `#1b1b1b`, accent único `#3780B7`, sem emoji/gradiente, pt-BR). Aprovado por Kaio em 2026-07-08 (checkpoint de UI incluído).

## Objetivo

Entregar os três módulos comerciais que fecham o ciclo de acompanhamento: **Metas & Ritmo** (metas por dimensão + pacing), **Pipeline & Forecast** (funil ponderado, cobertura, forecast) e **Semáforo** (status verde/amarelo/vermelho automático), reaproveitando o funil e os aportes já construídos no M2.

## Decisões de produto (Kaio, 2026-07-08)

1. **Dimensões:** Praça + Executivo + **Assessor** + Consolidado. Assessor entra no M3 — exige atribuição de aporte a executivo/assessor (mudança de base, item 1 abaixo).
2. **Semáforo:** apenas os dois critérios computáveis hoje — **% de atingimento da meta acumulada esperada** e **cobertura de pipeline**. Diferem-se (não-M3) os critérios de "ciclos semanais abaixo da meta" e "conversão crítica" (dependem de `weekly_reports`/métricas de conversão ainda não modelados).
3. **Probabilidades por etapa:** **editáveis e persistidas** (Admin/Diretoria), como o README §9 pede. As fórmulas passam a ler do banco, com fallback aos defaults.
4. **Regra do semáforo:** **pior-dos-dois** — o status final é o mais severo entre o sub-status de atingimento e o de cobertura.
5. **Ritmo (meta acumulada esperada):** **pró-rata linear** — meses cheios já passados + mês corrente proporcional aos dias decorridos.

## Arquitetura

Mesmo padrão do M1/M2: Server Components + Server Actions; leitura/escrita comum via `createServerSupabase()` (RLS decide); fórmulas puras testadas (TDD) como fonte de verdade; primitivos flat existentes (`DataTable`, `Panel`, `StatRow`, `Chip`, dialogs Radix com `useActionState` + fecha por state-diff). Migration aditiva **0008**. Duas telas novas (`/metas`, `/pipeline`) + Semáforo transversal nas telas existentes. UI pt-BR, banco inglês/snake_case.

Padrões de segurança inegociáveis (do M1/M2): caminho privilegiado só com `requireRole(["admin"])` antes de qualquer `getDb()` + `actorId` na auditoria; escrita RLS-delegada com `.select("id")` + checagem de zero-linhas; `logAudit` em toda mutação; migration nova com `grant ... to authenticated` explícito por tabela + RLS habilitada + policies por papel; funções novas `security definer set search_path = public`.

## 1. Base: atribuição de aporte a executivo/assessor (migration 0008)

- `alter table capital_contributions add column executive_id uuid references executives(id) on delete set null`, idem `advisor_id uuid references advisors(id) on delete set null`. Nullable. Índices por `executive_id` e `advisor_id`.
- `registerContribution` (path transacional admin-gated existente) passa a aceitar `executiveId?`/`advisorId?` e gravá-los na contribution. Continua auditado com `actorId`.
- No "Ganhou → Integralizar" (`winOpportunity`), a atribuição é **propagada da oportunidade** (`opportunity.executive_id`/`advisor_id`; fallback ao lead). O dialog de Integralização ganha um select **Assessor** (opcional) da praça, para o Admin ajustar/definir.
- Isso destrava `realizedBy(executivo)` e `realizedBy(assessor)` computados dos aportes atribuídos. Só `capital_contributions` muda; `investors` não precisa de atribuição (Metas/Semáforo usam captação, não AUM por assessor).

## 2. Módulo Metas & Ritmo (`/metas`)

**Fórmulas** — `lib/formulas/metas.ts` (TDD puro):
- `realizedAccumulated(contribs, ref, periodStart)` — soma dos aportes do período (filtra por dimensão via os campos atribuídos; mês derivado da string `YYYY-MM-DD`, nunca `new Date(string)`).
- `expectedAccumulated(monthlyTargets, ref)` — **pró-rata linear**: Σ metas dos meses inteiros já encerrados + `metaMesCorrente × (diasDecorridos / diasNoMês)`.
- `attainmentPct(realized, expected)` — `realized / expected` (null se `expected == 0`).
- `gap(target, realized)` e `metaRestante(target, realized)` — diferença meta×realizado do período (piso 0 para meta restante).
- Acumulados trimestre/semestre/ano **derivados por soma dos meses** (fonte única; sem linha extra em `goals`), reusando o padrão de acumulação do M2.

**UI `/metas`** (nav habilitada):
- Gestão de metas por **praça / executivo / assessor**: preenchimento em lote (mesmo padrão do "Nova Praça — 24 metas" do M2), gravando linhas em `goals` com `executive_id`/`advisor_id` conforme a dimensão. Actions RLS-delegadas + auditoria + revalidate.
- Visão de **ritmo**: `DataTable` com meta mensal · meta acumulada esperada · realizado acumulado · gap · % atingimento · meta restante, por dimensão e período selecionável (mês/tri/sem/ano). Semáforo (item 4) por linha.

## 3. Módulo Pipeline & Forecast (`/pipeline`)

**Config editável** — tabela `stage_probabilities` (`stage text primary key`, `probability numeric(5,4)`, timestamps), seed com os defaults (`lead_generated` 0.05 · `qualified` 0.15 · `meeting_done` 0.30 · `proposal_sent` 0.60 · `closed_won` 1.0). RLS: leitura para `authenticated`; escrita só Admin/Diretoria. Seção em **Configurações** para editar (Admin/Diretoria). As fórmulas de forecast leem do banco com **fallback aos defaults** de `lib/formulas/pipeline.ts` se a linha faltar.

**Fórmulas** — `lib/formulas/forecast.ts` (TDD puro):
- `pipelineAberto(opps)` — Σ `potential_value` das oportunidades abertas (não `closed_*`).
- `pipelinePonderado(opps, probByStage)` — Σ `potential_value × probabilidade_da_etapa`.
- `cobertura(pipelineAberto, metaRestante)` — razão (null/∞ tratado se meta restante 0).
- `forecast(opps, probByStage)` — Σ ponderado (= forecast de fechamento).
- Breakdowns por **praça / executivo / etapa** via `rankBy`/agrupamento existente. Valor provável por oportunidade = `potential × prob`; data provável = `expected_close_date`.

**UI `/pipeline`** (nav habilitada): KPIs de forecast (pipeline aberto, ponderado, cobertura, forecast, meta restante) em `StatRow`; `DataTable` de breakdown por praça/executivo/etapa; semáforo de pipeline por praça.

## 4. Módulo Semáforo (transversal)

**Fórmula** — `lib/formulas/semaforo.ts` (TDD puro):
- `attainmentStatus(pct)` — `>= 0.95` verde · `>= 0.80` amarelo · `< 0.80` vermelho. **Borda:** `pct === null` (nada esperado ainda, `expected == 0` no início do período) → verde (não penaliza).
- `coverageStatus(cobertura)` — `>= 3` verde · `>= 2` amarelo · `< 2` vermelho. **Borda:** `metaRestante <= 0` (meta já batida) → verde (cobertura irrelevante); `cobertura === null` (sem pipeline e meta ainda em aberto) → vermelho.
- `semaforo(attainmentPct, cobertura, metaRestante)` — **pior-dos-dois** (mais severo entre `attainmentStatus` e `coverageStatus`). Retorna `"green" | "yellow" | "red"`.

**Onde aparece:**
- Painel "Alertas Críticos" do dashboard vira **real**: lista praças/executivos/assessores fora do verde (com o status e o gap).
- `Chip` de status na página da praça, na lista de Executivos/Assessores e no `/pipeline`.
- **Visual:** reutiliza o `Chip` com as tones que já existem (`success`=verde, `warning`=amarelo, `danger`=vermelho). Rótulos: **"No ritmo" / "Atenção" / "Crítico"**. Sem badge novo/colorido fora do padrão — respeita a LEI VISUAL.

## Fora de escopo (não-M3)

Critérios de ciclo semanal e conversão crítica do semáforo (dependem de `weekly_reports`); integração com CRM externo (M6); comissões e gestão aprofundada de assessores (M4); edição de probabilidades por praça/executivo (só global por etapa no M3).

## Testes & Gate

- Fórmulas (metas/forecast/semaforo) em TDD puro com casos de borda (período vazio, mês virando, `expected == 0`, empates, meta restante 0/negativa).
- Testes de integração da 0008: coluna existe; `registerContribution` grava atribuição; RLS de `stage_probabilities` (leitura authenticated, escrita só Admin/Diretoria); executivo não escreve probabilidade.
- Gate por task: `pnpm test && pnpm typecheck && pnpm build`. Gate final do marco: `db reset` + suíte + E2E browser (metas em lote → aporte atribuído a executivo/assessor → ritmo/atingimento → pipeline ponderado/cobertura/forecast → semáforo mudando de cor → auditoria) + screenshots + review final opus + merge + aplicar 0008 no remoto + smoke de produção.

## Critérios de aceite (M3)

- [ ] Aporte atribui executivo e assessor; `realizedBy(executivo/assessor)` reflete os aportes.
- [ ] `/metas`: metas por praça/executivo/assessor em lote; ritmo (esperado/realizado/gap/%/restante) por período.
- [ ] `/pipeline`: pipeline aberto/ponderado, cobertura, forecast, breakdowns; probabilidades lidas do banco.
- [ ] Probabilidades por etapa editáveis por Admin/Diretoria e persistidas.
- [ ] Semáforo (pior-dos-dois) em praças/executivos/assessores/consolidado; "Alertas Críticos" real.
- [ ] RLS provada por teste; suíte/typecheck/build verdes; produção atualizada com 0008.
