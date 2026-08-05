# M9 — Automação da Governança Semanal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Disparar automaticamente, toda segunda-feira, a geração do one-pager semanal e o envio do digest — hoje ambos só por botão manual.

**Architecture:** Toda a lógica num orquestrador testável (`lib/data/weekly-governance-run.ts`) que reusa `generateWeeklyReports` e `sendWeeklyDigest` sem alterá-los; um route handler fino protegido por `CRON_SECRET` (comparação em tempo constante) o invoca; `vercel.json` agenda. **Sem migration.**

**Tech Stack:** Next.js 16 App Router (route handler), `postgres` (driver), Supabase service-role client, Vitest. Gerenciador: **pnpm**.

**Spec:** `docs/specs/2026-08-05-m9-automacao-governanca.md`

## Global Constraints

- **Segurança:** o segredo é comparado em **tempo constante** e **nunca logado**. `getDb()` e o client admin só são construídos DEPOIS da checagem do segredo. Sem `CRON_SECRET` a rota devolve 503 em vez de executar aberta.
- **Auditoria:** toda execução que muta algo grava `audit_logs` com `trigger: "cron"`. `sendWeeklyDigest` NÃO é alterado.
- **Datas:** nunca `new Date(stringDeData)`; a semana se deriva por constructor numérico + `isoWeekRange`.
- Toda coluna numérica com `Number()`; todo `.error` checado.
- Nenhuma dependência nova no `package.json`. Projeto é **pnpm**.
- Falha do envio de email não derruba a execução — o one-pager já foi gerado.

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `lib/data/weekly-governance-run.ts` | **novo** — orquestrador: semana encerrada → gera one-pager → envia digest (ou pula) → audita |
| `tests/data/weekly-governance-run.test.ts` | **novo** — DB real + sender fake |
| `app/api/cron/weekly-governance/route.ts` | **novo** — guard do segredo + montagem das dependências |
| `vercel.json` | **novo** — agendamento semanal |

---

### Task 1: Orquestrador `runWeeklyGovernance`

**Files:**
- Create: `lib/data/weekly-governance-run.ts`
- Create: `tests/data/weekly-governance-run.test.ts`

**Interfaces:**
- Consumes: `generateWeeklyReports(db, {weekStart, weekEnd, actorId})` → `{generated}` (de `@/lib/data/weekly-reports`); `sendWeeklyDigest({supabase, sender, week, weekEnd, actorId})` → `{ok, recipients} | {error}` (de `@/lib/data/weekly-digest`); `isoWeekRange(ref)` → `{weekStart, weekEnd}` (de `@/lib/formulas/weekly`); `EmailSender` (de `@/lib/email/resend`).
- Produces, consumido pela Task 2: `runWeeklyGovernance(deps: GovernanceRunDeps): Promise<GovernanceRunResult>` com os tipos `GovernanceRunDeps = { db, supabase, sender, now }` e `GovernanceRunResult = { weekStart, weekEnd, generated, digest, recipients, error? }`.

- [ ] **Step 1: Escrever o teste que falha**

Criar `tests/data/weekly-governance-run.test.ts`. Siga o padrão de `tests/data/weekly-digest.test.ts` (que já usa um sender fake) e de `tests/data/weekly-reports.test.ts` (que usa o DB real).

```ts
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { runWeeklyGovernance } from "@/lib/data/weekly-governance-run";
import type { EmailSender } from "@/lib/email/resend";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

// client service-role: o digest precisa ler sem sessão, igual ao cron em produção
const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } },
);

// "agora" fixo numa segunda-feira: a semana encerrada é 2026-07-20..2026-07-26
const NOW = new Date(2026, 6, 27, 8, 0, 0); // 27/07/2026, segunda
const PREV_WEEK_START = "2026-07-20";
const PREV_WEEK_END = "2026-07-26";

function fakeSender(behavior: "ok" | "fail"): EmailSender {
  return {
    async send() {
      return behavior === "ok" ? { ok: true } : { error: "SMTP caiu" };
    },
  };
}

let branchId: string, adminUserId: string;

beforeAll(async () => {
  const [u] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'cron-admin@rtx.test') returning id`;
  adminUserId = u.id;
  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  await sql`insert into public.profiles (id, name, email, role_id, status)
            values (${adminUserId},'Cron Admin','cron-admin@rtx.test',${adminRole.id},'active')`;

  const [b] = await sql`insert into public.branches (name, tier, status) values ('Cron Praça','A','active') returning id`;
  branchId = b.id;
  await sql`insert into public.goals (branch_id, period_type, period_start, target_amount)
            values (${branchId}, 'month', '2026-07-01', 1000000)`;
});

beforeEach(async () => {
  await sql`delete from public.weekly_reports where branch_id = ${branchId}`;
  await sql`delete from public.audit_logs where resource = 'weekly_governance'`;
});

afterAll(async () => {
  await sql`delete from public.weekly_reports where branch_id = ${branchId}`;
  await sql`delete from public.audit_logs where resource = 'weekly_governance'`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from auth.users where email = 'cron-admin@rtx.test'`;
  await sql.end();
});

describe("runWeeklyGovernance", () => {
  it("processa a SEMANA ENCERRADA, não a corrente", async () => {
    const res = await runWeeklyGovernance({ db: sql, supabase, sender: null, now: NOW });
    expect(res.weekStart).toBe(PREV_WEEK_START);
    expect(res.weekEnd).toBe(PREV_WEEK_END);
  });

  it("gera o one-pager e pula o envio quando não há sender", async () => {
    const res = await runWeeklyGovernance({ db: sql, supabase, sender: null, now: NOW });
    expect(res.generated).toBeGreaterThan(0);
    expect(res.digest).toBe("skipped_no_email");
    expect(res.recipients).toBe(0);

    const rows = await sql`
      select id from public.weekly_reports
      where branch_id = ${branchId} and week_start = ${PREV_WEEK_START}`;
    expect(rows.length).toBe(1);
  });

  it("envia o digest quando há sender", async () => {
    const res = await runWeeklyGovernance({
      db: sql, supabase, sender: fakeSender("ok"), now: NOW,
    });
    expect(res.digest).toBe("sent");
    expect(res.recipients).toBeGreaterThan(0);
  });

  it("falha de envio NÃO derruba a execução — o one-pager permanece", async () => {
    const res = await runWeeklyGovernance({
      db: sql, supabase, sender: fakeSender("fail"), now: NOW,
    });
    expect(res.digest).toBe("failed");
    expect(res.error).toBeTruthy();
    expect(res.generated).toBeGreaterThan(0);

    const rows = await sql`
      select id from public.weekly_reports
      where branch_id = ${branchId} and week_start = ${PREV_WEEK_START}`;
    expect(rows.length).toBe(1);
  });

  it("audita com trigger cron", async () => {
    await runWeeklyGovernance({ db: sql, supabase, sender: null, now: NOW });
    const rows = await sql`
      select action, new_value, user_id from public.audit_logs
      where resource = 'weekly_governance' order by created_at desc limit 1`;
    expect(rows.length).toBe(1);
    expect(rows[0].action).toBe("cron");
    expect(rows[0].user_id).toBeNull();
    expect(rows[0].new_value.trigger).toBe("cron");
    expect(rows[0].new_value.week_start).toBe(PREV_WEEK_START);
  });

  it("reexecutar a mesma semana é idempotente", async () => {
    await runWeeklyGovernance({ db: sql, supabase, sender: null, now: NOW });
    await runWeeklyGovernance({ db: sql, supabase, sender: null, now: NOW });
    const rows = await sql`
      select id from public.weekly_reports
      where branch_id = ${branchId} and week_start = ${PREV_WEEK_START}`;
    expect(rows.length).toBe(1);
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `pnpm test tests/data/weekly-governance-run.test.ts`
Expected: FAIL — `Cannot find module '@/lib/data/weekly-governance-run'`.

- [ ] **Step 3: Implementar o orquestrador**

Criar `lib/data/weekly-governance-run.ts`:

```ts
import type { Sql } from "postgres";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type { EmailSender } from "@/lib/email/resend";
import { isoWeekRange } from "@/lib/formulas/weekly";
import { generateWeeklyReports } from "@/lib/data/weekly-reports";
import { sendWeeklyDigest } from "@/lib/data/weekly-digest";

export type GovernanceRunDeps = {
  db: Sql;
  supabase: SupabaseClient<Database>;
  sender: EmailSender | null;
  now: Date;
};

export type GovernanceRunResult = {
  weekStart: string;
  weekEnd: string;
  generated: number;
  digest: "sent" | "skipped_no_email" | "failed";
  recipients: number;
  error?: string;
};

/**
 * Execução automática da governança semanal. Roda na segunda de manhã e
 * processa a SEMANA QUE ACABOU — por isso a referência é "agora menos 7
 * dias" (construída por constructor numérico, nunca `new Date(string)`).
 *
 * Reusa `generateWeeklyReports` e `sendWeeklyDigest` sem alterá-los. A
 * auditoria é gravada AQUI, via `db` (caminho privilegiado), porque o
 * `logAudit` interno do digest depende de `supabase.auth.getUser()` e
 * retornaria cedo num contexto sem sessão — o envio automático ficaria sem
 * registro. `user_id` nulo = sistema; `trigger: "cron"` distingue do botão.
 */
export async function runWeeklyGovernance(
  deps: GovernanceRunDeps,
): Promise<GovernanceRunResult> {
  const { db, supabase, sender, now } = deps;

  const ref = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
  const { weekStart, weekEnd } = isoWeekRange(ref);

  const { generated } = await generateWeeklyReports(db, {
    weekStart,
    weekEnd,
    actorId: null,
  });

  let digest: GovernanceRunResult["digest"] = "skipped_no_email";
  let recipients = 0;
  let error: string | undefined;

  if (sender) {
    const sent = await sendWeeklyDigest({
      supabase,
      sender,
      week: weekStart,
      weekEnd,
      actorId: null,
    });
    if ("error" in sent) {
      digest = "failed";
      error = sent.error;
    } else {
      digest = "sent";
      recipients = sent.recipients;
    }
  }

  await db`
    insert into public.audit_logs (user_id, resource, resource_id, action, new_value)
    values (
      null, 'weekly_governance', null, 'cron',
      ${db.json({
        trigger: "cron",
        week_start: weekStart,
        week_end: weekEnd,
        generated,
        digest,
        recipients,
        ...(error ? { error } : {}),
      })}
    )`;

  return { weekStart, weekEnd, generated, digest, recipients, ...(error ? { error } : {}) };
}
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

Run: `pnpm test tests/data/weekly-governance-run.test.ts`
Expected: PASS (6 testes).

- [ ] **Step 5: Suíte completa e typecheck**

Run: `pnpm test && pnpm typecheck`
Expected: verde.

- [ ] **Step 6: Commit**

```bash
git add lib/data/weekly-governance-run.ts tests/data/weekly-governance-run.test.ts
git commit -m "feat(governanca): orquestrador da execução semanal automática"
```

---

### Task 2: Route handler protegido + agendamento

**Files:**
- Create: `app/api/cron/weekly-governance/route.ts`
- Create: `vercel.json`

**Interfaces:**
- Consumes: `runWeeklyGovernance` (Task 1); `getDb()` de `@/lib/db`; `createAdminSupabase()` de `@/lib/supabase/admin`; `getEmailSender()` de `@/lib/email/resend`.
- Produces: rota `GET /api/cron/weekly-governance`.

- [ ] **Step 1: Implementar o route handler**

Criar `app/api/cron/weekly-governance/route.ts`:

```ts
import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/lib/db";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getEmailSender } from "@/lib/email/resend";
import { runWeeklyGovernance } from "@/lib/data/weekly-governance-run";

export const dynamic = "force-dynamic";

/** Comparação em tempo constante — evita vazar o segredo por timing. */
function secretMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Execução semanal automática da governança (Vercel Cron, segunda 11:00 UTC).
 * Rotas em `app/api/` NÃO são cobertas pelo layout-guard de `(dashboard)`
 * nem pelo matcher do middleware — por isso o guard é próprio e explícito.
 * O segredo é conferido ANTES de qualquer conexão a banco, mesmo princípio
 * do `requireRole` antes de `getDb()` nas server actions.
 */
export async function GET(request: Request): Promise<Response> {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return Response.json({ error: "Cron não configurado." }, { status: 503 });
  }

  const header = request.headers.get("authorization") ?? "";
  const provided = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!provided || !secretMatches(provided, expected)) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const result = await runWeeklyGovernance({
      db: getDb(),
      supabase: createAdminSupabase(),
      sender: getEmailSender(),
      now: new Date(),
    });
    return Response.json(result, { status: 200 });
  } catch (err) {
    // nunca logar o objeto cru nem o segredo
    console.error("cron weekly-governance falhou:", err instanceof Error ? err.message : "erro");
    return Response.json({ error: "Falha na execução." }, { status: 500 });
  }
}
```

- [ ] **Step 2: Criar o agendamento**

Criar `vercel.json` na raiz:

```json
{
  "crons": [
    {
      "path": "/api/cron/weekly-governance",
      "schedule": "0 11 * * 1"
    }
  ]
}
```

Segunda-feira, 11:00 UTC = 08:00 no horário de Brasília.

- [ ] **Step 3: Verificar typecheck, build e a rota**

Run: `pnpm typecheck && pnpm build`
Expected: limpo; `/api/cron/weekly-governance` aparece na lista de rotas do build.

- [ ] **Step 4: Provar o guard localmente**

Com o dev server rodando (`pnpm dev`):

```bash
# sem CRON_SECRET no ambiente → 503
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/cron/weekly-governance

# com CRON_SECRET setado no .env.local, sem header → 401
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/cron/weekly-governance

# com o header correto → 200 e o JSON do resultado
curl -s -H "Authorization: Bearer <SEGREDO>" http://localhost:3000/api/cron/weekly-governance
```

Registre os três códigos no relatório.

- [ ] **Step 5: Commit**

```bash
git add app/api/cron/weekly-governance/route.ts vercel.json
git commit -m "feat(governanca): cron semanal protegido por secret"
```

---

## Self-Review

**Cobertura da spec:** orquestrador + auditoria própria → Task 1. Route handler com guard, 503/401/200, e `vercel.json` → Task 2. Os 6 critérios de aceitação são cobertos pelas duas tasks mais o gate do controlador (smoke de produção).

**Consistência de tipos:** `GovernanceRunResult.digest` é a união `"sent" | "skipped_no_email" | "failed"` nos dois arquivos; `week` de `sendWeeklyDigest` recebe `weekStart` (a mesma convenção do botão manual em `/governanca`).

**Sem placeholders:** o `<SEGREDO>` do Step 4 da Task 2 é um valor que o implementador escolhe e registra no relatório, não um trecho de código pendente.
