# M3 — Metas, Pipeline & Semáforo · Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Implementers: sonnet; reviewers: opus. Steps use `- [ ]`. Spec: `docs/specs/2026-07-08-m3-metas-pipeline-semaforo.md`.

**Goal:** Entregar Metas & Ritmo (metas por praça/executivo/assessor + pacing), Pipeline & Forecast (funil ponderado, cobertura, forecast, probabilidades editáveis) e Semáforo (verde/amarelo/vermelho automático) — reaproveitando funil e aportes do M2.

**Architecture:** Server Components + Server Actions; leitura/escrita comum via `createServerSupabase()` (RLS decide); a única mudança no path privilegiado é a atribuição executivo/assessor no `registerContribution` já existente. Migration aditiva 0008 (colunas de atribuição em `capital_contributions` + tabela `stage_probabilities`). Fórmulas puras testadas como fonte de verdade. Branch `feat/m3-metas`.

**Tech Stack:** Next.js 16 App Router, React 19, TS 5, Tailwind 4, Radix Dialog, Supabase (Postgres + RLS), `postgres` client para tx.

## Global Constraints

- LEI VISUAL `docs/design/ui-direcao-visual.md`: radius 0, sem sombra (focus via `outline`), Eerie Black `#1b1b1b`, accent único `#3780B7`, sem hex literal em JSX (só CSS vars), sem emoji/gradiente, pt-BR. Reusar primitivos: `DataTable`/`DataTableColumn`, `Panel`, `StatRow`, `Chip` (tones neutral/success/warning/danger), `Field`/`Input`, dialogs Radix flat com `useActionState` + fecha por state-diff. Moeda: `Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})`.
- Segurança (inegociável, do M1/M2): caminho privilegiado só com `requireRole(["admin"])` antes de qualquer `getDb()` + `actorId` na auditoria; escrita RLS-delegada com `.select("id")` + checagem de zero-linhas (`(updated ?? []).length === 0 → "Sem permissão."`); INSERT confia no `WITH CHECK` + `isPermissionError` (código `42501`); `logAudit`/`audit_logs` em toda mutação; migration nova com `grant select,insert,update,delete ... to authenticated` explícito por tabela + `enable row level security` + policies por papel; funções novas `security definer set search_path = public` + `revoke ... from public, anon`.
- Datas: mês derivado da string `YYYY-MM-DD` via `.slice(0,7)`/`.split("-")`, **nunca** `new Date(string)` (shift de timezone). Números do Supabase: `Number(...)` antes de somar (numeric pode vir string).
- Regras de negócio (spec, verbatim): semáforo **pior-dos-dois**; ritmo **pró-rata linear**; `attainmentStatus`: `>=0.95` verde · `>=0.80` amarelo · `<0.80` vermelho; `coverageStatus`: `>=3` verde · `>=2` amarelo · `<2` vermelho; borda atingimento `null`→verde, borda `metaRestante<=0`→verde, cobertura `null` com meta em aberto→vermelho.
- KPI de ativos (regra decidida, NÃO mudar): executivo ativo = só `active`; assessor ativo = tudo menos `dismissed`.
- Gate por task: `pnpm test && pnpm typecheck && pnpm build`. Commits pt-BR terminando em `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`.

---

## Tasks (resumo executável — detalhes nos briefs/dispatch)

### Task 1 — Migration 0008: atribuição + probabilidades (+ testes)
`supabase/migrations/0008_metas_pipeline.sql`:
- `alter table public.capital_contributions add column executive_id uuid references public.executives(id) on delete set null`; idem `advisor_id uuid references public.advisors(id) on delete set null`. `create index on public.capital_contributions (executive_id)` e `(advisor_id)`.
- `create table public.stage_probabilities (stage text primary key, probability numeric(5,4) not null check (probability >= 0 and probability <= 1), updated_at timestamptz not null default now())`.
- Seed dos defaults: `lead_generated` 0.05, `qualified` 0.15, `meeting_done` 0.30, `proposal_sent` 0.60, `closed_won` 1.0 (via `insert ... on conflict (stage) do nothing`, no próprio 0008 — não no `seed.sql`, para valer no remoto sem reseed).
- `grant select, insert, update, delete on public.stage_probabilities to authenticated;` + `enable row level security`.
- RLS `stage_probabilities`: policy `stage_prob_read` (`for select using (true)` — qualquer autenticado lê) + `stage_prob_write` (`for all using (public.is_direction_or_admin()) with check (public.is_direction_or_admin())` — só Admin/Diretoria escrevem; reusa o helper existente `is_direction_or_admin()`).
- `capital_contributions` já tem RLS (0007) — as colunas novas herdam as policies; não recriar.
- Regenerar `lib/supabase/types.ts` (`supabase gen types typescript --local`).
- **Testes** `tests/db/schema-metas.test.ts` (integração, padrão `tests/db/schema-crm.test.ts`): colunas `executive_id`/`advisor_id` existem em `capital_contributions`; `stage_probabilities` existe com os 5 seeds; RLS: `authenticated` lê probabilidades; executivo (não-admin/diretoria) NÃO faz update em `stage_probabilities` (zero linhas / 42501); admin faz.

### Task 2 — Fórmulas M3: metas, forecast, semáforo (TDD puro)
Três módulos puros (sem I/O), testados em `tests/formulas/`:
- `lib/formulas/metas.ts`:
  - `type ContribAttr = { amount: number; contributionDate: string; branchId: string; executiveId: string | null; advisorId: string | null }`.
  - `realizedAccumulated(contribs: ContribAttr[], periodStartKey: string, periodEndKey: string): number` — soma `amount` cujo `contributionDate.slice(0,7)` ∈ [periodStartKey, periodEndKey] (keys `YYYY-MM`).
  - `expectedAccumulated(monthlyTargets: { periodStart: string; targetAmount: number }[], ref: Date): number` — pró-rata linear: Σ metas de meses com `periodStart` < mês(ref) + (meta do mês corrente × `ref.getDate() / diasNoMês(ref)`); ignora meses futuros.
  - `attainmentPct(realized: number, expected: number): number | null` — `expected === 0 ? null : realized / expected`.
  - `gap(target: number, realized: number): number` e `metaRestante(target: number, realized: number): number` (piso 0 em metaRestante; gap pode ser negativo).
  - Testes: período vazio; mês virando (aporte 31/07 conta em jul, não ago); pró-rata no meio do mês; `expected===0`→null; metaRestante nunca < 0.
- `lib/formulas/forecast.ts` (puro — recebe `probByStage` como parâmetro, NÃO lê DB):
  - `type OppLike = { potentialValue: number; stage: string; status: string; branchId: string; executiveId: string | null; advisorId: string | null }`.
  - `isOpen(opp): boolean` — `status === "open"` (fora `won`/`lost`).
  - `pipelineAberto(opps): number` — Σ potentialValue dos abertos.
  - `weightedPipeline(opps, probByStage: Record<string, number>): number` — Σ `potentialValue × (probByStage[stage] ?? 0)` dos abertos.
  - `coverage(pipelineAberto: number, metaRestante: number): number | null` — `metaRestante <= 0 ? null : pipelineAberto / metaRestante` (null = meta já batida / sem meta restante).
  - `forecast(opps, probByStage): number` — alias de weightedPipeline dos abertos (Σ ponderado).
  - Testes: só abertos contam; probabilidade ausente→0; coverage com metaRestante 0/negativa→null; vazio→0.
- `lib/formulas/semaforo.ts` (puro):
  - `type Semaforo = "green" | "yellow" | "red"`.
  - `attainmentStatus(pct: number | null): Semaforo` — `pct === null` → green; `>= 0.95` green; `>= 0.80` yellow; senão red.
  - `coverageStatus(coverage: number | null, metaRestante: number): Semaforo` — `metaRestante <= 0` → green; `coverage === null` → red; `>= 3` green; `>= 2` yellow; senão red.
  - `worstOf(a: Semaforo, b: Semaforo): Semaforo` — ordem red > yellow > green.
  - `semaforo(pct: number | null, coverage: number | null, metaRestante: number): Semaforo` — `worstOf(attainmentStatus(pct), coverageStatus(coverage, metaRestante))`.
  - Testes: pior-dos-dois (verde+vermelho→vermelho); todas as bordas do parágrafo de Global Constraints; meta batida→verde independente de cobertura.

### Task 3 — Atribuição de aporte a executivo/assessor (data + win flow + dialog)
- `lib/data/contributions.ts`: adicionar `executiveId?: string | null` e `advisorId?: string | null` ao `RegisterContributionInput`; no INSERT de `capital_contributions` gravar as duas colunas (default null). Auditoria `new_value` inclui `executive_id`/`advisor_id`. Não mudar a lógica de goal/opportunity/lead.
- `app/(dashboard)/crm/actions.ts` `winOpportunity`: no fetch da oportunidade, também selecionar `executive_id, advisor_id`; aceitar `advisorId` do form (opcional, UUID validado; fallback a `opportunity.advisor_id`); passar `executiveId: opportunity.executive_id` e `advisorId: advisorIdDoForm ?? opportunity.advisor_id` ao `registerContribution`. Manter o guard de idempotência (`status === 'open'`) e `requireRole(["admin"])`.
- `app/(dashboard)/crm/win-dialog.tsx`: adicionar select **Assessor** (opcional) — carregar assessores da praça (passar `advisors: {id,name}[]` como prop a partir do server component do card, filtrando por `branch_id`). Default para o assessor já vinculado à oportunidade quando houver. Sem hex/emoji; usa `SELECT_CLASS` existente.
- **Testes** `tests/data/contributions.test.ts` (adições): aporte grava `executive_id`/`advisor_id` quando informados; grava null quando ausentes; auditoria reflete os campos. (Reusar o harness de tx do arquivo.)

### Task 4 — Config de probabilidades: data layer + seção em Configurações
- `lib/data/stage-probabilities.ts`:
  - `getStageProbabilities(supabase): Promise<Record<string, number>>` — lê `stage_probabilities`, faz merge sobre os defaults de `lib/formulas/pipeline.ts` (`STAGE_PROBABILITY`) para qualquer etapa faltante; coage `Number(probability)`; checa `.error` (log + fallback aos defaults).
  - `updateStageProbabilities(supabase, rows: { stage: string; probability: number }[])`: escrita RLS-delegada (recebe o cliente `createServerSupabase()`, NÃO `getDb()` — a policy `stage_prob_write`/`is_direction_or_admin()` decide). Valida `0 <= p <= 1` e `stage ∈ STAGE_ORDER`; `upsert(rows, { onConflict: "stage" }).select("stage")` e checa zero-linhas → "Sem permissão."; auditoria via `logAudit(supabase, { resource: "stage_probabilities", resourceId: null, action: "update", newValue: <mapa stage→prob> })` (`resource_id` é nullable; update é global, não por linha). Server action `updateProbabilitiesAction` em `app/(dashboard)/settings/actions.ts`: `getCurrentProfile()` + early return se papel não for `admin`/`direction`, depois chama `updateStageProbabilities`.
- `app/(dashboard)/settings/probabilities-section.tsx` (client, padrão `theme-section.tsx`): form com um `Input` numérico (step 0.01, min 0, max 1) por etapa (labels pt-BR: Lead gerado, Lead qualificado, Reunião realizada, Proposta apresentada, Cotista integralizado) + botão Salvar; `useActionState`; mensagem de erro/sucesso via state. Renderizar a seção no `app/(dashboard)/settings/page.tsx` **apenas** para `admin`/`direction` (o page já tem o profile). `closed_lost` não é editável (probabilidade 0 fixa).
- **Testes** `tests/data/stage-probabilities.test.ts` (integração): `getStageProbabilities` retorna defaults quando tabela só tem parte; merge correto; `updateStageProbabilities` como executivo → zero linhas/permissão negada; como admin → persiste.

### Task 5 — UI /metas (gestão de metas por dimensão + ritmo) — habilitar nav
- Nav: em `components/dashboard/nav-items.ts` inserir `{ label: "Metas", href: "/metas", enabled: true }` (posição após "Pipeline"; manter Pipeline `false` até Task 6).
- `lib/data/goals.ts` (novo helper de escrita em lote reusando o padrão de `createBranchWithGoals`): `upsertDimensionGoals(db, { branchId, executiveId?|null, advisorId?|null, startDate, monthlyTargets: number[] (24), actorId })` — insere/atualiza 24 linhas mensais em `goals` com a dimensão setada (delete+insert do intervalo, ou `on conflict` se houver unique; caso não haja unique, apagar as linhas `month` daquela dimensão no intervalo e reinserir), auditado. **Escopo:** dimensão = praça (exec/adv null), executivo (executive_id set), ou assessor (advisor_id set).
- `app/(dashboard)/metas/page.tsx` (server): seletor de dimensão (praça/executivo/assessor) + entidade + período (mês/tri/sem/ano); `DataTable` de ritmo com colunas **Período · Meta · Meta esperada · Realizado · Gap · % Atingimento · Meta restante · Semáforo (Chip)**, calculadas via `lib/formulas/metas.ts` (realizado filtrando `capital_contributions` por dimensão via `executive_id`/`advisor_id`/`branch_id`) + `lib/formulas/semaforo.ts`. Checar `.error` de todos os fetches.
- `app/(dashboard)/metas/goals-dialog.tsx` + `actions.ts`: dialog "Definir metas" (24 meses em lote, mesmo UX do "Nova Praça") por dimensão; action admin/direction-gated (metas são governança) com `requireRole`/checagem + `getDb()` + `upsertDimensionGoals` + revalidate `/metas`,`/dashboard`,`/branches`.
- **Sem** teste E2E aqui (fica no gate). Testes de unidade das fórmulas já em Task 2; se `upsertDimensionGoals` tiver lógica de intervalo, um teste de integração em `tests/data/goals.test.ts` (happy path + reescrita idempotente).

### Task 6 — UI /pipeline (forecast + breakdowns + semáforo) — habilitar nav
- Nav: `Pipeline` → `enabled: true`.
- `app/(dashboard)/pipeline/page.tsx` (server): fetch de `opportunities` (select `potential_value,stage,status,branch_id,executive_id,expected_close_date,probability`), `branches` (id,name,executive_id), `executives` (id,name), `goals` do mês corrente (branch-level) e `capital_contributions` do mês; ler probabilidades via `getStageProbabilities` (Task 4). Mapear para `OppLike` (com `Number()`), calcular via `lib/formulas/forecast.ts`:
  - `StatRow`: Pipeline aberto · Pipeline ponderado · Forecast · Meta restante (consolidada) · Cobertura (`coverage`, exibir "—" se null).
  - `DataTable` **por praça**: Praça · Pipeline aberto · Ponderado · Meta restante · Cobertura · Semáforo (Chip via `coverageStatus`).
  - `DataTable` **por etapa**: Etapa (label pt-BR) · Qtd · Σ potencial · Probabilidade (%) · Σ ponderado.
  - `DataTable` **por executivo**: Executivo · Pipeline aberto · Ponderado.
  - `DataTable` **por assessor**: Assessor · Pipeline aberto · Ponderado (via `opportunities.advisor_id`; oportunidades sem assessor agrupam como "— sem assessor —").
  - Fetch de `advisors` (id,name) para resolver nomes. Checar `.error`; EmptyState quando vazio.
- Sem novos testes de unidade (fórmulas já cobertas em Task 2).

### Task 7 — Semáforo transversal (dashboard + praça + executivos + assessores)
- `app/(dashboard)/dashboard/page.tsx`: painel "Alertas Críticos" vira **real** — para cada praça computar atingimento (metas × realizado do mês/acumulado) + cobertura (pipeline aberto da praça / meta restante) e listar as praças fora do verde (`DataTable`: Praça · Atingimento % · Cobertura · Semáforo Chip). Reusar `getStageProbabilities`, fórmulas de metas/forecast/semaforo. Fetches com `.error`.
- `app/(dashboard)/branches/[id]/page.tsx`: `Chip` de semáforo no header (ao lado do status), computado da praça.
- `app/(dashboard)/executives/page.tsx` e `advisors/page.tsx`: coluna **Semáforo** (`Chip`) na `DataTable`, computada por executivo/assessor: realizado dos `capital_contributions` filtrados por `executive_id`/`advisor_id` vs meta da dimensão (metas com `executive_id`/`advisor_id` set); cobertura via `opportunities` filtradas por `executive_id`/`advisor_id` (a tabela tem AMBAS as colunas) → `coverage` real (0 quando não há pipeline, não null). Label pt-BR: "No ritmo"/"Atenção"/"Crítico".
- Componente compartilhado `components/ui/semaforo-chip.tsx`: `SemaforoChip({ status }: { status: "green"|"yellow"|"red" })` → `Chip` tone success/warning/danger + label. Reusar em todas as telas.
- Sem novos testes de unidade.

### Task 8 — Gate final M3
`supabase db reset` + suíte + typecheck + build; E2E browser (definir metas de praça+executivo+assessor em lote → registrar aporte atribuído a executivo/assessor no /crm → conferir ritmo/atingimento em /metas por dimensão → /pipeline pipeline ponderado/cobertura/forecast + breakdowns → editar uma probabilidade em Configurações e ver o ponderado mudar → semáforo mudando de cor no dashboard/praça/executivos/assessores → auditoria); screenshots (metas.png, pipeline.png, dashboard-semaforo.png, settings-probabilities.png); review final de branch (opus) + fix wave; merge ff na main + push (auto-deploy Vercel); aplicar 0008 no REMOTO via psql (pooler); smoke test produção (`/metas`,`/pipeline` → 307).

## Critérios de aceite (M3)

- [ ] Aporte atribui executivo e assessor; realizado por executivo/assessor reflete os aportes.
- [ ] `/metas`: metas por praça/executivo/assessor em lote; ritmo (esperado/realizado/gap/%/restante) por período com semáforo.
- [ ] `/pipeline`: pipeline aberto/ponderado, cobertura, forecast, breakdowns por praça/executivo/etapa.
- [ ] Probabilidades por etapa editáveis por Admin/Diretoria e persistidas; forecast usa os valores do banco.
- [ ] Semáforo (pior-dos-dois) em praças/executivos/assessores/consolidado; "Alertas Críticos" real.
- [ ] RLS provada por teste (executivo não edita probabilidade; leitura liberada); suíte/typecheck/build verdes; produção com 0008.
