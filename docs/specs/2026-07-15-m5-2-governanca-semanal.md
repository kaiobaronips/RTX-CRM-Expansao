# M5.2 — Governança Semanal (Design/Spec)

**Data:** 2026-07-15
**Projeto:** RTX CRM Expansão
**Marco:** M5.2 (fatiado do M5). Depende de M1–M5 (em produção). Habilita o critério de semáforo diferido no M3.

## Objetivo

Entregar a **Governança Semanal** diferida no M5: o **one-pager semanal** por praça
(`weekly_reports`), o critério de semáforo **"2 ciclos consecutivos abaixo da meta
semanal"** (diferido no M3) e o **digest semanal para a diretoria**. Cada semana gera
um snapshot auditável reusando as fórmulas já existentes (M2–M4); a tela `/governanca`
lista as semanas, gera o one-pager e imprime o digest.

## Escopo (decisão, 2026-07-15 — Kaio ausente na pergunta; defaults recomendados)

**M5.2 = exatamente os três itens diferidos no M5:** (1) one-pager semanal
(`weekly_reports`), (2) critério de 2 ciclos consecutivos, (3) digest para a diretoria.

- **Digest por email:** o projeto **não tem infra de email**. M5.2 entrega o digest como
  **view print-friendly (PDF via `window.print`)**, reusando a infra de impressão do M5.
  O **envio real por email fica para o M5.3** (quando houver provedor/domínio: Resend com
  `RESEND_API_KEY` + domínio verificado). A fonte de dados do digest não muda quando o
  envio for plugado.
- **Gatilho de geração:** **botão manual** "Gerar one-pager da semana" (Admin/Diretoria),
  mesmo padrão do fechamento de comissões do M4. Sem cron/agendamento neste marco (o
  `vercel.json` cron fica como troca futura — a geração já é idempotente e reaproveitável).
- **Registro de decisões/responsáveis/próximos passos** (README §5/§75): **fora de escopo**
  do M5.2 — não estava na lista de diferimento do M5. O campo livre `notes` do
  `weekly_reports` cobre anotações da reunião. Registro estruturado de decisões → possível
  M5.3 (Governança — Decisões).

## Arquitetura

### Dados — migration 0011 (`weekly_reports`)

Um snapshot **por praça por semana ISO**. Campos (README §22.13 + derivados para o
critério de 2 ciclos e auditoria — a lista do README é "principais", não exaustiva):

```sql
create table public.weekly_reports (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  executive_id uuid references public.executives(id) on delete set null,
  week_start date not null,   -- segunda-feira (ISO)
  week_end date not null,     -- domingo (ISO)
  monthly_goal numeric not null default 0,        -- meta do mês vigente (mês de week_start)
  weekly_target numeric not null default 0,       -- meta da semana (pró-rata por dia, ver abaixo)
  realized_amount numeric not null default 0,     -- captação DA SEMANA (contribuições no intervalo)
  achievement_percentage numeric,                 -- realizado acumulado do mês / esperado até a semana (pró-rata); null se sem meta
  open_pipeline numeric not null default 0,
  weighted_pipeline numeric not null default 0,
  pipeline_coverage numeric,                       -- open_pipeline / meta restante; null quando meta restante <= 0
  qualified_leads int not null default 0,          -- leads qualificados criados na semana
  meetings_done int not null default 0,            -- reuniões realizadas na semana
  contributions_done int not null default 0,       -- integralizações confirmadas na semana
  below_weekly_meta boolean not null default false,-- realized_amount < weekly_target
  traffic_light_status text not null check (traffic_light_status in ('green','yellow','red')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index weekly_reports_branch_week_uidx on public.weekly_reports (branch_id, week_start);
create index weekly_reports_week_idx on public.weekly_reports (week_start desc);
grant select, insert, update, delete on public.weekly_reports to authenticated;
alter table public.weekly_reports enable row level security;
-- Leitura: admin/diretoria tudo; executivo só suas praças (mesma política das demais tabelas).
create policy weekly_reports_read on public.weekly_reports
  for select to authenticated
  using (public.is_direction_or_admin() or branch_id in (select public.current_executive_branch_ids()));
-- Escrita: só admin/diretoria (geração é privilegiada; o serviço usa getDb, mas a policy reforça).
create policy weekly_reports_write on public.weekly_reports
  for all to authenticated
  using (public.is_direction_or_admin())
  with check (public.is_direction_or_admin());
```

Migration aditiva; reusa helpers existentes (`is_direction_or_admin`,
`current_executive_branch_ids`).

### Semana ISO e meta semanal (fórmulas puras, `lib/formulas/weekly.ts`)

- `isoWeekRange(ref: Date): { weekStart: string; weekEnd: string }` — segunda a domingo
  da semana ISO que contém `ref`, em `YYYY-MM-DD` (derivação numérica, **nunca**
  `new Date(string)`; usa `new Date(y, m, d)`).
- `weeklyTarget(monthlyTargets, weekStart, weekEnd): number` — soma, para cada dia em
  `[weekStart, weekEnd]`, de `metaDoMês(dia) / diasNoMês(dia)`. Trata semana que cruza
  a virada de mês corretamente. `metaDoMês` vem de `goals` (period_type='month') da praça,
  chaveado por `YYYY-MM`. Dias sem meta contribuem 0.
- `belowWeeklyStreak(reports): number` — dado o array de `{ weekStart, belowWeeklyMeta }`
  ordenado desc por `weekStart`, conta quantas semanas **consecutivas mais recentes** têm
  `belowWeeklyMeta === true` (para na primeira `false`). Semanas não contíguas quebram a
  contagem (comparadas por diferença de 7 dias).

### Semáforo de 2 ciclos — GLOBAL (`lib/formulas/semaforo.ts` + `computeSemaforo`)

- `computeSemaforo` (em `lib/data/semaforo-status.ts`) ganha campo **opcional**
  `weeklyBelowStreak?: number` no input. Quando `>= 2`, aplica **piso amarelo** ao
  resultado (vira "pior-dos-três": `worstOf(atingimento, cobertura, streakStatus)`, onde
  `streakStatus = weeklyBelowStreak >= 2 ? 'yellow' : 'green'`). Quando ausente/`< 2`,
  **sem efeito** (backward-compatible; inerte até existirem 2 snapshots consecutivos).
- Fiel ao README (o critério vale para praças, executivos, assessores e consolidado).
  Ligado nas **4 telas com semáforo** (dashboard "Alertas Críticos", header da praça,
  coluna de executivos, coluna de assessores): cada uma busca os últimos ~4
  `weekly_reports` **da praça** da dimensão e calcula o streak via `belowWeeklyStreak`.
  Para executivo/assessor, o streak é o da(s) praça(s) da dimensão (pior streak entre elas).

> Bootstrap: até haver 2 weekly_reports consecutivos abaixo da meta para a praça, o fator
> é verde e o semáforo continua idêntico ao de hoje. Nenhuma tela quebra sem dados.

### Geração — serviço privilegiado (`lib/data/weekly-reports.ts`)

`generateWeeklyReports(db, { weekStart, actorId }): Promise<GenerateWeeklyResult>`:
- **`requireRole(["admin","direction"])` na ação, ANTES de `getDb()`** (privilegiado; getDb
  bypassa RLS). O serviço recebe `db` e `actorId` (mesmo contrato de
  `generateMonthlyCommissions`/`importLeads`).
- Deriva `weekEnd` de `weekStart` (numérico). Para **cada praça `active`**:
  - `weekly_target` via `weeklyTarget(goalsDaPraça, weekStart, weekEnd)`.
  - `realized_amount` = soma de `capital_contributions.amount` (status='confirmed') com
    `contribution_date` em `[weekStart, weekEnd]` na praça.
  - `monthly_goal` = meta `month` da praça do mês de `weekStart`.
  - `achievement_percentage` = realizado acumulado do mês / esperado até `weekEnd`
    (reusa `expectedAccumulated`/`realizedAccumulated`); null se sem meta.
  - `open_pipeline`/`weighted_pipeline`/`pipeline_coverage` via `forecast.ts` sobre as
    oportunidades abertas da praça.
  - `qualified_leads`/`meetings_done`/`contributions_done` = contagens na janela da semana.
  - `below_weekly_meta` = `realized_amount < weekly_target`.
  - `traffic_light_status` = `computeSemaforo({ ..., weeklyBelowStreak })` onde o streak
    considera os weekly_reports **anteriores** da praça (+ o `below_weekly_meta` desta
    semana): a geração calcula o streak incluindo a semana corrente.
  - **UPSERT** por `(branch_id, week_start)` (idempotente; regerar a semana atualiza
    in-place e **preserva `notes`**). `Number()` em toda coluna numérica.
- Grava **audit_logs** dentro da tx com `actorId` (recurso `weekly_reports`, ação
  `generate`, novo valor com `week_start` + contagem de praças). Retorna
  `{ weekStart, weekEnd, generated }`.

### Tela `/governanca` + digest

- `app/(dashboard)/governanca/page.tsx` (server): lista as semanas geradas (distinct
  `week_start` desc, com contagem de praças e pior semáforo) + seletor de semana ISO +
  botão "Gerar one-pager da semana" (client, `useActionState`/`useFormStatus`, **só
  Admin/Diretoria**). Executivo vê suas praças (RLS), sem botão de geração. Ao escolher uma
  semana, mostra o **one-pager**: `DataTable` com uma linha por praça (Praça, Meta semanal,
  Realizado semana, Atingimento mês %, Pipeline aberto/ponderado, Cobertura, Qualificados,
  Reuniões, Integralizações, Semáforo via `SemaforoChip`) + totais consolidados no rodapé.
  Link "Imprimir digest" → `/governanca/print?week=YYYY-MM-DD`.
- `app/(dashboard)/governanca/actions.ts`: `generateWeeklyAction` (requireRole antes de
  getDb; valida `week_start` = segunda-feira `^\d{4}-\d{2}-\d{2}$`; `revalidatePath`).
- `app/(dashboard)/governanca/print/page.tsx` (+ `print-trigger`): digest print-friendly
  reusando o padrão do M5 (`print:hidden` já no sidebar/topbar) — cabeçalho "Grupo RTX —
  Resumo Semanal", intervalo da semana, tabela consolidada por praça, totais, semáforo;
  `window.print()` ao carregar (só quando há dados). "Resumo semanal para a diretoria".
- Nav "Governança" (`enabled: true`), após "Relatórios"/"Integrações".
- **LEI VISUAL:** pt-BR, radius 0, sem sombras, só `var(--...)`, sem emoji/gradiente/badge
  fora de `Chip`/`SemaforoChip`. Coerente com as telas atuais.

## Dados & datas

- Todas as datas derivadas por string/constructor numérico (`isoWeekRange`,
  `contribution_date` comparado como `YYYY-MM-DD`), **nunca** `new Date(stringDeData)`.
- `Number()` em toda coluna numérica do Postgres antes de agregar.
- Fetches de leitura via `createServerSupabase` (RLS). Escrita de geração via `getDb`
  transacional, após `requireRole`.

## Tratamento de erros

- Query com `.error` → tela mostra `EmptyState "Erro ao carregar dados"`.
- Geração com falha → `console.error` + estado `{ error: "Não foi possível gerar o
  one-pager." }` na ação; sem dado sensível em log.
- Print sem dados da semana → `EmptyState` e **não** dispara `window.print`.
- Semana inválida (não-segunda ou fora do formato) → `{ error: "Semana inválida." }`.

## Testes

- **Fórmulas puras** (`tests/formulas/weekly.test.ts`): `isoWeekRange` (incl. virada de
  ano/mês), `weeklyTarget` (semana dentro do mês e semana que cruza a virada de mês),
  `belowWeeklyStreak` (0, 1, 2, 3 consecutivos, quebra por semana não-contígua).
- **Semáforo 2 ciclos** (`tests/formulas/semaforo.test.ts` — estende): `computeSemaforo`
  com `weeklyBelowStreak` 0/1 (sem efeito) e >=2 (piso amarelo, pior-dos-três; não rebaixa
  vermelho).
- **Geração** (`tests/data/weekly-reports.test.ts`, com DB): gera one-pager de uma praça
  com metas+aportes na semana → linha correta (weekly_target, realized, achievement,
  pipeline, below flag, semáforo); **idempotência** (regerar a MESMA semana atualiza,
  preserva `notes`, não duplica); streak de 2 semanas consecutivas abaixo → semáforo
  amarelo; `audit_logs` gravado com ator; **isolamento RLS** (executivo de outra praça não
  lê weekly_reports alheios) reusando o harness `asUser`.
- **Wiring global** (nos testes existentes de `computeSemaforo`/telas, quando aplicável):
  streak>=2 força amarelo mesmo com atingimento verde.
- Suíte roda com `fileParallelism: false` (já configurado).

## Fora de escopo (M5.2)

- **Envio real de email** (Resend/SMTP) → M5.3.
- **Cron/agendamento** (Vercel Cron) → troca futura; geração idempotente já preparada.
- **Registro estruturado de decisões/responsáveis/próximos passos** → M5.3 (Governança —
  Decisões); `notes` cobre o mínimo.
- Snapshot por executivo/assessor individual (o one-pager é **por praça**; executivo já
  aparece como responsável da praça).

## Critérios de aceite

- [ ] `/governanca` lista as semanas, gera o one-pager (idempotente) e mostra a tabela por
      praça + totais, respeitando **RLS** (executivo só suas praças; sem botão de gerar).
- [ ] Critério "2 ciclos consecutivos abaixo da meta semanal" entra no `computeSemaforo`
      **global** (piso amarelo) e nas 4 telas com semáforo; inerte até 2 snapshots.
- [ ] Digest print-friendly (`/governanca/print`) fiel ao design, "resumo semanal para a
      diretoria"; envio por email diferido ao M5.3 sem mudar a fonte de dados.
- [ ] `weekly_reports` gravado por geração privilegiada (`requireRole` antes de `getDb`),
      transacional, idempotente, auditado; `.error`/`Number()`/datas-por-string respeitados.
- [ ] LEI VISUAL respeitada; nav "Governança" habilitada.
- [ ] Suíte/typecheck/build verdes; E2E browser real; **migration 0011 aplicada no remoto**
      via pooler; smoke de produção.
