# M5.2 — Governança Semanal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar o one-pager semanal por praça (`weekly_reports`), o critério de semáforo "2 ciclos consecutivos abaixo da meta semanal" (global) e o digest para a diretoria (view print-friendly; envio por email → M5.3).

**Architecture:** Migration 0011 cria `weekly_reports` (snapshot por praça×semana ISO, RLS por praça). Fórmulas puras (`lib/formulas/weekly.ts`) derivam a semana ISO, a meta semanal pró-rata e o streak de semanas abaixo da meta. `computeSemaforo` ganha um fator opcional de streak (pior-dos-três). Um serviço privilegiado transacional (`lib/data/weekly-reports.ts`) gera/atualiza os snapshots de forma idempotente, auditado. A tela `/governanca` lista as semanas, gera o one-pager e imprime o digest; um helper compartilhado liga o streak às 4 telas com semáforo.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5, Tailwind CSS 4, Supabase (Postgres+RLS), `postgres` (tx server-side).

## Global Constraints

- pt-BR na UI; banco inglês/snake_case. **LEI VISUAL:** radius 0, sem sombras, sem hex literal (só `var(--...)`), sem emoji/gradiente/badge colorido fora de `Chip`/`SemaforoChip`.
- **Segurança (inegociável):** geração é caminho privilegiado — `requireRole(["admin","direction"])` ANTES de `getDb()`; writes transacionais (`db.begin`); auditar dentro da tx com `actorId` (padrão de `lib/data/commissions.ts` / `lib/data/weekly-reports.ts`). Nada de dado sensível em log além de `console.error`.
- **Datas:** derivar de string/constructor numérico (`new Date(y, m, d)`); comparar `contribution_date` como `YYYY-MM-DD`. NUNCA `new Date(stringDeData)`.
- **Números:** `Number(...)` em toda coluna numérica do Postgres antes de agregar; `.error` checado em toda leitura Supabase.
- **RLS:** `weekly_reports` — leitura admin/diretoria + executivo da praça; escrita só admin/diretoria. Reusar helpers `public.is_direction_or_admin()`, `public.current_executive_branch_ids()` — nunca redefinir.
- **Leituras** via `createServerSupabase` (RLS aplica). **Geração** via `getDb()` transacional, após `requireRole`.
- **Backward-compat:** `weeklyBelowStreak` em `ComputeSemaforoInput` é OPCIONAL; ausente = comportamento idêntico ao de hoje. Não alterar os callers que não recebem streak (reports, telas [id]).
- Migrations aditivas. Testes com `fileParallelism:false` (já configurado). Comandos: `rtk proxy npx vitest run <arquivo>`, `rtk proxy npm run typecheck`, `rtk proxy npm run build`, `rtk proxy npx supabase db reset`.

## Interfaces existentes (consumir, não recriar)

- `lib/formulas/metas.ts`: `realizedAccumulated(contribs, startKey, endKey)`, `expectedAccumulated(monthlyTargets, ref)`, `attainmentPct(realized, expected)`, `metaRestante(target, realized)`; `type ContribAttr`. Helper interno `daysInMonth` NÃO é exportado — reimplementar localmente em `weekly.ts` se necessário.
- `lib/formulas/forecast.ts`: `pipelineAberto(opps)`, `weightedPipeline(opps, probByStage)`, `coverage(pipelineAberto, metaRestante)`; `type OppLike`.
- `lib/formulas/semaforo.ts`: `type Semaforo = "green"|"yellow"|"red"`, `worstOf(a,b)`, `semaforo(pct, coverage, metaRestante)`.
- `lib/data/semaforo-status.ts`: `computeSemaforo(input): { status, attainmentPct, coverage, metaRestanteValue }` — input hoje `{ monthlyTargets, contribs, opps, ref }`.
- `lib/data/commissions.ts` `generateMonthlyCommissions` — padrão do serviço privilegiado (requireRole na ação → `getDb()` → `db.begin` → UPSERT idempotente → audit-in-tx com `actorId`). LER antes da Task 4.
- `lib/auth/session`: `requireRole(roles)` (lança `Error("UNAUTHORIZED")`), `getCurrentProfile()`; `Profile.role` = `"admin"|"direction"|"executive"`, `Profile.id`.
- `lib/db` `getDb()`; `lib/supabase/server` `createServerSupabase()`.
- `components/ui/*`: `Panel`, `DataTable`+`DataTableColumn<T>`, `EmptyState`, `Button`, `Chip`, `SemaforoChip`, `StatRow`. `components/dashboard/nav-items.ts` `NAV_ITEMS`.
- `app/(dashboard)/comissoes/generate-button.tsx` — padrão `useActionState`+`useFormStatus` para botão de geração. `app/(dashboard)/reports/print/{page.tsx,print-trigger.tsx}` — padrão da view de impressão (window.print, `print:hidden` já no sidebar/topbar).
- `branches`: colunas `id, name, tier, status('planning'|'deployment'|'active'), start_date, executive_id`. `capital_contributions`: `branch_id, amount, contribution_date, status('confirmed'), executive_id, advisor_id`. `goals`: `branch_id, period_type('month'), period_start, period_end, target_amount, advisor_id, executive_id`. `opportunities`: `branch_id, stage, potential_value, probability, status`. `leads`: `branch_id, funnel_stage, created_at`. `meetings`, `capital_contributions` para contagens.

---

### Task 1: Migration 0011 — `weekly_reports` + RLS

**Files:**
- Create: `supabase/migrations/0011_weekly_reports.sql`
- Test: `tests/db/schema-weekly-reports.test.ts`
- Modify: `lib/supabase/types.ts` (regenerar após a migration)

**Interfaces:**
- Produces: tabela `public.weekly_reports` com índice único `(branch_id, week_start)` e policies `weekly_reports_read` / `weekly_reports_write`.

- [ ] **Step 1: Escrever `supabase/migrations/0011_weekly_reports.sql`** (verbatim):

```sql
-- M5.2 — Governança Semanal: one-pager semanal por praça. Aditivo.
create table if not exists public.weekly_reports (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  executive_id uuid references public.executives(id) on delete set null,
  week_start date not null,
  week_end date not null,
  monthly_goal numeric not null default 0,
  weekly_target numeric not null default 0,
  realized_amount numeric not null default 0,
  achievement_percentage numeric,
  open_pipeline numeric not null default 0,
  weighted_pipeline numeric not null default 0,
  pipeline_coverage numeric,
  qualified_leads int not null default 0,
  meetings_done int not null default 0,
  contributions_done int not null default 0,
  below_weekly_meta boolean not null default false,
  traffic_light_status text not null check (traffic_light_status in ('green','yellow','red')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists weekly_reports_branch_week_uidx
  on public.weekly_reports (branch_id, week_start);
create index if not exists weekly_reports_week_idx
  on public.weekly_reports (week_start desc);

grant select, insert, update, delete on public.weekly_reports to authenticated;
alter table public.weekly_reports enable row level security;

create policy weekly_reports_read on public.weekly_reports
  for select to authenticated
  using (public.is_direction_or_admin() or branch_id in (select public.current_executive_branch_ids()));

create policy weekly_reports_write on public.weekly_reports
  for all to authenticated
  using (public.is_direction_or_admin())
  with check (public.is_direction_or_admin());
```

- [ ] **Step 2: Aplicar** `rtk proxy npx supabase db reset` (deve terminar aplicando 0011). Expected: sem erro.
- [ ] **Step 3: Regenerar tipos** `rtk proxy npx supabase gen types typescript --local > lib/supabase/types.ts` (conferir `weekly_reports` presente); `rtk proxy npm run typecheck`.
- [ ] **Step 4: Escrever `tests/db/schema-weekly-reports.test.ts`** — harness `asUser` copiado de `tests/db/schema-commissions.test.ts` (postgres `sql`, `set local role authenticated` + jwt claims). Seed: admin, diretoria, execA (praça A), execB (praça B). Testes:
  - colunas esperadas existem (via `information_schema.columns`).
  - índice único rejeita `(branch_id, week_start)` duplicado.
  - CHECK `traffic_light_status` rejeita valor fora de green/yellow/red.
  - RLS: admin insere+lê; diretoria lê; **execA lê weekly_report da praça A mas NÃO da praça B** (0 linhas); execA NÃO escreve (0 linhas ou 42501).
  Modelar exatamente como `schema-commissions.test.ts`; limpar tudo no `afterAll`.

```ts
// exemplo do teste de isolamento por praça (dentro do describe de RLS):
it("executivo lê weekly_report da sua praça, não de outra", async () => {
  // seed via owner (bypass RLS): 1 report na praça A, 1 na praça B
  const [wa] = await sql`insert into public.weekly_reports (branch_id, week_start, week_end, traffic_light_status)
    values (${branchA}, '2026-07-13', '2026-07-19', 'green') returning id`;
  const [wb] = await sql`insert into public.weekly_reports (branch_id, week_start, week_end, traffic_light_status)
    values (${branchB}, '2026-07-13', '2026-07-19', 'green') returning id`;
  const rows = await asUser(execAId, (tx) => tx`select id from public.weekly_reports`);
  const ids = rows.map((r) => r.id);
  expect(ids).toContain(wa.id);
  expect(ids).not.toContain(wb.id);
  await sql`delete from public.weekly_reports where id in (${wa.id}, ${wb.id})`;
});
```

- [ ] **Step 5: Rodar** `rtk proxy npx vitest run tests/db/schema-weekly-reports.test.ts` → PASS.
- [ ] **Step 6: Commit** `feat(db): 0011 — weekly_reports (one-pager semanal) + RLS por praça`.

---

### Task 2: Fórmulas de semana ISO, meta semanal e streak (TDD puro)

**Files:**
- Create: `lib/formulas/weekly.ts`
- Test: `tests/formulas/weekly.test.ts`

**Interfaces:**
- Produces:
  - `isoWeekRange(ref: Date): { weekStart: string; weekEnd: string }` (segunda→domingo, `YYYY-MM-DD`).
  - `weeklyTarget(monthlyTargets: { periodStart: string; targetAmount: number }[], weekStart: string, weekEnd: string): number`.
  - `belowWeeklyStreak(reports: { weekStart: string; belowWeeklyMeta: boolean }[]): number`.

- [ ] **Step 1: Teste falho `tests/formulas/weekly.test.ts`**:

```ts
import { describe, it, expect } from "vitest";
import { isoWeekRange, weeklyTarget, belowWeeklyStreak } from "@/lib/formulas/weekly";

describe("isoWeekRange", () => {
  it("segunda a domingo da semana ISO de uma quarta", () => {
    // 2026-07-15 é uma quarta; a semana ISO vai de 2026-07-13 (seg) a 2026-07-19 (dom)
    expect(isoWeekRange(new Date(2026, 6, 15))).toEqual({ weekStart: "2026-07-13", weekEnd: "2026-07-19" });
  });
  it("domingo pertence à semana que começa na segunda anterior", () => {
    expect(isoWeekRange(new Date(2026, 6, 19))).toEqual({ weekStart: "2026-07-13", weekEnd: "2026-07-19" });
  });
  it("segunda é o próprio início", () => {
    expect(isoWeekRange(new Date(2026, 6, 13))).toEqual({ weekStart: "2026-07-13", weekEnd: "2026-07-19" });
  });
  it("cruza virada de ano", () => {
    // 2026-12-31 é quinta; semana 2026-12-28 (seg) a 2027-01-03 (dom)
    expect(isoWeekRange(new Date(2026, 11, 31))).toEqual({ weekStart: "2026-12-28", weekEnd: "2027-01-03" });
  });
});

describe("weeklyTarget", () => {
  it("semana inteira dentro de um mês de 31 dias, meta 31000 → 7000", () => {
    const t = weeklyTarget([{ periodStart: "2026-07-01", targetAmount: 31000 }], "2026-07-13", "2026-07-19");
    expect(t).toBeCloseTo(7000, 6); // 7 dias * (31000/31)
  });
  it("semana que cruza a virada de mês soma pró-rata de cada mês", () => {
    // 2026-06-29(seg)..2026-07-05(dom): 2 dias em junho (30d, meta 30000→1000/dia) + 5 em julho (31d, 31000→1000/dia)
    const t = weeklyTarget(
      [{ periodStart: "2026-06-01", targetAmount: 30000 }, { periodStart: "2026-07-01", targetAmount: 31000 }],
      "2026-06-29", "2026-07-05",
    );
    expect(t).toBeCloseTo(7000, 6); // 2*1000 + 5*1000
  });
  it("dias sem meta contribuem 0", () => {
    expect(weeklyTarget([], "2026-07-13", "2026-07-19")).toBe(0);
  });
});

describe("belowWeeklyStreak", () => {
  const w = (weekStart: string, below: boolean) => ({ weekStart, belowWeeklyMeta: below });
  it("zero quando a semana mais recente não está abaixo", () => {
    expect(belowWeeklyStreak([w("2026-07-13", false), w("2026-07-06", true)])).toBe(0);
  });
  it("conta 2 consecutivas mais recentes", () => {
    expect(belowWeeklyStreak([w("2026-07-13", true), w("2026-07-06", true), w("2026-06-29", false)])).toBe(2);
  });
  it("quebra em semana não contígua (gap > 7 dias)", () => {
    expect(belowWeeklyStreak([w("2026-07-13", true), w("2026-06-29", true)])).toBe(1);
  });
  it("array vazio → 0", () => {
    expect(belowWeeklyStreak([])).toBe(0);
  });
});
```

Run: `rtk proxy npx vitest run tests/formulas/weekly.test.ts` → FAIL.

- [ ] **Step 2: Implementar `lib/formulas/weekly.ts`**. Requisitos:
  - Helpers numéricos internos (sem `new Date(string)`): `parseYmd(s): {y,m,d}` via `s.split("-").map(Number)`; `toYmd(date: Date): string` via `getFullYear/getMonth/getDate` com zero-pad; aritmética de dias com `new Date(y, m-1, d + n)`.
  - `isoWeekRange(ref)`: `dow = ref.getDay()` (0=dom..6=sáb); deslocamento até segunda = `(dow + 6) % 7`; `weekStart = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - offset)`; `weekEnd = weekStart + 6 dias`. Retorna `toYmd` de cada.
  - `daysInMonth(y, m1based)` = `new Date(y, m1based, 0).getDate()`.
  - `weeklyTarget(monthlyTargets, weekStart, weekEnd)`: monta `Map<YYYY-MM, targetAmount>` a partir de `periodStart.slice(0,7)`; itera cada dia de `weekStart` a `weekEnd` (inclusive) via constructor numérico; para o dia, `key = YYYY-MM`; se há meta, soma `metaDoMês / daysInMonth`; senão 0.
  - `belowWeeklyStreak(reports)`: ordena por `weekStart` desc; percorre do mais recente; para na primeira `belowWeeklyMeta === false`; entre semanas consecutivas exige diferença de exatamente 7 dias (senão para). Conta as `true` contíguas.

Run: `rtk proxy npx vitest run tests/formulas/weekly.test.ts` → PASS. Rodar `rtk proxy npm run typecheck`.

- [ ] **Step 3: Commit** `feat(formulas): semana ISO, meta semanal pró-rata e streak de 2 ciclos`.

---

### Task 3: Fator de 2 ciclos no `computeSemaforo` (global, opcional)

**Files:**
- Modify: `lib/data/semaforo-status.ts`
- Test: `tests/data/semaforo-status.test.ts` (criar se não existir; senão estender)

**Interfaces:**
- Consumes: `worstOf` (`lib/formulas/semaforo.ts`).
- Produces: `ComputeSemaforoInput` ganha `weeklyBelowStreak?: number`; `computeSemaforo` aplica piso amarelo quando `weeklyBelowStreak >= 2`.

- [ ] **Step 1: Teste falho `tests/data/semaforo-status.test.ts`**:

```ts
import { describe, it, expect } from "vitest";
import { computeSemaforo } from "@/lib/data/semaforo-status";

// atingimento verde (realizado >= esperado) e cobertura verde; streak deve rebaixar p/ amarelo
const greenInput = {
  monthlyTargets: [{ periodStart: "2026-07-01", targetAmount: 1000 }],
  contribs: [{ amount: 5000, contributionDate: "2026-07-05", branchId: "b", executiveId: null, advisorId: null }],
  opps: [{ stage: "proposal_sent", potentialValue: 100000, probability: 0.6, status: "open" }],
  ref: new Date(2026, 6, 31),
};

describe("computeSemaforo — fator de 2 ciclos", () => {
  it("sem streak: status inalterado (verde)", () => {
    expect(computeSemaforo({ ...greenInput }).status).toBe("green");
  });
  it("streak 1: sem efeito (verde)", () => {
    expect(computeSemaforo({ ...greenInput, weeklyBelowStreak: 1 }).status).toBe("green");
  });
  it("streak >= 2: piso amarelo mesmo com atingimento/cobertura verdes", () => {
    expect(computeSemaforo({ ...greenInput, weeklyBelowStreak: 2 }).status).toBe("yellow");
  });
  it("streak >= 2 não rebaixa um vermelho (pior-dos-três permanece vermelho)", () => {
    const redInput = { ...greenInput, contribs: [], weeklyBelowStreak: 3 };
    expect(computeSemaforo(redInput).status).toBe("red");
  });
});
```

Run: `rtk proxy npx vitest run tests/data/semaforo-status.test.ts` → FAIL.

- [ ] **Step 2: Modificar `lib/data/semaforo-status.ts`**:
  - Importar `worstOf` de `@/lib/formulas/semaforo`.
  - Em `ComputeSemaforoInput`, adicionar `weeklyBelowStreak?: number;`.
  - No fim de `computeSemaforo`, antes do `return`, calcular:
    ```ts
    const streakStatus: Semaforo = (input.weeklyBelowStreak ?? 0) >= 2 ? "yellow" : "green";
    const finalStatus = worstOf(status, streakStatus);
    ```
    e retornar `finalStatus` no campo `status` (manter `attainmentPct`/`coverage`/`metaRestanteValue` como estão). Fazer o mesmo no ramo `monthlyTargets.length === 0` (aplicar `worstOf(semaforo(null, cov, 0), streakStatus)`). Importar/usar o tipo `Semaforo` já disponível.

Run: `rtk proxy npx vitest run tests/data/semaforo-status.test.ts` → PASS. `rtk proxy npm run typecheck` (garantir que os callers existentes seguem compilando — campo é opcional).

- [ ] **Step 3: Commit** `feat(semaforo): fator opcional de 2 ciclos (piso amarelo, pior-dos-três)`.

---

### Task 4: Serviço de geração `generateWeeklyReports` (privilegiado, idempotente)

**Files:**
- Create: `lib/data/weekly-reports.ts`
- Test: `tests/data/weekly-reports.test.ts`

**Interfaces:**
- Consumes: `weeklyTarget`, `belowWeeklyStreak` (Task 2); `realizedAccumulated`/`expectedAccumulated`/`attainmentPct`/`metaRestante` (metas.ts); `pipelineAberto`/`weightedPipeline`/`coverage` (forecast.ts); `computeSemaforo` (Task 3).
- Produces: `generateWeeklyReports(db: Sql, input: { weekStart: string; weekEnd: string; actorId: string | null }): Promise<{ weekStart: string; weekEnd: string; generated: number }>`.

**Lógica (dentro de `db.begin`):**
- Carregar `probByStage` de `stage_probabilities` (Map stage→prob) para `weightedPipeline` (mesmo uso das telas de pipeline). Se a tabela estiver vazia, `weightedPipeline` usa 0 para stages ausentes.
- `select id, executive_id from public.branches where status='active'`.
- Para cada praça:
  - `goals` `month` da praça → `monthlyTargets` `{ periodStart, targetAmount:Number }`.
  - `weeklyTarget(monthlyTargets, weekStart, weekEnd)`.
  - `realized_amount` = `select coalesce(sum(amount),0) from public.capital_contributions where branch_id=${id} and status='confirmed' and contribution_date >= ${weekStart} and contribution_date <= ${weekEnd}` → `Number`.
  - `monthly_goal` = meta `month` do mês de `weekStart` (`monthlyTargets` com `periodStart.slice(0,7) === weekStart.slice(0,7)`; 0 se ausente).
  - `contribs` da praça (todas, p/ `realizedAccumulated`/`computeSemaforo`) com `{ amount, contributionDate, branchId, executiveId, advisorId }`.
  - `achievement_percentage`: `expected = expectedAccumulated(monthlyTargets, new Date(weekEnd numérico))`; `realizedMes = realizedAccumulated(contribs, mesKey, mesKey)`; `attainmentPct(realizedMes, expected)` (pode ser null).
  - `opps` abertas da praça → `open_pipeline = pipelineAberto(opps)`, `weighted_pipeline = weightedPipeline(opps, probByStage)`, `pipeline_coverage = coverage(open, metaRestante(expected, realizedMes))`.
  - contagens da semana: `qualified_leads` (`leads` com `funnel_stage='qualified'` e `created_at` na semana — comparar `created_at::date`), `meetings_done` (`meetings` realizadas na semana — usar a coluna de data/status existente da tabela `meetings`), `contributions_done` (`capital_contributions` confirmadas na semana).
  - `below_weekly_meta = realized_amount < weekly_target`.
  - **streak**: buscar os weekly_reports ANTERIORES da praça (`select week_start, below_weekly_meta from public.weekly_reports where branch_id=${id} and week_start < ${weekStart} order by week_start desc limit 6`); montar array incluindo a semana corrente (`{ weekStart, belowWeeklyMeta: below_weekly_meta_atual }` no topo) e chamar `belowWeeklyStreak`.
  - `computeSemaforo({ monthlyTargets, contribs, opps, ref: new Date(weekEnd numérico), weeklyBelowStreak: streak })` → `traffic_light_status`.
  - **UPSERT** idempotente preservando `notes`:
    ```sql
    insert into public.weekly_reports
      (branch_id, executive_id, week_start, week_end, monthly_goal, weekly_target, realized_amount,
       achievement_percentage, open_pipeline, weighted_pipeline, pipeline_coverage,
       qualified_leads, meetings_done, contributions_done, below_weekly_meta, traffic_light_status)
    values (...)
    on conflict (branch_id, week_start) do update set
      executive_id=excluded.executive_id, week_end=excluded.week_end, monthly_goal=excluded.monthly_goal,
      weekly_target=excluded.weekly_target, realized_amount=excluded.realized_amount,
      achievement_percentage=excluded.achievement_percentage, open_pipeline=excluded.open_pipeline,
      weighted_pipeline=excluded.weighted_pipeline, pipeline_coverage=excluded.pipeline_coverage,
      qualified_leads=excluded.qualified_leads, meetings_done=excluded.meetings_done,
      contributions_done=excluded.contributions_done, below_weekly_meta=excluded.below_weekly_meta,
      traffic_light_status=excluded.traffic_light_status, updated_at=now()
    ```
    (NÃO tocar `notes` — preservado no update.) `generated++`.
- Audit dentro da tx: `insert into public.audit_logs (user_id, resource, resource_id, action, new_value) values (${actorId}, 'weekly_reports', null, 'generate', ${tx.json({ week_start: weekStart, generated })})`.
- Retornar `{ weekStart, weekEnd, generated }`.

- [ ] **Step 1: Teste falho `tests/data/weekly-reports.test.ts`** (harness postgres `sql`, seed como `contributions.test.ts`): 1 praça `active` "Gov Praça" + meta `month` do mês + 1 aporte confirmado na semana. Casos:
  - gera 1 report → linha com `weekly_target` correto, `realized_amount` = aporte, `below_weekly_meta` coerente, `traffic_light_status` ∈ enum; `generated===1`.
  - **idempotência**: setar `notes='reunião X'` no report; regerar a MESMA semana → continua 1 linha, campos numéricos atualizados, **`notes` preservado**.
  - **streak amarelo**: inserir (via owner) 1 report da semana anterior com `below_weekly_meta=true`; gerar a semana corrente com aporte abaixo da meta (below=true) e atingimento do mês verde → `traffic_light_status='yellow'` (streak=2).
  - `audit_logs` gravado com `user_id=actorId`, `action='generate'`.
  - praça `planning`/`deployment` NÃO gera report.
  Criar `actorId` (auth.user + profile admin). Limpar no `afterAll`.

- [ ] **Step 2: Rodar** → FAIL. **Step 3: Implementar** `lib/data/weekly-reports.ts` conforme a lógica acima (validar `weekStart`/`weekEnd` = `^\d{4}-\d{2}-\d{2}$`). **Step 4: Rodar** → PASS. Ajustar as contagens (`meetings_done`) à coluna real da tabela `meetings` (inspecionar `\d public.meetings` se necessário; se não houver coluna de data confiável, contar por `created_at::date` na semana e documentar). `rtk proxy npm run typecheck`.
- [ ] **Step 5: Commit** `feat(governanca): serviço generateWeeklyReports (idempotente + streak + audit)`.

---

### Task 5: Tela `/governanca` — lista, geração, one-pager, nav

**Files:**
- Create: `app/(dashboard)/governanca/page.tsx` (server)
- Create: `app/(dashboard)/governanca/actions.ts`
- Create: `app/(dashboard)/governanca/generate-week-form.tsx` (client)
- Modify: `components/dashboard/nav-items.ts`

**Interfaces:**
- Consumes: `generateWeeklyReports` (Task 4), `isoWeekRange` (Task 2), `requireRole`/`getCurrentProfile`, `getDb`, `createServerSupabase`.

- [ ] **Step 1: nav** — em `components/dashboard/nav-items.ts` adicionar `{ label: "Governança", href: "/governanca", enabled: true }` após "Integrações".

- [ ] **Step 2: `actions.ts`** — `generateWeeklyAction(prev, formData): Promise<WeeklyActionState>`:
  - `WeeklyActionState = { ok?: true; error?: string; generated?: number }`.
  - `requireRole(["admin","direction"])` ANTES de `getDb()`; `UNAUTHORIZED` → `{ error: "Sem permissão." }`.
  - `weekStart = String(formData.get("weekStart")).trim()`; validar `^\d{4}-\d{2}-\d{2}$` e que é segunda-feira (recomputar via `isoWeekRange(new Date(y,m-1,d)).weekStart === weekStart`); senão `{ error: "Semana inválida." }`. Derivar `weekEnd` de `isoWeekRange`.
  - try/catch → `console.error` + `{ error: "Não foi possível gerar o one-pager." }`. `revalidatePath("/governanca")`. Retornar `{ ok:true, generated }`.

- [ ] **Step 3: `generate-week-form.tsx`** (client) — mirror `comissoes/generate-button.tsx`: `useActionState(generateWeeklyAction, {})`, `<input type="date" name="weekStart">` (default = segunda da semana atual, passado por prop) + `SubmitButton` (`useFormStatus`, "Gerando…"/"Gerar one-pager da semana"). Mostra `state.error` em `--danger`, `state.ok` "{generated} praças" em `--text-secondary`. Renderizado só quando `canGenerate` (prop).

- [ ] **Step 4: `page.tsx`** (server) — `searchParams: { week?: string }`:
  - `const profile = await getCurrentProfile();` `const canGenerate = profile?.role === "admin" || profile?.role === "direction";`
  - `const supabase = await createServerSupabase();`
  - **Lista de semanas:** `supabase.from("weekly_reports").select("week_start").order("week_start",{ascending:false})` → distinct em JS (Set), primeiras ~12. `.error` → `EmptyState "Erro ao carregar dados"`.
  - **Semana selecionada:** `week = searchParams.week` (validar `^\d{4}-\d{2}-\d{2}$`) senão a primeira da lista (ou a segunda ISO atual via `isoWeekRange`). Carregar `weekly_reports` da semana com join da praça: `.select("id,branch_id,week_start,week_end,monthly_goal,weekly_target,realized_amount,achievement_percentage,open_pipeline,weighted_pipeline,pipeline_coverage,qualified_leads,meetings_done,contributions_done,traffic_light_status, branches(name)").eq("week_start", week).order(...)`. `.error` → EmptyState.
  - Layout `p-6 flex flex-col gap-4`:
    - `Panel "Governança Semanal"` com `<GenerateWeekForm defaultWeekStart={segundaAtual} canGenerate={canGenerate} />` (se `!canGenerate`, um texto "Somente diretoria gera o one-pager."). Um seletor de semana (form GET com `<select name="week">` das semanas da lista, submit "Ver").
    - `Panel "One-pager — semana de {intervalo pt-BR}"`: `DataTable` (Praça, Meta semana=currency, Realizado semana=currency, Ating. mês=percent (null→"—"), Pipeline aberto=currency, Ponderado=currency, Cobertura=`{n}x` ou "—", Qualif., Reuniões, Integr., Semáforo=`SemaforoChip` via `labelToStatus`/status) + totais no rodapé (soma de metas/realizado/pipeline via `StatRow`; `Number()` em tudo). Link "Imprimir digest" → `/governanca/print?week=${week}` (target `_blank`). `EmptyState "Nenhum one-pager nesta semana"` quando vazio.
  - `SemaforoChip` recebe o status cru (green/yellow/red) já persistido — reusar o componente como nas telas atuais. `monthLabel`/intervalo pt-BR via `formatDateBR` (datas `YYYY-MM-DD`, seguro). LEI VISUAL.

- [ ] **Step 5: Verificar** `rtk proxy npm run typecheck` e `rtk proxy npm run build` (rota `/governanca` registrada). `rtk proxy npx vitest run` verde.
- [ ] **Step 6: Commit** `feat(governanca): tela /governanca — lista, geração e one-pager semanal`.

---

### Task 6: Digest print-friendly `/governanca/print`

**Files:**
- Create: `app/(dashboard)/governanca/print/page.tsx` (server)
- Create: `app/(dashboard)/governanca/print/print-trigger.tsx` (client — pode reusar o do reports se idêntico; senão duplicar mínimo)

**Interfaces:**
- Consumes: `createServerSupabase`, `getCurrentProfile`.

- [ ] **Step 1: `print-trigger.tsx`** — mesmo componente de `app/(dashboard)/reports/print/print-trigger.tsx` (client `"use client"` que chama `window.print()` em `useEffect`). Se for idêntico, importar do de reports; caso contrário criar um espelho aqui.

- [ ] **Step 2: `print/page.tsx`** (server) — `searchParams: { week?: string }`:
  - Guard: o layout `(dashboard)` já protege (getCurrentProfile→redirect). RLS aplica na leitura (executivo só suas praças).
  - Validar `week` `^\d{4}-\d{2}-\d{2}$`; inválido → `EmptyState "Semana inválida"` SEM `PrintTrigger`.
  - Carregar `weekly_reports` da semana (mesmo select da Task 5) via `createServerSupabase`. `.error` → EmptyState sem trigger. Vazio → `EmptyState "Sem dados para esta semana"` sem trigger.
  - Render: cabeçalho "Grupo RTX — Resumo Semanal", intervalo da semana (pt-BR via `formatDateBR`), tabela consolidada por praça (Praça, Meta semana, Realizado, Ating. mês, Pipeline aberto/ponderado, Cobertura, Semáforo) + linha de totais; `<PrintTrigger />` ao final (só quando há dados). Shell já escondido via `print:hidden` no sidebar/topbar (feito no M5). LEI VISUAL; `Number()`; datas por string.

- [ ] **Step 3: Verificar** `rtk proxy npm run typecheck` + `rtk proxy npm run build` (rota `/governanca/print` registrada).
- [ ] **Step 4: Commit** `feat(governanca): digest print-friendly /governanca/print (resumo semanal)`.

---

### Task 7: Ligar o streak de 2 ciclos nas 4 telas com semáforo

**Files:**
- Create: `lib/data/weekly-streak.ts`
- Modify: `app/(dashboard)/dashboard/page.tsx`, `app/(dashboard)/branches/[id]/page.tsx`, `app/(dashboard)/executives/page.tsx`, `app/(dashboard)/advisors/page.tsx`
- Test: `tests/data/weekly-streak.test.ts`

**Interfaces:**
- Consumes: `belowWeeklyStreak` (Task 2), `createServerSupabase`.
- Produces: `weeklyStreakByBranch(supabase, branchIds: string[]): Promise<Map<string, number>>` — streak atual por praça (0 quando sem dados).

- [ ] **Step 1: Teste falho `tests/data/weekly-streak.test.ts`** (DB): seed praça + 3 weekly_reports (2 mais recentes `below=true` contíguos, o 3º `false`) → `weeklyStreakByBranch` retorna `Map` com `branchId→2`. Praça sem reports → `0` (ausente do map ou 0). Usar client autenticado admin (harness de SupabaseClient de `tests/data/stage-probabilities.test.ts`) OU postgres direto lendo a função — preferir testar a função com um `createClient` admin autenticado. Se for pesado, testar via `sql` chamando a mesma query e afirmando o streak calculado por `belowWeeklyStreak`.

- [ ] **Step 2: Implementar `lib/data/weekly-streak.ts`**:
  ```ts
  import type { SupabaseClient } from "@supabase/supabase-js";
  import type { Database } from "@/lib/supabase/types";
  import { belowWeeklyStreak } from "@/lib/formulas/weekly";

  export async function weeklyStreakByBranch(
    supabase: SupabaseClient<Database>,
    branchIds: string[],
  ): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    if (branchIds.length === 0) return out;
    const { data, error } = await supabase
      .from("weekly_reports")
      .select("branch_id, week_start, below_weekly_meta")
      .in("branch_id", branchIds)
      .order("week_start", { ascending: false });
    if (error || !data) return out; // sem streak em erro → fator inerte (verde)
    const byBranch = new Map<string, { weekStart: string; belowWeeklyMeta: boolean }[]>();
    for (const r of data) {
      const list = byBranch.get(r.branch_id) ?? [];
      list.push({ weekStart: r.week_start, belowWeeklyMeta: r.below_weekly_meta });
      byBranch.set(r.branch_id, list);
    }
    for (const [bId, reports] of byBranch) out.set(bId, belowWeeklyStreak(reports));
    return out;
  }
  ```

- [ ] **Step 3: Ligar nas telas.** Em cada uma, após obter os `branchIds` em escopo e ANTES dos `computeSemaforo`, buscar `const streaks = await weeklyStreakByBranch(supabase, branchIds);` e passar `weeklyBelowStreak: streaks.get(branchId) ?? 0` no input do `computeSemaforo`:
  - `dashboard/page.tsx`: no laço por praça (perto de `computeSemaforo({...})` na ~L285) passar `weeklyBelowStreak: streaks.get(branch.id) ?? 0`. `branchIds` = as praças já carregadas.
  - `branches/[id]/page.tsx`: `weeklyBelowStreak: (await weeklyStreakByBranch(supabase, [branchId])).get(branchId) ?? 0` no `branchSemaforo`.
  - `executives/page.tsx`: para cada executivo, o streak da(s) praça(s) dele = **pior** streak; como o semáforo do executivo usa as metas dele, usar `weeklyBelowStreak` = `Math.max(...streaksDasPraçasDoExec, 0)`. Buscar o mapa das praças dos executivos listados e, por executivo, pegar o maior streak entre suas praças (executivo→branchId via os dados já carregados).
  - `advisors/page.tsx`: análogo — streak = pior entre as praças do assessor.
  - Onde a tela não tem o client `supabase` em escopo no ponto, usar o `createServerSupabase()` já instanciado na página (todas essas telas já criam um). NÃO usar `getDb()`.

- [ ] **Step 4: Rodar** `rtk proxy npx vitest run tests/data/weekly-streak.test.ts` → PASS; `rtk proxy npm run typecheck` + `rtk proxy npm run build`.
- [ ] **Step 5: Commit** `feat(semaforo): liga streak de 2 ciclos ao dashboard, praça, executivos e assessores`.

---

### Task 8: Gate final M5.2

- [ ] **Step 1:** `rtk proxy npx supabase db reset` (0001..0011 + seed) — confirmar 0011 aplicada.
- [ ] **Step 2:** `rtk proxy npx vitest run` → suíte verde (inclui novos testes). (Se houver falha transitória de conexão pós-reset no `afterAll`, reexecutar uma vez.)
- [ ] **Step 3:** `rtk proxy npm run typecheck` + `rtk proxy npm run build` limpos (rotas `/governanca`, `/governanca/print`).
- [ ] **Step 4: E2E browser real** (seed admin `admin@rtx.local`/`Admin@12345`; praça "Curitiba" com meta `month` do mês corrente + aportes; ver gate M6 p/ seed): login admin → `/governanca` → "Gerar one-pager da semana" (semana ISO atual) → conferir linha da praça (meta semana, realizado, atingimento, pipeline, semáforo) + totais; **regerar a mesma semana** → não duplica (1 linha) e preserva estado; abrir `/governanca/print?week=...` (cabeçalho Grupo RTX + intervalo + tabela + totais). Para o critério de 2 ciclos: gerar duas semanas consecutivas com captação abaixo da meta (ajustar aportes/datas) e conferir semáforo **amarelo** na praça no dashboard. Verificar RLS: um executivo (`exec@rtx.local`) só vê suas praças em `/governanca` e **sem** botão de gerar. Screenshots: `m5-2-governanca.png`, `m5-2-digest.png` (a11y snapshot se o screenshot falhar — precedente M1/M5).
- [ ] **Step 5: Review final** — `scripts/review-package <base> HEAD`; revisão inline opus cobrindo: geração `requireRole` antes de `getDb` + transacional + audit; idempotência preservando `notes`; streak correto (inclui semana corrente; contígua por 7 dias); `computeSemaforo` opcional sem quebrar callers; RLS `weekly_reports` por praça; `.error`/`Number()`/datas-por-string; LEI VISUAL; digest não dispara print sem dados. Fix wave se necessário.
- [ ] **Step 6: Merge + deploy** — `finishing-a-development-branch`: ff `feat/m5-2-governanca` → `main` + push. Aplicar **0011 no REMOTO** via pooler psql (`create table weekly_reports` + índices + grant + RLS — conferir colunas/policies). Smoke prod: `/governanca` → 307; `/governanca/print` sem auth → 307/redirect.
- [ ] **Step 7:** Atualizar ledger `.superpowers/sdd/progress.md` e memória: **M5.2 COMPLETO**.

---

## Self-Review (feita)

**1. Spec coverage:** weekly_reports+RLS por praça (Task 1) ✓; semana ISO + meta semanal + streak (Task 2) ✓; 2-ciclos no computeSemaforo global (Task 3 + wiring Task 7) ✓; geração privilegiada idempotente auditada preservando notes (Task 4) ✓; tela /governanca lista+gera+one-pager+nav (Task 5) ✓; digest print-friendly (Task 6) ✓; envio por email diferido ao M5.3 (fora de escopo, não há task — correto) ✓; migration remota + smoke (Task 8) ✓; testes RLS/idempotência/streak/isolamento (Tasks 1,3,4,7) ✓.
**2. Placeholders:** migration, fórmulas, computeSemaforo e o helper de streak com código completo; geração e telas especificadas por SQL/campos/contratos concretos. `meetings_done` tem instrução explícita de inspeção da coluna real (não é placeholder — é uma verificação dirigida).
**3. Type consistency:** `weeklyBelowStreak?: number` usado igual em Task 3 (def), Task 4 (geração) e Task 7 (wiring); `belowWeeklyStreak`/`weeklyTarget`/`isoWeekRange` idênticos entre Tasks 2/4/7; `generateWeeklyReports(db, {weekStart, weekEnd, actorId})` consistente entre Task 4 e Task 5.

## Riscos / decisões de execução

- **`meetings_done`/`qualified_leads`**: contagens dependem das colunas reais de `meetings`/`leads`; Task 4 Step 4 manda inspecionar `\d public.meetings` e usar `created_at::date` como fallback documentado.
- **`stage_probabilities` vazio**: `weightedPipeline` cai para 0 nos stages ausentes — aceitável (mesmo comportamento das telas).
- **Streak em telas exec/assessor**: usa o PIOR streak entre as praças da dimensão (documentado na spec); a granularidade fina fica no one-pager por praça.
- **gen types**: regenerar `types.ts` após 0011; se o CLI poluir o arquivo, o typecheck/gate detecta.
