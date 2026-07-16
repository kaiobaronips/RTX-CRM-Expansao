# M5.3 — Governança: Decisões + Envio do Digest por Email Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Registrar decisões de governança (decisão/responsável/próximo passo/prazo/status) por semana e enviar o digest semanal por email à diretoria (Resend, ativado por env), com as decisões aparecendo no one-pager, no print e no email.

**Architecture:** Migration 0012 cria `governance_decisions` (RLS por praça/consolidada). Um data layer RLS-delegado faz o CRUD, exposto num painel/diálogo em `/governanca`. Uma função pura renderiza o email (HTML inline), um sender Resend gated por env encapsula o envio, e um serviço testável (`sendWeeklyDigest`) monta destinatários + conteúdo + envia + audita. As decisões entram também no print digest do M5.2.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5, Tailwind CSS 4, Supabase (Postgres+RLS), `resend`.

## Global Constraints

- pt-BR na UI; banco inglês/snake_case. **LEI VISUAL:** radius 0, sem sombras, sem hex literal (só `var(--...)`), sem emoji/gradiente/badge fora de `Chip`/`SemaforoChip`. **EXCEÇÃO ÚNICA:** o HTML do email (`lib/email/weekly-digest-html.ts`) usa hex literal inline — clientes de email não suportam `var(--...)` nem CSS externo; usar a paleta `#1b1b1b` (texto), `#3780B7` (acento), `#e5e5e5` (bordas), `#f7f7f7` (faixa cabeçalho), semáforo `#2e7d32`/`#b8860b`/`#c0392b`.
- **Segurança:** escrita de decisões é **RLS-delegada** — `createServerSupabase()` (NUNCA `getDb()`), `.select("id")`, `error || rows.length===0 → "Sem permissão."`, `logAudit`. Envio de email após `requireRole(["admin","direction"])`. Nunca logar a `RESEND_API_KEY`.
- **Datas:** derivar/comparar `YYYY-MM-DD` por string/constructor numérico; NUNCA `new Date(stringDeData)`.
- **Números:** `Number(...)` em toda coluna numérica; `.error` checado em toda leitura Supabase.
- **RLS:** `governance_decisions` — leitura admin/diretoria + praça do executivo + consolidadas (`branch_id null`); escrita só admin/diretoria. Reusar `public.is_direction_or_admin()`, `public.current_executive_branch_ids()`.
- **Email gated:** `getEmailSender()` retorna `null` sem `RESEND_API_KEY`/`RESEND_FROM`; a ação responde "Email não configurado…". Nenhum teste faz rede (sender fake).
- Migrations aditivas. Testes com `fileParallelism:false` (já configurado). Comandos: `rtk proxy npx vitest run <arquivo>`, `rtk proxy npm run typecheck`, `rtk proxy npm run build`, `rtk proxy npx supabase db reset`, `rtk proxy npm install <pkg>`.

## Interfaces existentes (consumir, não recriar)

- `lib/data/audit.ts`: `logAudit(supabase, { resource, resourceId?, action, oldValue?, newValue? })` — lê `auth.getUser()` e insere audit_logs.
- `lib/supabase/server`: `createServerSupabase()`. `lib/auth/session`: `requireRole(roles)` (lança `Error("UNAUTHORIZED")`), `getCurrentProfile()` (`{ id, role, ... }`).
- `lib/formulas/weekly.ts`: `isoWeekRange(ref: Date): { weekStart, weekEnd }` (valida segunda / deriva fim).
- `lib/format.ts`: `formatDateBR(iso)` (string-safe).
- Padrão de escrita RLS-delegada + `isPermissionError`: `app/(dashboard)/advisors/actions.ts` (`createServerSupabase` → `insert(...).select("id")` → `isPermissionError(error)` / zero-linhas → "Sem permissão."). Copiar `isPermissionError` de lá se útil (`error.code==='42501' || /row-level security|permission denied/i`).
- Diálogo padrão (Radix + `useActionState`/`useFormStatus`): `app/(dashboard)/advisors/advisor-dialog.tsx`; `Field`/`Input` de `@/components/ui/input`, `SELECT_CLASS` local.
- `components/ui/*`: `Panel`, `DataTable`+`DataTableColumn<T>`, `EmptyState`, `Button`, `Chip`.
- `app/(dashboard)/governanca/{page.tsx, actions.ts, generate-week-form.tsx, print/page.tsx}` (M5.2) — estender, não recriar.
- Colunas: `profiles(id, name, email, role_id, status)`, `roles(id, name)` (admin/direction/executive), `branches(id, name)`, `weekly_reports(...M5.2...)`.

---

### Task 1: Migration 0012 — `governance_decisions` + RLS

**Files:**
- Create: `supabase/migrations/0012_governance_decisions.sql`
- Test: `tests/db/schema-governance-decisions.test.ts`
- Modify: `lib/supabase/types.ts` (regenerar)

**Interfaces:**
- Produces: tabela `public.governance_decisions` + policies `governance_decisions_read`/`governance_decisions_write`.

- [ ] **Step 1: Escrever `supabase/migrations/0012_governance_decisions.sql`** (verbatim):

```sql
-- M5.3 — Registro de decisões de governança semanal. Aditivo.
create table if not exists public.governance_decisions (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  branch_id uuid references public.branches(id) on delete cascade,
  decision text not null,
  responsible_user_id uuid references public.profiles(id) on delete set null,
  next_step text,
  due_date date,
  status text not null default 'open' check (status in ('open', 'done', 'canceled')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists governance_decisions_week_idx on public.governance_decisions (week_start desc);
create index if not exists governance_decisions_branch_idx on public.governance_decisions (branch_id);

grant select, insert, update, delete on public.governance_decisions to authenticated;
alter table public.governance_decisions enable row level security;

create policy governance_decisions_read on public.governance_decisions
  for select to authenticated
  using (
    public.is_direction_or_admin()
    or branch_id is null
    or branch_id in (select public.current_executive_branch_ids())
  );

create policy governance_decisions_write on public.governance_decisions
  for all to authenticated
  using (public.is_direction_or_admin())
  with check (public.is_direction_or_admin());
```

- [ ] **Step 2: Aplicar** `rtk proxy npx supabase db reset` (deve aplicar 0012). **Step 3: gen types** `rtk proxy npx supabase gen types typescript --local > lib/supabase/types.ts` (conferir `governance_decisions`); `rtk proxy npm run typecheck`.
- [ ] **Step 4: Escrever `tests/db/schema-governance-decisions.test.ts`** — harness `asUser` de `tests/db/schema-commissions.test.ts`. Seed: admin, diretoria, execA (praça A via `insert into executives(branch_id,name,user_id)`), execB (praça B). Testes:
  - colunas esperadas existem; CHECK `status` rejeita valor inválido.
  - RLS: admin insere+lê; diretoria lê; **execA lê decisão da praça A e uma consolidada (`branch_id null`), NÃO lê decisão da praça B**; execA **não** escreve (zero linhas ou 42501).

```ts
it("executivo lê decisão da sua praça e as consolidadas, não de outra praça", async () => {
  const [dA] = await sql`insert into public.governance_decisions (week_start, branch_id, decision) values ('2026-07-13', ${branchA}, 'Dec A') returning id`;
  const [dNull] = await sql`insert into public.governance_decisions (week_start, branch_id, decision) values ('2026-07-13', null, 'Dec Consolidada') returning id`;
  const [dB] = await sql`insert into public.governance_decisions (week_start, branch_id, decision) values ('2026-07-13', ${branchB}, 'Dec B') returning id`;
  const rows = await asUser(execAId, (tx) => tx`select id from public.governance_decisions`);
  const ids = rows.map((r) => r.id);
  expect(ids).toContain(dA.id);
  expect(ids).toContain(dNull.id);
  expect(ids).not.toContain(dB.id);
  await sql`delete from public.governance_decisions where id in (${dA.id}, ${dNull.id}, ${dB.id})`;
});
```

- [ ] **Step 5: Rodar** `rtk proxy npx vitest run tests/db/schema-governance-decisions.test.ts` → PASS. **Step 6: Commit** `feat(db): 0012 — governance_decisions (registro de decisões) + RLS`.

---

### Task 2: Data layer de decisões (`createDecision`/`updateDecision`, RLS-delegado)

**Files:**
- Create: `lib/data/governance-decisions.ts`
- Test: `tests/data/governance-decisions.test.ts`

**Interfaces:**
- Produces:
  - `createDecision(supabase, input): Promise<{ ok: true; id: string } | { error: string }>` onde `input = { weekStart: string; branchId: string | null; decision: string; responsibleUserId: string | null; nextStep: string | null; dueDate: string | null }`.
  - `updateDecision(supabase, input): Promise<{ ok: true } | { error: string }>` onde `input = { id: string; decision?: string; branchId?: string | null; responsibleUserId?: string | null; nextStep?: string | null; dueDate?: string | null; status?: string }`.

- [ ] **Step 1: Teste falho `tests/data/governance-decisions.test.ts`** — harness de SupabaseClient autenticado de `tests/data/stage-probabilities.test.ts` (`createAdminSupabase` p/ criar usuários; `createClient` + `signInWithPassword` p/ admin e executivo). Seed 1 praça + admin + executivo. Casos:
  - admin `createDecision` (weekStart '2026-07-13', decision 'X', branchId=praça, responsibleUserId=admin, nextStep 'Y', dueDate '2026-07-20') → `{ ok, id }`; linha no banco com status 'open' e created_by preenchido; `audit_logs` com action 'create'.
  - admin `updateDecision({ id, status:'done', nextStep:'Z' })` → `{ ok }`; banco atualizado; audit 'update'.
  - executivo `createDecision(...)` → `{ error: "Sem permissão." }` (RLS write nega).
  - `createDecision` com `decision` vazio → `{ error }` (validação de forma) sem tocar o banco.
  - `updateDecision` com `status:'bogus'` → `{ error }`.

- [ ] **Step 2: Rodar** → FAIL. **Step 3: Implementar `lib/data/governance-decisions.ts`**:
  - `const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;` `const STATUSES = ["open","done","canceled"];`
  - `createDecision`: validar `DATE_RE.test(weekStart)`, `decision.trim() !== ""`, `dueDate` null ou `DATE_RE`. Resolver `created_by` via `supabase.auth.getUser()` (id). `insert({ week_start, branch_id, decision, responsible_user_id, next_step, due_date, status:'open', created_by }).select("id").single()`; `error` (usar `isPermissionError`) ou sem linha → `{ error: "Sem permissão." }`. `logAudit(supabase, { resource:"governance_decisions", resourceId:id, action:"create", newValue:{ week_start, branch_id, decision } })`. Retornar `{ ok:true, id }`.
  - `updateDecision`: montar objeto só com os campos enviados; validar `dueDate`/`status` se presentes. `update(patch).eq("id",id).select("id")`; zero linhas → "Sem permissão."; `logAudit(action:"update")`. `{ ok:true }`.
  - `isPermissionError` copiado de `stage-probabilities.ts`.

- [ ] **Step 4: Rodar** → PASS. `rtk proxy npm run typecheck`. **Step 5: Commit** `feat(governanca): data layer de decisões (create/update RLS-delegado)`.

---

### Task 3: UI de decisões em `/governanca` + decisões no print

**Files:**
- Create: `app/(dashboard)/governanca/decision-dialog.tsx` (client)
- Modify: `app/(dashboard)/governanca/actions.ts` (add `createDecisionAction`/`updateDecisionAction`)
- Modify: `app/(dashboard)/governanca/page.tsx` (painel "Decisões da semana")
- Modify: `app/(dashboard)/governanca/print/page.tsx` (seção de decisões)

**Interfaces:**
- Consumes: `createDecision`/`updateDecision` (Task 2); `createServerSupabase`, `getCurrentProfile`.

- [ ] **Step 1: actions** — em `app/(dashboard)/governanca/actions.ts` adicionar `DecisionActionState = { ok?: true; error?: string }` e:
  - `createDecisionAction(prev, formData)`: `const profile = await getCurrentProfile(); if (!profile) return { error:"Sem permissão." };` ler campos (`weekStart`, `branchId` — string vazia → null, `decision`, `responsibleUserId` — vazio→null, `nextStep`—vazio→null, `dueDate`—vazio→null); `const supabase = await createServerSupabase(); const r = await createDecision(supabase, {...});` `revalidatePath("/governanca")`; retornar `r.ok ? {ok:true} : {error:r.error}`.
  - `updateDecisionAction(prev, formData)`: idem lendo `id` + campos + `status`; chama `updateDecision`.
- [ ] **Step 2: `decision-dialog.tsx`** (client) — mirror `advisors/advisor-dialog.tsx`: Radix Dialog, `useActionState`, `useFormStatus`. Props: `{ mode: "create" | "edit"; weekStart: string; branches: { id:string; name:string }[]; people: { id:string; name:string }[]; decision?: DecisionRecord }`. Campos: decisão (textarea `name="decision"`), praça (`<select name="branchId">` com opção "Consolidada"=`""`), responsável (`<select name="responsibleUserId">` com "—"=`""` + people), próximo passo (`name="nextStep"`), prazo (`<input type="date" name="dueDate">`), e no modo edit um `<select name="status">` (Aberta/Concluída/Cancelada) + hidden `id`. Hidden `weekStart`. Trigger: botão "Nova decisão" (create) ou "Editar" (edit). LEI VISUAL (SELECT_CLASS, var(--...)).
- [ ] **Step 3: `page.tsx`** — após o painel do one-pager, carregar decisões da semana: `supabase.from("governance_decisions").select("id,week_start,branch_id,decision,responsible_user_id,next_step,due_date,status, branches(name), responsible:profiles!governance_decisions_responsible_user_id_fkey(name)").eq("week_start", week).order("created_at")`; `.error` → `EmptyState`. Carregar `branches` (id,name) e `people` (profiles id,name via `.from("profiles").select("id,name")`) para o diálogo. Renderizar `Panel "Decisões da semana"` com (se `canManage`) `<DecisionDialog mode="create" .../>` nas actions, e `DataTable`: Decisão, Praça (`branches?.name ?? "Consolidada"`), Responsável (`responsible?.name ?? "—"`), Próximo passo (`next_step ?? "—"`), Prazo (`due_date ? formatDateBR : "—"`), Status (`Chip`: open→neutral "Aberta"/done→success "Concluída"/canceled→warning "Cancelada"), e (se `canManage`) uma coluna com `<DecisionDialog mode="edit" decision={row} .../>`. Ler relação `branches`/`responsible` defensivamente (array|obj). `emptyMessage="Nenhuma decisão registrada"`. `canManage = profile?.role === "admin" || profile?.role === "direction"`.
- [ ] **Step 4: `print/page.tsx`** — após a tabela de números, se houver decisões (mesma leitura por `week`), renderizar uma seção "Decisões da semana" (tabela simples: Decisão, Praça, Responsável, Próximo passo, Prazo, Status) com o mesmo estilo flat do print (var(--...)); sem decisões → omitir a seção (não afeta o guard de PrintTrigger, que continua ligado à existência de weekly_reports).
- [ ] **Step 5: Verificar** `rtk proxy npm run typecheck` + `rtk proxy npm run build` + `rtk proxy npx vitest run`. **Step 6: Commit** `feat(governanca): painel de decisões (CRUD) na tela e no print`.

---

### Task 4: Render do email (`renderWeeklyDigestEmail`, puro, inline)

**Files:**
- Create: `lib/email/weekly-digest-html.ts`
- Test: `tests/email/weekly-digest-html.test.ts`

**Interfaces:**
- Produces:
  - `type DigestRow = { branchName: string; weeklyTarget: number; realizedAmount: number; achievementPercentage: number | null; openPipeline: number; trafficLightStatus: "green" | "yellow" | "red" }`.
  - `type DigestDecision = { decision: string; branchName: string | null; responsibleName: string | null; nextStep: string | null; dueDate: string | null; status: string }`.
  - `renderWeeklyDigestEmail(input: { week: string; weekEnd: string; rows: DigestRow[]; decisions: DigestDecision[] }): { subject: string; html: string }`.

- [ ] **Step 1: Teste falho `tests/email/weekly-digest-html.test.ts`**:

```ts
import { describe, it, expect } from "vitest";
import { renderWeeklyDigestEmail } from "@/lib/email/weekly-digest-html";

const base = {
  week: "2026-07-13",
  weekEnd: "2026-07-19",
  rows: [
    { branchName: "Curitiba", weeklyTarget: 225806.45, realizedAmount: 0, achievementPercentage: 2.4474, openPipeline: 0, trafficLightStatus: "yellow" as const },
  ],
  decisions: [
    { decision: "Contratar assessor", branchName: "Curitiba", responsibleName: "Ana", nextStep: "Abrir vaga", dueDate: "2026-07-20", status: "open" },
  ],
};

describe("renderWeeklyDigestEmail", () => {
  it("subject traz a data da semana em pt-BR", () => {
    expect(renderWeeklyDigestEmail(base).subject).toContain("13/07/2026");
  });
  it("html contém praça, valor BRL e rótulo de semáforo", () => {
    const { html } = renderWeeklyDigestEmail(base);
    expect(html).toContain("Curitiba");
    expect(html).toMatch(/225\.806,45/);
    expect(html).toContain("Atenção"); // yellow
  });
  it("html contém a seção de decisões", () => {
    const { html } = renderWeeklyDigestEmail(base);
    expect(html).toContain("Decisões da semana");
    expect(html).toContain("Contratar assessor");
    expect(html).toContain("Ana");
  });
  it("sem decisões ainda renderiza a tabela de números", () => {
    const { html } = renderWeeklyDigestEmail({ ...base, decisions: [] });
    expect(html).toContain("Curitiba");
    expect(html).not.toContain("undefined");
  });
  it("achievement null vira travessão", () => {
    const { html } = renderWeeklyDigestEmail({ ...base, rows: [{ ...base.rows[0], achievementPercentage: null }] });
    expect(html).toContain("—");
  });
});
```

Run: `rtk proxy npx vitest run tests/email/weekly-digest-html.test.ts` → FAIL.

- [ ] **Step 2: Implementar `lib/email/weekly-digest-html.ts`** — função pura, HTML **table-based com estilos inline** (hex literal — exceção da LEI VISUAL). Requisitos:
  - `currency = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})`; `percent = new Intl.NumberFormat("pt-BR",{style:"percent",minimumFractionDigits:2,maximumFractionDigits:2})`.
  - `formatDateBR` de `@/lib/format` para `week`/`weekEnd`/`dueDate` (string-safe).
  - `SEMAFORO_LABEL = { green:"No ritmo", yellow:"Atenção", red:"Crítico" }`, cor `{ green:"#2e7d32", yellow:"#b8860b", red:"#c0392b" }`.
  - `subject = "Resumo Semanal — Grupo RTX (semana de " + formatDateBR(week) + ")"`.
  - `html`: `<div>` raiz com `font-family` sans, `color:#1b1b1b`, `max-width:720px`. Cabeçalho com faixa `#f7f7f7`, título "Grupo RTX — Resumo Semanal" e `Semana de {formatDateBR(week)} a {formatDateBR(weekEnd)}`. Tabela de números (`border:1px solid #e5e5e5`, cabeçalho `#f7f7f7`): Praça, Meta semana, Realizado, Ating. mês (null→"—"), Pipeline aberto, Semáforo (texto colorido). Seção "Decisões da semana" com tabela (Decisão, Praça=`branchName ?? "Consolidada"`, Responsável=`responsibleName ?? "—"`, Próximo passo=`nextStep ?? "—"`, Prazo=`dueDate ? formatDateBR : "—"`, Status=label pt-BR) — **omitir a seção inteira quando `decisions.length===0`** (mas a de números sempre aparece). Escapar texto de usuário (`decision`, nomes) com um helper `esc()` que troca `& < > "`.
  - Acento `#3780B7` para o título/links. Nada de `var(--...)` aqui (é email).

Run: `rtk proxy npx vitest run tests/email/weekly-digest-html.test.ts` → PASS. **Step 3: Commit** `feat(email): render do digest semanal (HTML inline)`.

---

### Task 5: Sender Resend gated por env (`getEmailSender`)

**Files:**
- Create: `lib/email/resend.ts`
- Test: `tests/email/resend.test.ts`
- Modify: `package.json` (dep `resend`), `.env.local` (documentar as vars, comentadas)

**Interfaces:**
- Produces:
  - `type EmailSender = { send(msg: { to: string[]; subject: string; html: string }): Promise<{ ok: true } | { error: string }> }`.
  - `getEmailSender(): EmailSender | null`.

- [ ] **Step 1: Instalar dep** `rtk proxy npm install resend`.
- [ ] **Step 2: Teste falho `tests/email/resend.test.ts`**:

```ts
import { describe, it, expect, afterEach } from "vitest";
import { getEmailSender } from "@/lib/email/resend";

const KEY = process.env.RESEND_API_KEY;
const FROM = process.env.RESEND_FROM;
afterEach(() => {
  if (KEY === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = KEY;
  if (FROM === undefined) delete process.env.RESEND_FROM; else process.env.RESEND_FROM = FROM;
});

describe("getEmailSender", () => {
  it("retorna null sem RESEND_API_KEY", () => {
    delete process.env.RESEND_API_KEY;
    process.env.RESEND_FROM = "Grupo RTX <x@y.com>";
    expect(getEmailSender()).toBeNull();
  });
  it("retorna null sem RESEND_FROM", () => {
    process.env.RESEND_API_KEY = "re_test";
    delete process.env.RESEND_FROM;
    expect(getEmailSender()).toBeNull();
  });
  it("retorna um sender com send() quando ambas presentes", () => {
    process.env.RESEND_API_KEY = "re_test";
    process.env.RESEND_FROM = "Grupo RTX <x@y.com>";
    const sender = getEmailSender();
    expect(sender).not.toBeNull();
    expect(typeof sender!.send).toBe("function");
  });
});
```

Run: `rtk proxy npx vitest run tests/email/resend.test.ts` → FAIL.

- [ ] **Step 3: Implementar `lib/email/resend.ts`**:

```ts
import { Resend } from "resend";

export type EmailSender = {
  send(msg: { to: string[]; subject: string; html: string }): Promise<{ ok: true } | { error: string }>;
};

/** null quando o envio não está configurado (sem RESEND_API_KEY/RESEND_FROM). */
export function getEmailSender(): EmailSender | null {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (!apiKey || !from) return null;
  const resend = new Resend(apiKey);
  return {
    async send({ to, subject, html }) {
      try {
        const { error } = await resend.emails.send({ from, to, subject, html });
        if (error) {
          console.error("resend send falhou:", error.message);
          return { error: "Falha ao enviar o email." };
        }
        return { ok: true };
      } catch (err) {
        console.error("resend send exceção:", err);
        return { error: "Falha ao enviar o email." };
      }
    },
  };
}
```

Run: `rtk proxy npx vitest run tests/email/resend.test.ts` → PASS. `rtk proxy npm run typecheck`.

- [ ] **Step 4: Documentar env** — em `.env.local` adicionar (comentado) `# RESEND_API_KEY=` e `# RESEND_FROM="Grupo RTX <governanca@grupo-rtxholding.com>"` com nota "setar no Vercel para ativar o envio do digest".
- [ ] **Step 5: Commit** `feat(email): sender Resend gated por env (getEmailSender)`.

---

### Task 6: Serviço de envio + ação + botão

**Files:**
- Create: `lib/data/weekly-digest.ts`
- Test: `tests/data/weekly-digest.test.ts`
- Modify: `app/(dashboard)/governanca/actions.ts` (add `sendDigestAction`)
- Create: `app/(dashboard)/governanca/send-digest-form.tsx` (client)
- Modify: `app/(dashboard)/governanca/page.tsx` (botão "Enviar digest à diretoria")

**Interfaces:**
- Consumes: `renderWeeklyDigestEmail` (Task 4), `EmailSender`/`getEmailSender` (Task 5), `logAudit`.
- Produces: `sendWeeklyDigest(input: { supabase: SupabaseClient<Database>; sender: EmailSender; week: string; weekEnd: string; actorId: string | null }): Promise<{ ok: true; recipients: number } | { error: string }>`.

- [ ] **Step 1: Teste falho `tests/data/weekly-digest.test.ts`** (DB + sender fake): seed praça + admin + diretoria (com emails) + 1 `weekly_reports` na semana + 1 decisão. Sender fake: `const sent: any[] = []; const fake = { async send(msg){ sent.push(msg); return { ok:true as const }; } };`. Usar um SupabaseClient admin autenticado (harness de stage-probabilities). Casos:
  - com one-pager + destinatários → `{ ok, recipients }` (>=1); `sent[0].to` inclui os emails de admin+diretoria; `sent[0].subject` contém a data; `sent[0].html` contém a praça; `audit_logs` com action 'email'.
  - semana sem `weekly_reports` → `{ error }` (contém "Gere" ou "one-pager"); `sent` vazio.
  - (opcional) sem destinatários ativos → `{ error }`.

- [ ] **Step 2: Rodar** → FAIL. **Step 3: Implementar `lib/data/weekly-digest.ts`**:
  - Carregar `weekly_reports` da semana: `.select("branch_id, weekly_target, realized_amount, achievement_percentage, open_pipeline, traffic_light_status, branches(name)").eq("week_start", week)`. `.error` → `{ error:"Falha ao carregar o one-pager." }`; vazio → `{ error:"Sem one-pager para esta semana. Gere primeiro." }`. Mapear p/ `DigestRow` (`branchName` defensivo; `Number()`).
  - Carregar decisões da semana (join praça/responsável) → `DigestDecision[]` (pode ser vazio).
  - Destinatários: buscar ids dos papéis admin/direction (`roles`), depois `profiles` `role_id in (...)` e `status='active'` → emails; dedup; vazio → `{ error:"Nenhum destinatário (admin/diretoria) ativo." }`.
  - `const { subject, html } = renderWeeklyDigestEmail({ week, weekEnd, rows, decisions });`
  - `const r = await sender.send({ to: recipients, subject, html }); if ("error" in r) return { error: "Falha ao enviar: " + r.error };`
  - `logAudit(supabase, { resource:"weekly_digest", resourceId:null, action:"email", newValue:{ week, recipients: recipients.length } });`
  - `return { ok:true, recipients: recipients.length };`
- [ ] **Step 4: Rodar** → PASS. `typecheck`.
- [ ] **Step 5: `sendDigestAction`** em `actions.ts`: `requireRole(["admin","direction"])` (UNAUTHORIZED → `{error:"Sem permissão."}`); ler `weekStart`, validar segunda via `isoWeekRange` (senão `{error:"Semana inválida."}`), derivar `weekEnd`; `const sender = getEmailSender(); if (!sender) return { error:"Email não configurado (defina RESEND_API_KEY e RESEND_FROM)." };`; `const supabase = await createServerSupabase(); const r = await sendWeeklyDigest({ supabase, sender, week: weekStart, weekEnd, actorId });` `revalidatePath("/governanca")`; retornar `r.ok ? { ok:true, recipients:r.recipients } : { error:r.error }`. `SendDigestState = { ok?:true; error?:string; recipients?:number }`.
- [ ] **Step 6: `send-digest-form.tsx`** (client) — mirror `generate-week-form.tsx`: `useActionState(sendDigestAction, {})`, hidden `weekStart` (prop `week`), `SubmitButton` ("Enviando…"/"Enviar digest à diretoria"), mostra `state.error` (--danger) ou `state.ok` "Enviado para {recipients} destinatários" (--text-secondary). Render só quando `canManage` (prop).
- [ ] **Step 7: `page.tsx`** — no painel do one-pager (junto do link "Imprimir digest"), renderizar `<SendDigestForm week={week} canManage={canManage} />`.
- [ ] **Step 8: Verificar** `typecheck` + `build` + `vitest run`. **Step 9: Commit** `feat(governanca): envio do digest por email (serviço + ação + botão)`.

---

### Task 7: Gate final M5.3

- [ ] **Step 1:** `rtk proxy npx supabase db reset` (0001..0012 + seed) — confirmar 0012 aplicada.
- [ ] **Step 2:** `rtk proxy npx vitest run` → suíte verde (se falha transitória de conexão pós-reset no `afterAll`, reexecutar uma vez).
- [ ] **Step 3:** `rtk proxy npm run typecheck` + `rtk proxy npm run build` limpos (rotas `/governanca`, `/governanca/print`).
- [ ] **Step 4: E2E browser real** (seed admin `admin@rtx.local`/`Admin@12345`; praça "Curitiba" + meta do mês + one-pager gerado da semana; ver gate M5.2): login admin → `/governanca` → gerar one-pager da semana → **Nova decisão** (praça Curitiba, responsável, próximo passo, prazo) → conferir a decisão na tabela + no `/governanca/print?week=...` → **Editar** a decisão para status Concluída → conferir Chip. Clicar **"Enviar digest à diretoria"** SEM env de Resend → conferir mensagem "Email não configurado (defina RESEND_API_KEY e RESEND_FROM)." (comportamento gated). Verificar RLS: um executivo (`exec@rtx.local`) vê a decisão da sua praça + consolidadas em `/governanca`, **sem** "Nova decisão"/"Editar" e **sem** botão de enviar. Screenshots: `m5-3-decisoes.png`, `m5-3-digest-gated.png`.
  - (Opcional, se o Kaio fornecer credenciais reais de Resend + domínio: setar `RESEND_API_KEY`/`RESEND_FROM` no `.env.local` local e disparar um envio de teste para o próprio email, confirmando recebimento.)
- [ ] **Step 5: Review final** — `scripts/review-package <base> HEAD`; revisão inline opus cobrindo: RLS de decisões (praça + consolidada + escrita liderança); data-layer RLS-delegado (zero-linhas = negado) + audit; render de email puro/escapado (sem XSS via `esc()`); sender gated (null sem env) e chave nunca logada; `sendWeeklyDigest` monta destinatários corretos + audita; envio após `requireRole`; `.error`/`Number()`/datas-por-string; LEI VISUAL nas telas/print e exceção documentada só no email. Fix wave se necessário.
- [ ] **Step 6: Merge + deploy** — `finishing-a-development-branch`: ff `feat/m5-3-governanca` → `main` + push. Aplicar **0012 no REMOTO** via pooler psql (`create table governance_decisions` + índices + grant + RLS — conferir policies). **Setar (se fornecidas) `RESEND_API_KEY`/`RESEND_FROM` no Vercel** (env de produção) — senão o envio fica gated em produção também (comportamento correto). Smoke prod: `/governanca` → 307; `/governanca/print` → 307.
- [ ] **Step 7:** Atualizar ledger `.superpowers/sdd/progress.md` e memória: **M5.3 COMPLETO**. Registrar que o envio real depende de `RESEND_API_KEY`/`RESEND_FROM` no Vercel.

---

## Self-Review (feita)

**1. Spec coverage:** governance_decisions+RLS (Task 1) ✓; data layer RLS-delegado (Task 2) ✓; UI CRUD + decisões no print (Task 3) ✓; render de email inline+escape (Task 4) ✓; sender Resend gated (Task 5) ✓; serviço de envio + destinatários + ação + botão + audit (Task 6) ✓; decisões no email (Task 4 render + Task 6 passa `decisions`) ✓; migration remota + env doc + smoke (Task 7) ✓; envio gated sem credenciais (Tasks 5/6, E2E Task 7) ✓.
**2. Placeholders:** migration, sender e testes com código completo; data layer/serviço/UI especificados por contrato/campos/SQL concretos; nenhum "TODO/etc".
**3. Type consistency:** `DigestRow`/`DigestDecision`/`EmailSender` idênticos entre Tasks 4/5/6; `createDecision`/`updateDecision` idem Tasks 2/3; `sendWeeklyDigest({supabase,sender,week,weekEnd,actorId})` idem Tasks 6/7; `getEmailSender()` idem 5/6.

## Riscos / decisões de execução

- **Nome da FK de responsável no join** (`profiles!governance_decisions_responsible_user_id_fkey`): confirmar o nome exato gerado pelo Postgres após 0012 (Task 3/6); se divergir, usar o nome real do `gen types`/`\d`.
- **gen types** após 0012; se poluir o arquivo, typecheck/gate detecta.
- **Envio real**: depende de credenciais do Kaio; sem elas o gate valida só o caminho "não configurado" + o serviço com sender fake. Documentar as vars no Vercel.
- **XSS no email**: texto de decisão/nome é de usuário → `esc()` obrigatório no render (Task 4).
