# M8 — Módulo Financeiro Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar `/financial` — visão consolidada de capital e custo do capital para a diretoria (capital captado × AUM × rentabilidade paga aos cotistas × comissões), criando a origem do dado de rentabilidade (lançamento por cotista por competência).

**Architecture:** Migration nova `0013_investor_returns` (1 lançamento por cotista por mês, RLS só liderança). `investors.current_balance` deixa de ser incrementado e passa a ser **recomputado** (`invested_amount + Σ reinvestidas`) — idempotente por construção, sem o risco de dupla contagem do M4. Fórmulas puras em `lib/formulas/financial.ts`, serviço privilegiado transacional em `lib/data/investor-returns.ts`, duas telas (`/financial` consolidado + gráfico SVG dependency-free; `/financial/rentabilidade` lançamento).

**Tech Stack:** Next.js 16 App Router + React 19 + TS 5 + Tailwind 4 + Radix Dialog + Supabase (Postgres + RLS) + `postgres` (driver) + Vitest. Gerenciador: **pnpm**.

**Spec:** `docs/specs/2026-08-05-m8-modulo-financeiro.md`

## Global Constraints

- **LEI VISUAL (inegociável):** UI em pt-BR; `border-radius: 0`; sem sombra, gradiente ou emoji; **exclusivamente `var(--...)`**, nenhum hex literal (inclusive dentro do SVG do gráfico); nenhum badge colorido fora de `Chip`/`SemaforoChip`. Visual proprietário estilo Salesforce/NetSuite.
- **Segurança:** `requireRole([...])` **antes** de qualquer `getDb()`. Escritas RLS-delegadas usam `.select("id")` + checagem de zero-linhas. `logAudit`/insert em `audit_logs` em **toda** mutação. Segredos nunca logados.
- **Datas:** nunca `new Date(stringDeData)`. Validar por regex; construir `Date` por constructor numérico (`new Date(year, monthIndex, day)`).
- **Leituras:** toda coluna numérica passa por `Number()`; todo `.error` de query Supabase é checado e vira `EmptyState` (nunca tela quebrada).
- **Sem dependência nova** no `package.json`. O gráfico é SVG inline.
- **Nomes:** banco em inglês/snake_case; UI em pt-BR.
- Comandos com `rtk proxy` quando forem de leitura pesada; projeto é **pnpm** (`pnpm test`, `pnpm typecheck`, `pnpm build`).

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `supabase/migrations/0013_investor_returns.sql` | tabela `investor_returns` + índices + RLS |
| `lib/supabase/types.ts` | tipos regenerados (inclui `investor_returns`) |
| `lib/formulas/months.ts` | **novo** — helpers de competência/mês extraídos de `/comissoes` (DRY) |
| `lib/formulas/financial.ts` | **novo** — fórmulas puras do módulo (custo, custo/AUM, série 12m) |
| `lib/data/investor-returns.ts` | **novo** — serviço privilegiado: gerar competência, editar linha, recomputar saldos |
| `app/(dashboard)/financial/page.tsx` | consolidado (StatRow, custo do capital, tabela por praça) |
| `app/(dashboard)/financial/aum-chart.tsx` | **novo** — gráfico de barras SVG inline, 12 meses |
| `app/(dashboard)/financial/rentabilidade/page.tsx` | lançamento da competência |
| `app/(dashboard)/financial/rentabilidade/actions.ts` | server actions (gerar/editar) |
| `app/(dashboard)/financial/rentabilidade/generate-form.tsx` | form de geração com taxa base |
| `app/(dashboard)/financial/rentabilidade/return-dialog.tsx` | diálogo Radix de edição de linha |
| `components/dashboard/nav-items.ts` | item "Financeiro" |
| `app/(dashboard)/comissoes/page.tsx` | **modificar** — passa a importar os helpers de mês |
| `tests/db/schema-investor-returns.test.ts` | schema + RLS |
| `tests/formulas/financial.test.ts` | fórmulas puras |
| `tests/data/investor-returns.test.ts` | serviço com DB real |

---

### Task 1: Migration 0013 — `investor_returns` + RLS

**Files:**
- Create: `supabase/migrations/0013_investor_returns.sql`
- Create: `tests/db/schema-investor-returns.test.ts`
- Modify: `lib/supabase/types.ts` (regenerado por CLI)

**Interfaces:**
- Consumes: helper SQL `public.is_direction_or_admin()` (existe em `supabase/migrations/0005_rls.sql:22`).
- Produces: tabela `public.investor_returns` com colunas `id, investor_id, branch_id, competence, amount, disposition, created_at, updated_at`; unique `(investor_id, competence)`; policy `investor_returns_direction_all`. O tipo gerado `Database["public"]["Tables"]["investor_returns"]` é consumido pelas Tasks 3–5.

- [ ] **Step 1: Escrever o teste de schema/RLS que falha**

Criar `tests/db/schema-investor-returns.test.ts`. Segue o padrão exato de `tests/db/schema-governance-decisions.test.ts` (helper `asUser` que roda um bloco com `set local role authenticated` + claim `sub`).

```ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

// helper: roda um bloco como um usuário autenticado (uid) com RLS ativa
async function asUser<T>(uid: string, fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    await tx.unsafe(`set local role authenticated`);
    await tx.unsafe(`set local request.jwt.claims = '${JSON.stringify({ sub: uid, role: "authenticated" })}'`);
    return fn(tx);
  }) as unknown as Promise<T>;
}

let adminId: string, dirUserId: string, execId: string;
let branchA: string, investorA: string;

beforeAll(async () => {
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'ret-admin@rtx.test') returning id`;
  const [du] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'ret-dir@rtx.test') returning id`;
  const [eu] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'ret-exec@rtx.test') returning id`;
  adminId = au.id; dirUserId = du.id; execId = eu.id;

  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  const [dirRole] = await sql`select id from public.roles where name='direction'`;
  const [execRole] = await sql`select id from public.roles where name='executive'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminId},'Ret Admin','ret-admin@rtx.test',${adminRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${dirUserId},'Ret Dir','ret-dir@rtx.test',${dirRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execId},'Ret Exec','ret-exec@rtx.test',${execRole.id})`;

  const [ba] = await sql`insert into public.branches (name, tier) values ('Rentabilidade Praça A','A') returning id`;
  branchA = ba.id;
  await sql`insert into public.executives (branch_id, name, user_id) values (${branchA},'Exec Ret',${execId})`;

  const [inv] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance)
    values (${branchA}, 'Cotista Ret', 100000, 100000) returning id`;
  investorA = inv.id;
});

afterAll(async () => {
  await sql`delete from auth.users where email in ('ret-admin@rtx.test','ret-dir@rtx.test','ret-exec@rtx.test')`;
  await sql`delete from public.branches where name = 'Rentabilidade Praça A'`;
  await sql.end();
});

describe("migration 0013 investor_returns — estrutura", () => {
  it("colunas presentes", async () => {
    const rows = await sql`
      select column_name from information_schema.columns
      where table_schema='public' and table_name='investor_returns'
      order by column_name`;
    const cols = rows.map((r) => r.column_name);
    expect(cols).toEqual(
      expect.arrayContaining([
        "id", "investor_id", "branch_id", "competence",
        "amount", "disposition", "created_at", "updated_at",
      ]),
    );
  });

  it("unique (investor_id, competence) impede dois lançamentos no mesmo mês", async () => {
    await sql`
      insert into public.investor_returns (investor_id, branch_id, competence, amount, disposition)
      values (${investorA}, ${branchA}, '2026-08-01', 1000, 'paid')`;
    await expect(
      sql`insert into public.investor_returns (investor_id, branch_id, competence, amount, disposition)
          values (${investorA}, ${branchA}, '2026-08-01', 2000, 'paid')`,
    ).rejects.toThrow();
    await sql`delete from public.investor_returns where investor_id = ${investorA}`;
  });

  it("CHECK de disposition rejeita valor fora do domínio", async () => {
    await expect(
      sql`insert into public.investor_returns (investor_id, branch_id, competence, amount, disposition)
          values (${investorA}, ${branchA}, '2026-08-01', 1000, 'sacado')`,
    ).rejects.toThrow();
  });

  it("CHECK de amount rejeita valor negativo", async () => {
    await expect(
      sql`insert into public.investor_returns (investor_id, branch_id, competence, amount, disposition)
          values (${investorA}, ${branchA}, '2026-08-01', -1, 'paid')`,
    ).rejects.toThrow();
  });
});

describe("migration 0013 investor_returns — RLS só liderança", () => {
  it("admin insere e lê", async () => {
    const rows = await asUser(adminId, async (tx) => {
      await tx`insert into public.investor_returns (investor_id, branch_id, competence, amount, disposition)
               values (${investorA}, ${branchA}, '2026-07-01', 1500, 'paid')`;
      return tx`select id from public.investor_returns where competence = '2026-07-01'`;
    });
    expect(rows.length).toBe(1);
  });

  it("diretoria lê o lançamento do admin", async () => {
    const rows = await asUser(dirUserId, async (tx) =>
      tx`select id from public.investor_returns where competence = '2026-07-01'`,
    );
    expect(rows.length).toBe(1);
  });

  it("executivo NÃO lê — mesmo sendo o executivo da praça", async () => {
    const rows = await asUser(execId, async (tx) =>
      tx`select id from public.investor_returns where competence = '2026-07-01'`,
    );
    expect(rows.length).toBe(0);
  });

  it("executivo NÃO escreve", async () => {
    await expect(
      asUser(execId, async (tx) =>
        tx`insert into public.investor_returns (investor_id, branch_id, competence, amount, disposition)
           values (${investorA}, ${branchA}, '2026-06-01', 900, 'paid')`,
      ),
    ).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `pnpm test tests/db/schema-investor-returns.test.ts`
Expected: FAIL — `relation "public.investor_returns" does not exist`.

- [ ] **Step 3: Escrever a migration**

Criar `supabase/migrations/0013_investor_returns.sql`:

```sql
-- M8 — Lançamento de rentabilidade por cotista por competência. Aditivo.
create table if not exists public.investor_returns (
  id uuid primary key default gen_random_uuid(),
  investor_id uuid not null references public.investors(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  competence date not null,
  amount numeric(14,2) not null default 0 check (amount >= 0),
  disposition text not null check (disposition in ('paid','reinvested')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1 lançamento por cotista por mês: é o que torna a geração idempotente no banco.
create unique index if not exists investor_returns_investor_competence_uidx
  on public.investor_returns (investor_id, competence);
create index if not exists investor_returns_branch_competence_idx
  on public.investor_returns (branch_id, competence);
create index if not exists investor_returns_competence_idx
  on public.investor_returns (competence desc);

grant select, insert, update, delete on public.investor_returns to authenticated;
alter table public.investor_returns enable row level security;

-- Módulo financeiro é restrito à liderança: executivo não lê nem escreve.
create policy investor_returns_direction_all on public.investor_returns
  for all to authenticated
  using (public.is_direction_or_admin())
  with check (public.is_direction_or_admin());
```

- [ ] **Step 4: Aplicar a migration e regenerar os tipos**

```bash
supabase db reset
supabase gen types typescript --local > lib/supabase/types.ts
```

Conferir que `lib/supabase/types.ts` não ganhou linhas de diagnóstico do CLI no topo (aconteceu no M5.3 Task 1) — o arquivo deve começar direto no `export type Json =`.

- [ ] **Step 5: Rodar o teste e confirmar que passa**

Run: `pnpm test tests/db/schema-investor-returns.test.ts`
Expected: PASS (8 testes).

- [ ] **Step 6: Typecheck e commit**

```bash
pnpm typecheck
git add supabase/migrations/0013_investor_returns.sql tests/db/schema-investor-returns.test.ts lib/supabase/types.ts
git commit -m "feat(db): migration 0013 investor_returns + RLS só liderança"
```

---

### Task 2: Fórmulas puras — `months.ts` e `financial.ts`

**Files:**
- Create: `lib/formulas/months.ts`
- Create: `lib/formulas/financial.ts`
- Create: `tests/formulas/financial.test.ts`
- Modify: `app/(dashboard)/comissoes/page.tsx` (passa a importar os helpers de mês)

**Interfaces:**
- Consumes: nada de tasks anteriores (fórmulas são puras, sem I/O).
- Produces, consumido pelas Tasks 3–5:
  - `MONTH_KEY_RE: RegExp`, `COMPETENCE_RE: RegExp`
  - `currentMonthKey(): string` (`'YYYY-MM'`)
  - `lastTwelveMonths(): { value: string; label: string }[]` (mais recente primeiro)
  - `monthKeyToCompetence(monthKey: string): string` (`'YYYY-MM'` → `'YYYY-MM-01'`)
  - `monthShortLabel(monthKey: string): string` (`'2026-08'` → `'ago'`)
  - `capitalRaised(investors: InvestorAmounts[]): number`
  - `sumAmounts(rows: { amount: number }[]): number`
  - `totalCapitalCost(returnsCost: number, commissionsCost: number): number`
  - `costOverAum(cost: number, aum: number): number | null`
  - `suggestedReturn(balance: number, ratePct: number): number`
  - `monthlySeries(contributions, returns, ref, months?): SeriesPoint[]`
  - tipos `InvestorAmounts`, `SeriesContribution`, `SeriesReturn`, `SeriesPoint`

**Deviação intencional da spec (DRY):** a spec lista `returnsCost` e `commissionsCost` como duas funções; elas teriam corpo idêntico (somar `amount`). Implementar **uma** função `sumAmounts` e usá-la nos dois lugares.

- [ ] **Step 1: Escrever o teste que falha**

Criar `tests/formulas/financial.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import {
  capitalRaised,
  sumAmounts,
  totalCapitalCost,
  costOverAum,
  suggestedReturn,
  monthlySeries,
} from "@/lib/formulas/financial";
import { monthKeyToCompetence, monthShortLabel } from "@/lib/formulas/months";

describe("capitalRaised", () => {
  it("soma invested_amount só dos cotistas ativos", () => {
    expect(
      capitalRaised([
        { investedAmount: 100000, status: "active" },
        { investedAmount: 50000, status: "active" },
        { investedAmount: 999999, status: "redeemed" },
        { investedAmount: 888888, status: "inactive" },
      ]),
    ).toBe(150000);
  });

  it("lista vazia → 0", () => {
    expect(capitalRaised([])).toBe(0);
  });
});

describe("sumAmounts / totalCapitalCost", () => {
  it("soma amounts", () => {
    expect(sumAmounts([{ amount: 10.5 }, { amount: 4.5 }])).toBe(15);
  });

  it("custo total é a soma de rentabilidade e comissões", () => {
    expect(totalCapitalCost(131800, 26300)).toBe(158100);
  });
});

describe("costOverAum", () => {
  it("razão do custo sobre o AUM", () => {
    expect(costOverAum(158100, 13180000)).toBeCloseTo(0.012, 6);
  });

  it("AUM zero → null (não existe base para o percentual)", () => {
    expect(costOverAum(1000, 0)).toBeNull();
  });
});

describe("suggestedReturn", () => {
  it("aplica a taxa percentual sobre o saldo, arredondando a 2 casas", () => {
    expect(suggestedReturn(500000, 1.05)).toBe(5250);
  });

  it("arredonda meio centavo para cima", () => {
    expect(suggestedReturn(333.33, 1)).toBe(3.33);
  });

  it("saldo zero → 0", () => {
    expect(suggestedReturn(0, 1.05)).toBe(0);
  });
});

describe("monthlySeries", () => {
  const contributions = [
    { amount: 100000, contributionDate: "2026-06-10" },
    { amount: 50000, contributionDate: "2026-07-05" },
    { amount: 25000, contributionDate: "2026-08-02" },
  ];
  const returns = [
    { amount: 1000, competence: "2026-07-01", disposition: "reinvested" as const },
    { amount: 500, competence: "2026-07-01", disposition: "paid" as const },
    { amount: 2000, competence: "2026-08-01", disposition: "paid" as const },
  ];
  const ref = new Date(2026, 7, 15); // agosto/2026

  it("devolve sempre 12 pontos, do mais antigo ao mais recente", () => {
    const series = monthlySeries(contributions, returns, ref);
    expect(series.length).toBe(12);
    expect(series[0].monthKey).toBe("2025-09");
    expect(series[11].monthKey).toBe("2026-08");
  });

  it("aumEnd acumula aportes e rentabilidade REINVESTIDA até o fim do mês", () => {
    const series = monthlySeries(contributions, returns, ref);
    const jun = series.find((p) => p.monthKey === "2026-06")!;
    const jul = series.find((p) => p.monthKey === "2026-07")!;
    const ago = series.find((p) => p.monthKey === "2026-08")!;
    expect(jun.aumEnd).toBe(100000);
    expect(jul.aumEnd).toBe(151000); // 150000 de aporte + 1000 reinvestido
    expect(ago.aumEnd).toBe(176000); // 175000 de aporte + 1000 reinvestido
  });

  it("captation é só do mês; cost soma paga + reinvestida do mês", () => {
    const series = monthlySeries(contributions, returns, ref);
    const jul = series.find((p) => p.monthKey === "2026-07")!;
    expect(jul.captation).toBe(50000);
    expect(jul.cost).toBe(1500);
  });

  it("mês sem dado vira ponto zerado (o gráfico não tem buraco)", () => {
    const series = monthlySeries(contributions, returns, ref);
    const out = series.find((p) => p.monthKey === "2025-12")!;
    expect(out).toEqual({ monthKey: "2025-12", aumEnd: 0, captation: 0, cost: 0 });
  });

  it("atravessa a virada de ano corretamente", () => {
    const series = monthlySeries(
      [{ amount: 10000, contributionDate: "2025-12-20" }],
      [],
      new Date(2026, 1, 10), // fevereiro/2026
    );
    expect(series[0].monthKey).toBe("2025-03");
    expect(series[11].monthKey).toBe("2026-02");
    expect(series.find((p) => p.monthKey === "2026-01")!.aumEnd).toBe(10000);
  });
});

describe("helpers de mês", () => {
  it("monthKeyToCompetence normaliza no dia 1", () => {
    expect(monthKeyToCompetence("2026-08")).toBe("2026-08-01");
  });

  it("monthShortLabel devolve o mês abreviado em pt-BR sem ponto", () => {
    expect(monthShortLabel("2026-08")).toBe("ago");
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `pnpm test tests/formulas/financial.test.ts`
Expected: FAIL — `Cannot find module '@/lib/formulas/financial'`.

- [ ] **Step 3: Implementar `lib/formulas/months.ts`**

Este arquivo **move** os helpers que hoje vivem duplicados em `app/(dashboard)/comissoes/page.tsx` (`currentMonthKey`, `lastTwelveMonths`, `MES_RE`) — mesmo comportamento, agora compartilhado.

```ts
/** Chave de mês `YYYY-MM`. */
export const MONTH_KEY_RE = /^\d{4}-\d{2}$/;
/** Competência normalizada no dia 1: `YYYY-MM-01`. */
export const COMPETENCE_RE = /^\d{4}-\d{2}-01$/;

const monthYearFmt = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
const monthShortFmt = new Intl.DateTimeFormat("pt-BR", { month: "short" });

/** Mês corrente `YYYY-MM`, derivado via constructor numérico do Date (nunca de string). */
export function currentMonthKey(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return `${yyyy}-${mm}`;
}

/** Últimos 12 meses (incluindo o corrente), mais recente primeiro. */
export function lastTwelveMonths(): { value: string; label: string }[] {
  const now = new Date();
  const baseYear = now.getFullYear();
  const baseMonthIndex = now.getMonth(); // 0-based

  const months: { value: string; label: string }[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(baseYear, baseMonthIndex - i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    months.push({ value: `${yyyy}-${mm}`, label: monthYearFmt.format(d) });
  }
  return months;
}

/** `'2026-08'` → `'2026-08-01'`. Puro sobre string, sem Date. */
export function monthKeyToCompetence(monthKey: string): string {
  return `${monthKey}-01`;
}

/** `'2026-08'` → `'ago'` (abreviação pt-BR, sem ponto final). */
export function monthShortLabel(monthKey: string): string {
  const y = Number(monthKey.slice(0, 4));
  const m = Number(monthKey.slice(5, 7));
  return monthShortFmt.format(new Date(y, m - 1, 1)).replace(".", "");
}
```

- [ ] **Step 4: Implementar `lib/formulas/financial.ts`**

```ts
export type InvestorAmounts = { investedAmount: number; status: string };
export type SeriesContribution = { amount: number; contributionDate: string /* YYYY-MM-DD */ };
export type SeriesReturn = {
  amount: number;
  competence: string /* YYYY-MM-01 */;
  disposition: "paid" | "reinvested";
};
export type SeriesPoint = {
  monthKey: string /* YYYY-MM */;
  aumEnd: number;
  captation: number;
  cost: number;
};

/** Capital efetivamente integralizado pelos cotistas ativos (não inclui rentabilidade). */
export function capitalRaised(investors: InvestorAmounts[]): number {
  return investors
    .filter((i) => i.status === "active")
    .reduce((sum, i) => sum + i.investedAmount, 0);
}

/** Soma genérica de `amount` — serve para rentabilidade e para comissões. */
export function sumAmounts(rows: { amount: number }[]): number {
  return rows.reduce((sum, r) => sum + r.amount, 0);
}

export function totalCapitalCost(returnsCost: number, commissionsCost: number): number {
  return returnsCost + commissionsCost;
}

/** Razão do custo sobre o AUM. `null` quando não há base (AUM zero). */
export function costOverAum(cost: number, aum: number): number | null {
  return aum > 0 ? cost / aum : null;
}

/**
 * Valor sugerido de rentabilidade para um cotista: saldo × taxa (%).
 * Arredonda a 2 casas com o mesmo critério de `commissionAmount`.
 */
export function suggestedReturn(balance: number, ratePct: number): number {
  return Math.round((balance * ratePct) / 100 * 100) / 100;
}

/** Chave `YYYY-MM` extraída direto da string (nunca `new Date(string)`). */
function monthKeyOf(dateStr: string): string {
  return dateStr.slice(0, 7);
}

/**
 * Série mensal para o gráfico de evolução. `aumEnd` de cada mês é derivado —
 * não há tabela de snapshot: é a soma dos aportes até o fim do mês mais a
 * rentabilidade REINVESTIDA até aquele mês (só a reinvestida capitaliza).
 * A comparação `<=` entre chaves `YYYY-MM` é lexicográfica e correta.
 * Devolve sempre `months` pontos, do mais antigo ao mais recente.
 */
export function monthlySeries(
  contributions: SeriesContribution[],
  returns: SeriesReturn[],
  ref: Date,
  months = 12,
): SeriesPoint[] {
  const baseYear = ref.getFullYear();
  const baseMonthIndex = ref.getMonth();

  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(baseYear, baseMonthIndex - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }

  return keys.map((monthKey) => {
    let aumEnd = 0;
    let captation = 0;
    for (const c of contributions) {
      const k = monthKeyOf(c.contributionDate);
      if (k <= monthKey) aumEnd += c.amount;
      if (k === monthKey) captation += c.amount;
    }
    let cost = 0;
    for (const r of returns) {
      const k = monthKeyOf(r.competence);
      if (k <= monthKey && r.disposition === "reinvested") aumEnd += r.amount;
      if (k === monthKey) cost += r.amount;
    }
    return { monthKey, aumEnd, captation, cost };
  });
}
```

- [ ] **Step 5: Rodar o teste e confirmar que passa**

Run: `pnpm test tests/formulas/financial.test.ts`
Expected: PASS (14 testes).

- [ ] **Step 6: Trocar os helpers duplicados em `/comissoes` pelos compartilhados**

Em `app/(dashboard)/comissoes/page.tsx`:
1. **apagar** as funções locais `currentMonthKey()` e `lastTwelveMonths()` e a constante `const MES_RE = /^\d{4}-\d{2}$/;` (com os comentários que as acompanham);
2. **apagar** a linha `const formatter = new Intl.DateTimeFormat(...)` que existia só dentro de `lastTwelveMonths`;
3. adicionar o import:

```ts
import { currentMonthKey, lastTwelveMonths, MONTH_KEY_RE } from "@/lib/formulas/months";
```

4. substituir os usos de `MES_RE` por `MONTH_KEY_RE` no corpo do componente.

Nenhuma mudança de comportamento — só remoção de duplicação.

- [ ] **Step 7: Rodar a suíte inteira, typecheck e build**

Run: `pnpm test && pnpm typecheck && pnpm build`
Expected: tudo verde; `/comissoes` continua registrada e sem regressão.

- [ ] **Step 8: Commit**

```bash
git add lib/formulas/months.ts lib/formulas/financial.ts tests/formulas/financial.test.ts "app/(dashboard)/comissoes/page.tsx"
git commit -m "feat(formulas): fórmulas financeiras + helpers de mês compartilhados"
```

---

### Task 3: Serviço `lib/data/investor-returns.ts`

**Files:**
- Create: `lib/data/investor-returns.ts`
- Create: `tests/data/investor-returns.test.ts`

**Interfaces:**
- Consumes: `suggestedReturn`, `COMPETENCE_RE` (Task 2); tabela `investor_returns` (Task 1); `getDb()` de `@/lib/db`.
- Produces, consumido pela Task 5:
  - `generateCompetenceReturns(db: Sql, input: { competence: string; branchId?: string | null; baseRatePct: number; actorId: string | null }): Promise<{ created: number; skipped: number }>`
  - `updateInvestorReturn(db: Sql, input: { id: string; amount: number; disposition: "paid" | "reinvested"; actorId: string | null }): Promise<{ ok: true } | { error: string }>`

**Regra central:** `current_balance` **nunca** é incrementado. Após qualquer escrita, é recomputado como `invested_amount + Σ(reinvestidas)`. É o que torna a operação idempotente e reversível — sem isso, o defeito do M4 (dupla contagem ao regerar) reaparece.

- [ ] **Step 1: Escrever o teste que falha**

Criar `tests/data/investor-returns.test.ts`, no padrão de `tests/data/commissions.test.ts` (conecta no DB de teste com o driver `postgres`):

```ts
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import postgres from "postgres";
import {
  generateCompetenceReturns,
  updateInvestorReturn,
} from "@/lib/data/investor-returns";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });

let branchId: string, investorA: string, investorB: string, actorId: string;

beforeAll(async () => {
  const [u] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'ir-admin@rtx.test') returning id`;
  actorId = u.id;
  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${actorId},'IR Admin','ir-admin@rtx.test',${adminRole.id})`;

  const [b] = await sql`insert into public.branches (name, tier) values ('Rent Serviço Praça','A') returning id`;
  branchId = b.id;
});

beforeEach(async () => {
  await sql`delete from public.investor_returns where branch_id = ${branchId}`;
  await sql`delete from public.investors where branch_id = ${branchId}`;
  const [a] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Cotista A', 100000, 100000, 'active') returning id`;
  const [bb] = await sql`
    insert into public.investors (branch_id, full_name, invested_amount, current_balance, status)
    values (${branchId}, 'Cotista B', 200000, 200000, 'active') returning id`;
  investorA = a.id; investorB = bb.id;
});

afterAll(async () => {
  await sql`delete from public.investors where branch_id = ${branchId}`;
  await sql`delete from public.branches where id = ${branchId}`;
  await sql`delete from auth.users where email = 'ir-admin@rtx.test'`;
  await sql.end();
});

async function balanceOf(id: string): Promise<number> {
  const [row] = await sql`select current_balance from public.investors where id = ${id}`;
  return Number(row.current_balance);
}

describe("generateCompetenceReturns", () => {
  it("cria uma linha por cotista ativo, com valor = saldo × taxa", async () => {
    const res = await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    expect(res).toEqual({ created: 2, skipped: 0 });

    const rows = await sql`
      select investor_id, amount, disposition from public.investor_returns
      where competence = '2026-08-01' and branch_id = ${branchId}
      order by amount`;
    expect(rows.length).toBe(2);
    expect(Number(rows[0].amount)).toBe(1000);
    expect(Number(rows[1].amount)).toBe(2000);
    expect(rows[0].disposition).toBe("paid");
  });

  it("REGERAR não duplica nem sobrescreve o que foi editado", async () => {
    await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    const [row] = await sql`
      select id from public.investor_returns
      where investor_id = ${investorA} and competence = '2026-08-01'`;
    await updateInvestorReturn(sql, {
      id: row.id, amount: 4242, disposition: "paid", actorId,
    });

    const res = await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    expect(res).toEqual({ created: 0, skipped: 2 });

    const rows = await sql`
      select amount from public.investor_returns
      where investor_id = ${investorA} and competence = '2026-08-01'`;
    expect(rows.length).toBe(1);
    expect(Number(rows[0].amount)).toBe(4242);
  });

  it("ignora cotista não-ativo", async () => {
    await sql`update public.investors set status = 'redeemed' where id = ${investorB}`;
    const res = await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    expect(res.created).toBe(1);
  });

  it("rejeita competência fora do formato YYYY-MM-01", async () => {
    await expect(
      generateCompetenceReturns(sql, {
        competence: "2026-08-15", branchId, baseRatePct: 1, actorId,
      }),
    ).rejects.toThrow();
  });

  it("audita a geração com o ator", async () => {
    await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    const rows = await sql`
      select user_id, action from public.audit_logs
      where resource = 'investor_returns' and action = 'generate'
      order by created_at desc limit 1`;
    expect(rows[0].user_id).toBe(actorId);
  });
});

describe("capitalização do saldo", () => {
  it("'paid' NÃO altera o saldo", async () => {
    await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    expect(await balanceOf(investorA)).toBe(100000);
  });

  it("'reinvested' capitaliza o saldo", async () => {
    await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    const [row] = await sql`
      select id from public.investor_returns
      where investor_id = ${investorA} and competence = '2026-08-01'`;
    await updateInvestorReturn(sql, {
      id: row.id, amount: 1000, disposition: "reinvested", actorId,
    });
    expect(await balanceOf(investorA)).toBe(101000);
  });

  it("reinvested → paid REVERTE o saldo (recomputação, não delta)", async () => {
    await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    const [row] = await sql`
      select id from public.investor_returns
      where investor_id = ${investorA} and competence = '2026-08-01'`;
    await updateInvestorReturn(sql, { id: row.id, amount: 1000, disposition: "reinvested", actorId });
    expect(await balanceOf(investorA)).toBe(101000);

    await updateInvestorReturn(sql, { id: row.id, amount: 1000, disposition: "paid", actorId });
    expect(await balanceOf(investorA)).toBe(100000);
  });

  it("editar o valor de uma reinvestida recalcula o saldo sem acumular", async () => {
    await generateCompetenceReturns(sql, {
      competence: "2026-08-01", branchId, baseRatePct: 1, actorId,
    });
    const [row] = await sql`
      select id from public.investor_returns
      where investor_id = ${investorA} and competence = '2026-08-01'`;
    await updateInvestorReturn(sql, { id: row.id, amount: 1000, disposition: "reinvested", actorId });
    await updateInvestorReturn(sql, { id: row.id, amount: 300, disposition: "reinvested", actorId });
    expect(await balanceOf(investorA)).toBe(100300);
  });

  it("id inexistente devolve erro em vez de lançar", async () => {
    const res = await updateInvestorReturn(sql, {
      id: "00000000-0000-0000-0000-000000000000",
      amount: 1, disposition: "paid", actorId,
    });
    expect("error" in res).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `pnpm test tests/data/investor-returns.test.ts`
Expected: FAIL — `Cannot find module '@/lib/data/investor-returns'`.

- [ ] **Step 3: Implementar o serviço**

Criar `lib/data/investor-returns.ts`:

```ts
import type { Sql, TransactionSql } from "postgres";
import { suggestedReturn } from "@/lib/formulas/financial";
import { COMPETENCE_RE } from "@/lib/formulas/months";

export type Disposition = "paid" | "reinvested";

export type GenerateReturnsInput = {
  competence: string; // 'YYYY-MM-01' estrito
  branchId?: string | null;
  baseRatePct: number; // ex.: 1.05 = 1,05% a.m.
  actorId: string | null;
};

export type GenerateReturnsResult = { created: number; skipped: number };

export type UpdateReturnInput = {
  id: string;
  amount: number;
  disposition: Disposition;
  actorId: string | null;
};

/**
 * Recomputa `current_balance` dos cotistas informados a partir da verdade:
 * capital integralizado + rentabilidade REINVESTIDA. É reconciliação, não
 * delta — por isso é idempotente (rodar duas vezes dá o mesmo resultado) e
 * reversível (trocar 'reinvested' por 'paid' devolve o saldo anterior).
 * Incrementar o saldo aqui reintroduziria a dupla contagem corrigida no M4.
 */
async function recomputeInvestorBalances(
  tx: TransactionSql,
  investorIds: string[],
): Promise<void> {
  if (investorIds.length === 0) return;
  await tx`
    update public.investors i
       set current_balance = i.invested_amount + coalesce((
             select sum(r.amount)
             from public.investor_returns r
             where r.investor_id = i.id and r.disposition = 'reinvested'
           ), 0),
           updated_at = now()
     where i.id = any(${investorIds}::uuid[])`;
}

/**
 * Gera a competência: uma linha por cotista ATIVO que ainda não tem
 * lançamento no mês, com valor sugerido = saldo × taxa base e destino
 * 'paid'. NÃO sobrescreve linha existente — preserva o que a diretoria já
 * editou (lição do fechamento de comissões do M4). Caminho privilegiado:
 * chamado só após `requireRole(["admin","direction"])` na camada de ação.
 */
export async function generateCompetenceReturns(
  db: Sql,
  input: GenerateReturnsInput,
): Promise<GenerateReturnsResult> {
  if (!COMPETENCE_RE.test(input.competence)) {
    throw new Error("competence inválida, use o formato YYYY-MM-01");
  }
  if (!Number.isFinite(input.baseRatePct) || input.baseRatePct < 0) {
    throw new Error("baseRatePct inválida");
  }

  return db.begin(async (tx) => {
    const investors = input.branchId
      ? await tx`
          select id, branch_id, current_balance
          from public.investors
          where status = 'active' and branch_id = ${input.branchId}`
      : await tx`
          select id, branch_id, current_balance
          from public.investors
          where status = 'active'`;

    const existing = await tx`
      select investor_id from public.investor_returns
      where competence = ${input.competence}`;
    const already = new Set(existing.map((r) => r.investor_id as string));

    let created = 0;
    let skipped = 0;
    for (const inv of investors) {
      if (already.has(inv.id)) {
        skipped += 1;
        continue;
      }
      const amount = suggestedReturn(Number(inv.current_balance), input.baseRatePct);
      await tx`
        insert into public.investor_returns
          (investor_id, branch_id, competence, amount, disposition)
        values
          (${inv.id}, ${inv.branch_id}, ${input.competence}, ${amount}, 'paid')`;
      created += 1;
    }

    // Geração cria só 'paid' (não capitaliza), mas recomputamos mesmo assim
    // para manter o invariante caso o saldo tenha divergido por outra via.
    await recomputeInvestorBalances(tx, investors.map((i) => i.id as string));

    await tx`
      insert into public.audit_logs (user_id, resource, resource_id, action, new_value)
      values (
        ${input.actorId}, 'investor_returns', null, 'generate',
        ${tx.json({
          competence: input.competence,
          branch_id: input.branchId ?? null,
          base_rate_pct: input.baseRatePct,
          created,
          skipped,
        })}
      )`;

    return { created, skipped };
  });
}

/**
 * Atualiza um lançamento (valor e/ou destino) e recomputa o saldo do
 * cotista dono, na mesma transação. Caminho privilegiado — a ação chama
 * `requireRole(["admin","direction"])` antes.
 */
export async function updateInvestorReturn(
  db: Sql,
  input: UpdateReturnInput,
): Promise<{ ok: true } | { error: string }> {
  if (!Number.isFinite(input.amount) || input.amount < 0) {
    return { error: "Valor inválido." };
  }
  if (input.disposition !== "paid" && input.disposition !== "reinvested") {
    return { error: "Destino inválido." };
  }

  return db.begin(async (tx) => {
    const rows = await tx`
      update public.investor_returns
         set amount = ${input.amount},
             disposition = ${input.disposition},
             updated_at = now()
       where id = ${input.id}
      returning investor_id`;

    if (rows.length === 0) return { error: "Lançamento não encontrado." };

    const investorId = rows[0].investor_id as string;
    await recomputeInvestorBalances(tx, [investorId]);

    await tx`
      insert into public.audit_logs (user_id, resource, resource_id, action, new_value)
      values (
        ${input.actorId}, 'investor_returns', ${input.id}, 'update',
        ${tx.json({ amount: input.amount, disposition: input.disposition })}
      )`;

    return { ok: true as const };
  });
}
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

Run: `pnpm test tests/data/investor-returns.test.ts`
Expected: PASS (10 testes).

- [ ] **Step 5: Suíte completa e typecheck**

Run: `pnpm test && pnpm typecheck`
Expected: verde.

- [ ] **Step 6: Commit**

```bash
git add lib/data/investor-returns.ts tests/data/investor-returns.test.ts
git commit -m "feat(data): lançamento de rentabilidade com saldo recomputado (idempotente)"
```

---

### Task 4: Tela `/financial` — consolidado + gráfico de 12 meses

**Files:**
- Create: `app/(dashboard)/financial/page.tsx`
- Create: `app/(dashboard)/financial/aum-chart.tsx`
- Modify: `components/dashboard/nav-items.ts`

**Interfaces:**
- Consumes: `capitalRaised`, `sumAmounts`, `totalCapitalCost`, `costOverAum`, `monthlySeries` (Task 2); `currentMonthKey`, `lastTwelveMonths`, `MONTH_KEY_RE`, `monthKeyToCompetence`, `monthShortLabel` (Task 2); `aumTotal`, `monthCaptation` de `@/lib/formulas/crm`; tabela `investor_returns` (Task 1).
- Produces: rota `/financial`; componente `AumChart({ points })` onde `points: { monthKey: string; aumEnd: number }[]`.

- [ ] **Step 1: Implementar o gráfico SVG**

Criar `app/(dashboard)/financial/aum-chart.tsx` (server component, sem `"use client"`):

```tsx
import { monthShortLabel } from "@/lib/formulas/months";

export type AumPoint = { monthKey: string; aumEnd: number };

const compact = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const W = 720;
const H = 220;
const PAD_TOP = 12;
const PAD_BOTTOM = 26;

/**
 * Gráfico de barras da evolução do AUM. SVG inline, sem dependência externa.
 * LEI VISUAL: sem radius, sem sombra, sem gradiente; todas as cores por
 * `var(--...)` (variáveis CSS funcionam em atributos de apresentação SVG
 * quando o SVG está inline no HTML).
 */
export function AumChart({ points }: { points: AumPoint[] }) {
  const max = points.reduce((m, p) => (p.aumEnd > m ? p.aumEnd : m), 0);
  const usable = H - PAD_TOP - PAD_BOTTOM;
  const slot = W / Math.max(points.length, 1);
  const barW = slot * 0.56;

  const last = points[points.length - 1];
  const label = `Evolução do AUM nos últimos ${points.length} meses. ${
    last ? `Valor mais recente: ${currency.format(last.aumEnd)}.` : ""
  }`;

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex items-baseline justify-between mb-3">
        <span className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)]">
          Máximo no período
        </span>
        <span className="text-[14px] font-semibold text-[var(--text)]">
          {currency.format(max)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-[220px] min-w-[560px]"
        role="img"
        aria-label={label}
      >
        <line
          x1="0"
          y1={H - PAD_BOTTOM}
          x2={W}
          y2={H - PAD_BOTTOM}
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        {points.map((p, i) => {
          const h = max > 0 ? (p.aumEnd / max) * usable : 0;
          const x = i * slot + (slot - barW) / 2;
          const y = H - PAD_BOTTOM - h;
          return (
            <g key={p.monthKey}>
              <rect x={x} y={y} width={barW} height={h} fill="var(--accent)" />
              <text
                x={i * slot + slot / 2}
                y={H - PAD_BOTTOM + 16}
                textAnchor="middle"
                fontSize="11"
                fill="var(--text-secondary)"
              >
                {monthShortLabel(p.monthKey)}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="flex justify-between mt-2 text-[12px] text-[var(--text-secondary)]">
        <span>{points[0] ? monthShortLabel(points[0].monthKey) : ""}</span>
        <span>{max > 0 ? `pico ${compact.format(max)}` : "sem dados no período"}</span>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Implementar a página do consolidado**

Criar `app/(dashboard)/financial/page.tsx`:

```tsx
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { Panel } from "@/components/ui/panel";
import { StatRow } from "@/components/ui/stat-row";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { AumChart } from "./aum-chart";
import {
  capitalRaised,
  sumAmounts,
  totalCapitalCost,
  costOverAum,
  monthlySeries,
} from "@/lib/formulas/financial";
import { aumTotal, monthCaptation } from "@/lib/formulas/crm";
import {
  currentMonthKey,
  lastTwelveMonths,
  monthKeyToCompetence,
  MONTH_KEY_RE,
} from "@/lib/formulas/months";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const SELECT_CLASS =
  "h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

type BranchRow = {
  id: string;
  name: string;
  raised: number;
  aum: number;
  returns: number;
  commissions: number;
  cost: number;
};

type Props = { searchParams: Promise<{ mes?: string }> };

export default async function FinancialPage({ searchParams }: Props) {
  const profile = await getCurrentProfile();
  const allowed = profile?.role === "admin" || profile?.role === "direction";
  if (!allowed) {
    return (
      <Panel title="Financeiro">
        <EmptyState title="Acesso restrito" description="Somente a diretoria acessa o módulo financeiro." />
      </Panel>
    );
  }

  const params = await searchParams;
  const monthKey = params.mes && MONTH_KEY_RE.test(params.mes) ? params.mes : currentMonthKey();
  const competence = monthKeyToCompetence(monthKey);
  const months = lastTwelveMonths();

  const supabase = await createServerSupabase();
  const [branchesRes, investorsRes, contribsRes, returnsRes, commissionsRes] = await Promise.all([
    supabase.from("branches").select("id,name,status"),
    supabase.from("investors").select("branch_id,invested_amount,current_balance,status"),
    supabase.from("capital_contributions").select("branch_id,amount,contribution_date").eq("status", "confirmed"),
    supabase.from("investor_returns").select("branch_id,amount,competence,disposition"),
    supabase.from("commissions").select("branch_id,commission_amount,period_start"),
  ]);

  if (
    branchesRes.error || investorsRes.error || contribsRes.error ||
    returnsRes.error || commissionsRes.error
  ) {
    return (
      <Panel title="Financeiro">
        <EmptyState title="Não foi possível carregar" description="Tente novamente em instantes." />
      </Panel>
    );
  }

  const branches = branchesRes.data ?? [];
  const investors = (investorsRes.data ?? []).map((i) => ({
    branchId: i.branch_id,
    investedAmount: Number(i.invested_amount),
    currentBalance: Number(i.current_balance),
    status: i.status,
  }));
  const contributions = (contribsRes.data ?? []).map((c) => ({
    branchId: c.branch_id,
    amount: Number(c.amount),
    contributionDate: c.contribution_date,
  }));
  const returns = (returnsRes.data ?? []).map((r) => ({
    branchId: r.branch_id,
    amount: Number(r.amount),
    competence: r.competence,
    disposition: r.disposition as "paid" | "reinvested",
  }));
  const commissions = (commissionsRes.data ?? []).map((c) => ({
    branchId: c.branch_id,
    amount: Number(c.commission_amount),
    periodStart: c.period_start,
  }));

  // Referência do mês selecionado, construída por constructor numérico.
  const refYear = Number(monthKey.slice(0, 4));
  const refMonthIndex = Number(monthKey.slice(5, 7)) - 1;
  const ref = new Date(refYear, refMonthIndex, 15);

  const monthReturns = returns.filter((r) => r.competence.slice(0, 7) === monthKey);
  const monthCommissions = commissions.filter((c) => c.periodStart.slice(0, 7) === monthKey);

  const aum = aumTotal(investors);
  const raised = capitalRaised(investors);
  const captation = monthCaptation(contributions, ref);
  const returnsTotal = sumAmounts(monthReturns);
  const commissionsTotal = sumAmounts(monthCommissions);
  const cost = totalCapitalCost(returnsTotal, commissionsTotal);
  const costPct = costOverAum(cost, aum);
  const activeInvestors = investors.filter((i) => i.status === "active").length;

  const series = monthlySeries(contributions, returns, ref);

  const rows: BranchRow[] = branches.map((b) => {
    const bInvestors = investors.filter((i) => i.branchId === b.id);
    const bReturns = monthReturns.filter((r) => r.branchId === b.id);
    const bCommissions = monthCommissions.filter((c) => c.branchId === b.id);
    const bReturnsTotal = sumAmounts(bReturns);
    const bCommissionsTotal = sumAmounts(bCommissions);
    return {
      id: b.id,
      name: b.name,
      raised: capitalRaised(bInvestors),
      aum: aumTotal(bInvestors),
      returns: bReturnsTotal,
      commissions: bCommissionsTotal,
      cost: totalCapitalCost(bReturnsTotal, bCommissionsTotal),
    };
  });

  const columns: DataTableColumn<BranchRow>[] = [
    { key: "name", header: "Praça", render: (r) => r.name },
    { key: "raised", header: "Capital captado", align: "right", render: (r) => currency.format(r.raised) },
    { key: "aum", header: "AUM", align: "right", render: (r) => currency.format(r.aum) },
    { key: "returns", header: "Rentabilidade", align: "right", render: (r) => currency.format(r.returns) },
    { key: "commissions", header: "Comissões", align: "right", render: (r) => currency.format(r.commissions) },
    { key: "cost", header: "Custo total", align: "right", render: (r) => currency.format(r.cost) },
    {
      key: "costPct",
      header: "Custo / AUM",
      align: "right",
      render: (r) => {
        const p = costOverAum(r.cost, r.aum);
        return p === null ? "—" : percent.format(p);
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <form method="get" className="flex items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)]">
            Competência
          </span>
          <select name="mes" defaultValue={monthKey} className={SELECT_CLASS}>
            {months.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="secondary" size="sm">Aplicar</Button>
      </form>

      <StatRow
        items={[
          { value: currency.format(raised), label: "Capital captado", sublabel: "Acumulado" },
          { value: currency.format(aum), label: "AUM atual", accent: true },
          { value: currency.format(captation), label: "Captação do mês" },
          { value: String(activeInvestors), label: "Cotistas ativos" },
        ]}
      />

      <Panel title="Custo do capital">
        <StatRow
          items={[
            { value: currency.format(returnsTotal), label: "Rentabilidade aos cotistas" },
            { value: currency.format(commissionsTotal), label: "Comissões da competência" },
            { value: currency.format(cost), label: "Custo total" },
            { value: costPct === null ? "—" : percent.format(costPct), label: "Custo sobre AUM" },
          ]}
        />
      </Panel>

      <Panel
        title="Evolução do AUM — 12 meses"
        actions={
          <Link
            href={`/financial/rentabilidade?mes=${monthKey}`}
            className="text-[13px] text-[var(--accent)] hover:underline"
          >
            Lançar rentabilidade
          </Link>
        }
      >
        <AumChart points={series.map((p) => ({ monthKey: p.monthKey, aumEnd: p.aumEnd }))} />
      </Panel>

      <Panel title="Por praça">
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyMessage="Nenhuma praça cadastrada."
        />
      </Panel>
    </div>
  );
}
```

**Assinaturas já conferidas** (não precisa re-verificar): `DataTable<T>({ columns, rows, rowKey, emptyMessage })` — a prop é `rowKey`, e a tabela **já renderiza `EmptyState` sozinha** quando `rows` está vazio (por isso não há check manual). `DataTableColumn<T> = { key, header, align?: "left"|"right", render?: (row) => ReactNode }`. `Button({ variant: "primary"|"secondary"|"ghost"|"danger", size: "sm"|"md" })`. `EmptyState({ title, description? })`. Links no codebase são texto acentuado (`className="text-[var(--accent)] hover:underline"`), **nunca** `<Button>` dentro de `<Link>` (HTML inválido).

- [ ] **Step 3: Adicionar o item de navegação**

Em `components/dashboard/nav-items.ts`, inserir logo após o item "Comissões":

```ts
  { label: "Financeiro", href: "/financial", enabled: true },
```

- [ ] **Step 4: Verificar typecheck, build e a rota**

Run: `pnpm typecheck && pnpm build`
Expected: limpo; `/financial` aparece na lista de rotas do build.

- [ ] **Step 5: Commit**

```bash
git add "app/(dashboard)/financial" components/dashboard/nav-items.ts
git commit -m "feat(financial): consolidado de capital e custo + gráfico de AUM 12m"
```

---

### Task 5: Tela `/financial/rentabilidade` — lançamento da competência

**Files:**
- Create: `app/(dashboard)/financial/rentabilidade/page.tsx`
- Create: `app/(dashboard)/financial/rentabilidade/actions.ts`
- Create: `app/(dashboard)/financial/rentabilidade/generate-form.tsx`
- Create: `app/(dashboard)/financial/rentabilidade/return-dialog.tsx`

**Interfaces:**
- Consumes: `generateCompetenceReturns`, `updateInvestorReturn` (Task 3); helpers de mês (Task 2); `requireRole` de `@/lib/auth/session`; `getDb` de `@/lib/db`.
- Produces: rota `/financial/rentabilidade`; tipo exportado `ReturnsActionState = { ok?: true; error?: string; created?: number; skipped?: number }`.

- [ ] **Step 1: Implementar as server actions**

Criar `app/(dashboard)/financial/rentabilidade/actions.ts` (espelha `app/(dashboard)/comissoes/actions.ts` — `requireRole` **antes** de `getDb()`):

```ts
"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import {
  generateCompetenceReturns,
  updateInvestorReturn,
} from "@/lib/data/investor-returns";
import { COMPETENCE_RE } from "@/lib/formulas/months";

export type ReturnsActionState = {
  ok?: true;
  error?: string;
  created?: number;
  skipped?: number;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Geração da competência é caminho privilegiado: requireRole ANTES de
 * qualquer getDb() (que conecta direto no Postgres e bypassa RLS).
 */
export async function generateReturnsAction(
  _prev: ReturnsActionState,
  formData: FormData,
): Promise<ReturnsActionState> {
  let actorId: string;
  try {
    const profile = await requireRole(["admin", "direction"]);
    actorId = profile.id;
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return { error: "Sem permissão." };
    }
    throw err;
  }

  const competence = String(formData.get("competence") ?? "").trim();
  if (!COMPETENCE_RE.test(competence)) return { error: "Competência inválida." };

  const branchIdRaw = String(formData.get("branchId") ?? "").trim();
  if (branchIdRaw && !UUID_RE.test(branchIdRaw)) return { error: "Praça inválida." };
  const branchId = branchIdRaw || null;

  const baseRatePct = Number(String(formData.get("baseRatePct") ?? "").replace(",", "."));
  if (!Number.isFinite(baseRatePct) || baseRatePct < 0) {
    return { error: "Taxa base inválida." };
  }

  try {
    const result = await generateCompetenceReturns(getDb(), {
      competence, branchId, baseRatePct, actorId,
    });
    revalidatePath("/financial/rentabilidade");
    revalidatePath("/financial");
    return { ok: true, created: result.created, skipped: result.skipped };
  } catch (err) {
    console.error("generateReturnsAction falhou:", err instanceof Error ? err.message : err);
    return { error: "Não foi possível gerar a competência." };
  }
}

export async function updateReturnAction(
  _prev: ReturnsActionState,
  formData: FormData,
): Promise<ReturnsActionState> {
  let actorId: string;
  try {
    const profile = await requireRole(["admin", "direction"]);
    actorId = profile.id;
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return { error: "Sem permissão." };
    }
    throw err;
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!UUID_RE.test(id)) return { error: "Lançamento inválido." };

  const amount = Number(String(formData.get("amount") ?? "").replace(",", "."));
  if (!Number.isFinite(amount) || amount < 0) return { error: "Valor inválido." };

  const disposition = String(formData.get("disposition") ?? "");
  if (disposition !== "paid" && disposition !== "reinvested") {
    return { error: "Destino inválido." };
  }

  const res = await updateInvestorReturn(getDb(), { id, amount, disposition, actorId });
  if ("error" in res) return res;

  revalidatePath("/financial/rentabilidade");
  revalidatePath("/financial");
  return { ok: true };
}
```

- [ ] **Step 2: Implementar o form de geração**

Criar `app/(dashboard)/financial/rentabilidade/generate-form.tsx`:

```tsx
"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { generateReturnsAction, type ReturnsActionState } from "./actions";

const INITIAL_STATE: ReturnsActionState = {};

const FIELD_CLASS =
  "h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" size="sm" disabled={pending}>
      {pending ? "Gerando…" : "Gerar competência"}
    </Button>
  );
}

type Props = {
  competence: string;
  branches: { id: string; name: string }[];
};

export function GenerateForm({ competence, branches }: Props) {
  const [state, formAction] = useActionState(generateReturnsAction, INITIAL_STATE);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="competence" value={competence} />
      <label className="flex flex-col gap-1">
        <span className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)]">
          Taxa base (% a.m.)
        </span>
        <input
          name="baseRatePct"
          defaultValue="1,00"
          inputMode="decimal"
          className={`${FIELD_CLASS} w-28`}
          required
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)]">
          Praça
        </span>
        <select name="branchId" defaultValue="" className={FIELD_CLASS}>
          <option value="">Todas</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
      </label>
      <SubmitButton />
      {state.error ? (
        <span className="text-[12px] text-[var(--danger)]">{state.error}</span>
      ) : null}
      {state.ok ? (
        <span className="text-[12px] text-[var(--text-secondary)]">
          {state.created} criados · {state.skipped} já existentes
        </span>
      ) : null}
    </form>
  );
}
```

- [ ] **Step 3: Implementar o diálogo de edição**

Criar `app/(dashboard)/financial/rentabilidade/return-dialog.tsx` (espelha `app/(dashboard)/governanca/decision-dialog.tsx`, inclusive o fecha-no-sucesso ajustado durante o render):

```tsx
"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/button";
import { updateReturnAction, type ReturnsActionState } from "./actions";

const INITIAL_STATE: ReturnsActionState = {};

const FIELD_CLASS =
  "h-9 w-full px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" disabled={pending}>
      {pending ? "Salvando…" : "Salvar"}
    </Button>
  );
}

type Props = {
  id: string;
  investorName: string;
  amount: number;
  disposition: "paid" | "reinvested";
};

export function ReturnDialog({ id, investorName, amount, disposition }: Props) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(updateReturnAction, INITIAL_STATE);

  // Fecha em resposta ao sucesso da action, ajustado durante o render
  // (mesmo padrão de decision-dialog.tsx: evita o round-trip de um useEffect).
  const [lastHandledState, setLastHandledState] = useState(state);
  if (state !== lastHandledState) {
    setLastHandledState(state);
    if (state.ok) setOpen(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="secondary" size="sm">Editar</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[460px] max-w-[95vw] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6">
          <Dialog.Title className="text-[16px] font-semibold text-[var(--text)] mb-1">
            Editar rentabilidade
          </Dialog.Title>
          <Dialog.Description className="text-[13px] text-[var(--text-secondary)] mb-4">
            {investorName}
          </Dialog.Description>

          <form action={formAction} className="flex flex-col gap-4">
            <input type="hidden" name="id" value={id} />
            <label className="flex flex-col gap-1">
              <span className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)]">
                Valor (R$)
              </span>
              <input
                name="amount"
                defaultValue={String(amount).replace(".", ",")}
                inputMode="decimal"
                className={FIELD_CLASS}
                required
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)]">
                Destino
              </span>
              <select name="disposition" defaultValue={disposition} className={FIELD_CLASS}>
                <option value="paid">Paga ao cotista</option>
                <option value="reinvested">Reinvestida no saldo</option>
              </select>
            </label>
            {state.error ? (
              <span className="text-[12px] text-[var(--danger)]">{state.error}</span>
            ) : null}
            <div className="flex justify-end gap-2">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary">Cancelar</Button>
              </Dialog.Close>
              <SubmitButton />
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
```

- [ ] **Step 4: Implementar a página de lançamento**

Criar `app/(dashboard)/financial/rentabilidade/page.tsx`:

```tsx
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { Panel } from "@/components/ui/panel";
import { StatRow } from "@/components/ui/stat-row";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { GenerateForm } from "./generate-form";
import { ReturnDialog } from "./return-dialog";
import { sumAmounts } from "@/lib/formulas/financial";
import {
  currentMonthKey,
  lastTwelveMonths,
  monthKeyToCompetence,
  MONTH_KEY_RE,
} from "@/lib/formulas/months";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const SELECT_CLASS =
  "h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1";

type Row = {
  id: string;
  investorName: string;
  branchName: string;
  balance: number;
  amount: number;
  disposition: "paid" | "reinvested";
};

type Props = { searchParams: Promise<{ mes?: string }> };

export default async function RentabilidadePage({ searchParams }: Props) {
  const profile = await getCurrentProfile();
  const allowed = profile?.role === "admin" || profile?.role === "direction";
  if (!allowed) {
    return (
      <Panel title="Rentabilidade">
        <EmptyState title="Acesso restrito" description="Somente a diretoria lança rentabilidade." />
      </Panel>
    );
  }

  const params = await searchParams;
  const monthKey = params.mes && MONTH_KEY_RE.test(params.mes) ? params.mes : currentMonthKey();
  const competence = monthKeyToCompetence(monthKey);
  const months = lastTwelveMonths();

  const supabase = await createServerSupabase();
  const [returnsRes, branchesRes] = await Promise.all([
    supabase
      .from("investor_returns")
      .select("id,amount,disposition,investor_id,branch_id")
      .eq("competence", competence),
    supabase.from("branches").select("id,name").order("name"),
  ]);

  if (returnsRes.error || branchesRes.error) {
    return (
      <Panel title="Rentabilidade">
        <EmptyState title="Não foi possível carregar" description="Tente novamente em instantes." />
      </Panel>
    );
  }

  const branches = branchesRes.data ?? [];
  const branchName = new Map(branches.map((b) => [b.id, b.name]));

  const investorIds = (returnsRes.data ?? []).map((r) => r.investor_id);
  const investorsRes = investorIds.length
    ? await supabase.from("investors").select("id,full_name,current_balance").in("id", investorIds)
    : { data: [], error: null };

  if (investorsRes.error) {
    return (
      <Panel title="Rentabilidade">
        <EmptyState title="Não foi possível carregar" description="Tente novamente em instantes." />
      </Panel>
    );
  }

  const investorById = new Map(
    (investorsRes.data ?? []).map((i) => [
      i.id,
      { name: i.full_name, balance: Number(i.current_balance) },
    ]),
  );

  const rows: Row[] = (returnsRes.data ?? []).map((r) => {
    const inv = investorById.get(r.investor_id);
    return {
      id: r.id,
      investorName: inv?.name ?? "—",
      branchName: branchName.get(r.branch_id) ?? "—",
      balance: inv?.balance ?? 0,
      amount: Number(r.amount),
      disposition: r.disposition as "paid" | "reinvested",
    };
  });
  rows.sort((a, b) => a.investorName.localeCompare(b.investorName, "pt-BR"));

  const total = sumAmounts(rows);
  const reinvested = sumAmounts(rows.filter((r) => r.disposition === "reinvested"));

  const columns: DataTableColumn<Row>[] = [
    { key: "investorName", header: "Cotista", render: (r) => r.investorName },
    { key: "branchName", header: "Praça", render: (r) => r.branchName },
    { key: "balance", header: "Saldo", align: "right", render: (r) => currency.format(r.balance) },
    { key: "amount", header: "Valor", align: "right", render: (r) => currency.format(r.amount) },
    {
      key: "disposition",
      header: "Destino",
      render: (r) => (
        <Chip tone={r.disposition === "reinvested" ? "accent" : "neutral"}>
          {r.disposition === "reinvested" ? "Reinvestida" : "Paga"}
        </Chip>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (r) => (
        <ReturnDialog
          id={r.id}
          investorName={r.investorName}
          amount={r.amount}
          disposition={r.disposition}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <form method="get" className="flex items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] uppercase tracking-[0.28px] text-[var(--text-secondary)]">
              Competência
            </span>
            <select name="mes" defaultValue={monthKey} className={SELECT_CLASS}>
              {months.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="secondary" size="sm">Aplicar</Button>
        </form>
        <Link href={`/financial?mes=${monthKey}`} className="text-[13px] text-[var(--accent)] hover:underline">
          Voltar ao consolidado
        </Link>
      </div>

      <StatRow
        items={[
          { value: String(rows.length), label: "Lançamentos" },
          { value: currency.format(total), label: "Rentabilidade da competência", accent: true },
          { value: currency.format(reinvested), label: "Reinvestida (capitaliza)" },
        ]}
      />

      <Panel title="Gerar competência">
        <GenerateForm competence={competence} branches={branches} />
      </Panel>

      <Panel title="Lançamentos da competência">
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyMessage="Nenhum lançamento nesta competência. Use “Gerar competência” para criar uma linha por cotista ativo."
        />
      </Panel>
    </div>
  );
}
```

**Assinaturas já conferidas** (ver Task 4). `render` devolve `ReactNode`, então a coluna de ações pode renderizar o `ReturnDialog` diretamente — é o mesmo uso que `/comissoes` faz com `PayButton`. `Chip({ tone: "neutral"|"accent"|"success"|"warning"|"danger" })`.

- [ ] **Step 5: Typecheck, build e suíte**

Run: `pnpm typecheck && pnpm build && pnpm test`
Expected: limpo; `/financial` e `/financial/rentabilidade` registradas.

- [ ] **Step 6: Commit**

```bash
git add "app/(dashboard)/financial/rentabilidade"
git commit -m "feat(financial): lançamento de rentabilidade por cotista por competência"
```

---

### Task 6: Gate final

**Files:** nenhum arquivo novo — verificação, correção de achados e merge.

**Interfaces:** N/A.

- [ ] **Step 1: Banco limpo e suíte completa**

```bash
supabase db reset
pnpm test
pnpm typecheck
pnpm build
```

Expected: `0001..0013` aplicadas + seed; suíte inteira verde (baseline 291 + os ~32 novos); typecheck e build limpos com `/financial` e `/financial/rentabilidade` nas rotas.

- [ ] **Step 2: E2E real no browser (admin `admin@rtx.local` / `Admin@12345`)**

Roteiro obrigatório — capturar snapshot de acessibilidade como evidência de cada item:

1. Nav mostra "Financeiro"; `/financial` abre com StatRow, painel de custo, gráfico e tabela por praça.
2. Criar praça + cotista com aporte (ou reusar o fluxo do CRM: lead → oportunidade → ganhar → integralizar).
3. `/financial/rentabilidade` → "Gerar competência" com taxa base 1,00 → N criados; valores = saldo × 1%.
4. **Regerar a mesma competência** → "0 criados · N já existentes"; nenhuma linha duplicada.
5. Editar uma linha para **Reinvestida** → o AUM em `/financial` **sobe acima do capital captado**, e o mesmo AUM aparece em `/dashboard` e na página da praça (prova do alcance sistêmico).
6. Editar a mesma linha de volta para **Paga** → o AUM **volta** ao valor anterior (prova da reversão).
7. Trocar a competência no seletor → números e gráfico acompanham.
8. Executivo (`exec@rtx.local` / `Exec@12345`): `/financial` e `/financial/rentabilidade` → "Acesso restrito"; nav não leva a dados.
9. `/comissoes`, `/dashboard` e `/reports` sem regressão (Task 2 mexeu no `/comissoes`).
10. Auditoria: `/settings` (ou consulta direta) mostra `investor_returns` com ações `generate` e `update` e o ator correto.

- [ ] **Step 3: Review final opus INLINE**

O controlador (opus) revisa o diff completo da branch. Checklist:
- `requireRole` antes de `getDb()` em **todas** as actions
- nenhuma mutação de `current_balance` por incremento — só `recomputeInvestorBalances`
- audit em toda escrita, dentro da transação
- RLS `investor_returns_direction_all` cobre leitura e escrita; executivo bloqueado
- zero hex literal nos arquivos novos (`grep -n "#[0-9a-fA-F]\{3,6\}" app/\(dashboard\)/financial -r` deve voltar vazio)
- zero `new Date(` recebendo string
- todo `.error` checado; todo numérico com `Number()`

- [ ] **Step 4: Merge, migration remota e smoke**

```bash
git checkout main
git merge --ff-only feat/m8-financeiro
git push
```

Aplicar `0013` no remoto **via pooler** (string de conexão na memória / `.env.local`), conferindo depois: tabela, 3 índices, policy `investor_returns_direction_all`.

Smoke de produção em `https://rtx-crm-expansao.vercel.app`: `/login` 200; `/financial` 307; `/financial/rentabilidade` 307; `/dashboard`, `/comissoes`, `/reports` 307 (sem regressão).

- [ ] **Step 5: Atualizar ledger e memória**

Registrar o marco em `.superpowers/sdd/progress.md` (seção M8, com achados do gate e backlog de MINORs) e atualizar a memória `rtx-crm-expansao-project`.

- [ ] **Step 6: Remover a branch**

```bash
git branch -d feat/m8-financeiro
```

---

## Self-Review

**Cobertura da spec:** migration+RLS → Task 1. Recomputação de `current_balance` → Task 3. Fórmulas (incl. série 12m e filtro `status='confirmed'`) → Tasks 2 e 4. `/financial` + gráfico + nav → Task 4. `/financial/rentabilidade` + geração + edição → Task 5. Os 3 arquivos de teste da spec → Tasks 1, 2, 3. Os 10 critérios de aceitação → Task 6. Sem lacunas.

**Deviações registradas:** (1) `returnsCost`/`commissionsCost` da spec colapsam em `sumAmounts` (DRY); (2) a spec não previa `lib/formulas/months.ts` — a extração surgiu para não triplicar os helpers de mês entre `/comissoes` e as duas telas novas.

**Consistência de tipos:** `Disposition = "paid" | "reinvested"` é usado igual em `financial.ts`, `investor-returns.ts`, actions e telas. `competence` é sempre `'YYYY-MM-01'`; `monthKey` é sempre `'YYYY-MM'`; a conversão passa só por `monthKeyToCompetence`. `generateCompetenceReturns` devolve `{ created, skipped }` e a UI consome exatamente esses dois campos.
