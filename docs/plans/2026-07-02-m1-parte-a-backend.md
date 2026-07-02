# M1 · Parte A — Fundação de Backend & Dados · Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar a fundação de backend/dados do Dashboard Operacional de Expansão (Grupo RTX): projeto Next.js scaffolded, banco Supabase com schema relacional do M1, RLS por papel, autenticação, camada de dados tipada e fórmulas de KPI/metas — tudo testável sem nenhuma tela pronta.

**Architecture:** Next.js 16 (App Router) + Supabase (Postgres) rodando localmente via Supabase CLI (Docker) para dev/test. Schema em migrations SQL versionadas; segurança imposta por Row-Level Security no Postgres via funções `security definer` que leem `auth.uid()`. Lógica de negócio (fórmulas, criação de praça com 24 metas) fica em módulos puros/typados em `lib/`, testados com Vitest; RLS testada por integração contra o Postgres local.

**Tech Stack:** Next.js 16.2.9, React 19.2.4, TypeScript 5, Tailwind CSS 4, @supabase/supabase-js, @supabase/ssr, Supabase CLI 2.102, Vitest, `postgres` (cliente pg para testes de RLS).

## Global Constraints

- **Fonte de verdade do produto:** `README.md`. **Design (spec):** `docs/specs/2026-07-02-m1-fundacao-design.md`. Requisitos verbatim vêm de lá.
- **Fonte de verdade visual:** Close CRM (`docs/design-system.md`, `docs/dashboard-spec.md`, `src/styles/tokens.css`). **NÃO** tocar em UI/layout neste plano — isso é o Plano B, após o checkpoint com o Kaio.
- **Banco em inglês/snake_case**; tabelas no schema `public`; PKs `uuid default gen_random_uuid()` (exceto `profiles.id` = `auth.users.id`); timestamps `timestamptz` com `created_at`/`updated_at`.
- **Segredos NUNCA no git.** Usar `.env.local` (já gitignored). Nunca imprimir chaves em código commitado.
- **Papéis:** `admin` (Admin Geral), `direction` (Diretoria), `executive` (Executivo). RLS obrigatória em toda tabela.
- **Metas:** mensais granulares (24 linhas em `goals` por praça); acumulados 6/12/18/24m são **derivados por soma**, nunca digitados/persistidos.
- **Planos (products) semeados:** EVOLVE (60d, 1–1,5%, R$5k) · PRIVATE (120d, 1–1,9%, R$10k) · PRO (12m, 1–2,8%, R$10k) · SELECT (18m, 1–3,5%, R$50k) · D+2 (sem prazo, 1–1,4%, R$200k).
- **Commits frequentes**, um por task no mínimo; mensagens em pt-BR com prefixo convencional. Rodar lint/typecheck/test antes de cada commit.

---

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs` | Scaffold Next 16 + TS + Tailwind 4. |
| `app/globals.css` | `@import "tailwindcss"` + `@import "../src/styles/tokens.css"`. |
| `app/layout.tsx`, `app/page.tsx` | Root layout mínimo + página placeholder (sem design). |
| `vitest.config.ts`, `tests/setup.ts` | Config de teste unitário/integração. |
| `supabase/config.toml` | Config do Supabase local (via `supabase init`). |
| `supabase/migrations/0001_core.sql` | `roles`, `permissions`, `products` + índices. |
| `supabase/migrations/0002_profiles.sql` | `profiles` (1:1 `auth.users`). |
| `supabase/migrations/0003_operations.sql` | `branches`, `executives`, `advisors`, `goals` + FKs. |
| `supabase/migrations/0004_audit.sql` | `audit_logs`. |
| `supabase/migrations/0005_rls.sql` | Funções helper + policies RLS de todas as tabelas. |
| `supabase/seed.sql` | Seed de `roles`, `permissions`, `products`. |
| `lib/supabase/server.ts`, `lib/supabase/browser.ts` | Clients Supabase (SSR e browser). |
| `lib/supabase/types.ts` | Tipos TS gerados do schema. |
| `lib/auth/session.ts` | `getSession`, `getCurrentProfile`, `requireRole`. |
| `middleware.ts` | Protege rotas `(dashboard)` (redireciona sem sessão). |
| `lib/data/branches.ts` | `createBranch` (grava praça + 24 metas), `listBranches`, `getBranch`. |
| `lib/data/executives.ts`, `lib/data/advisors.ts` | CRUD tipado. |
| `lib/data/goals.ts` | Leitura/atualização de metas mensais. |
| `lib/formulas/goals.ts` | Acumulados 6/12/18/24m, meta do mês corrente. |
| `lib/formulas/kpis.ts` | Contagens (praças/executivos/assessores ativos), meta consolidada. |
| `tests/db/rls.test.ts` | Integração: RLS por papel contra Postgres local. |
| `tests/formulas/*.test.ts` | Unit: fórmulas puras. |

---

## Task 1: Scaffold do projeto Next.js + Tailwind 4 + Vitest

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `vitest.config.ts`, `tests/smoke.test.ts`
- Use existing: `src/styles/tokens.css`

**Interfaces:**
- Produces: scripts `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm test`, `pnpm typecheck`.

- [ ] **Step 1: Scaffold via create-next-app (não interativo)**

O diretório já tem `docs/`, `src/`, `README.md`, `_archive/`, `.git` — o `create-next-app` aborta em pasta não-vazia. Solução: gerar numa pasta temporária e mesclar, preservando o que já existe.
```bash
cd /Users/kaiobp/Documents
pnpm dlx create-next-app@latest _rtx_scaffold \
  --ts --tailwind --app --no-src-dir --eslint \
  --import-alias "@/*" --use-pnpm --yes
# mesclar scaffold no projeto sem sobrescrever docs/src/README/_archive/.git/.env*
rsync -a --ignore-existing _rtx_scaffold/ RTX-CRM-Expansao/
# trazer arquivos de config essenciais (sobrescrevendo defaults do projeto se necessário)
cp _rtx_scaffold/package.json _rtx_scaffold/tsconfig.json _rtx_scaffold/next.config.* \
   _rtx_scaffold/postcss.config.* RTX-CRM-Expansao/ 2>/dev/null || true
rm -rf _rtx_scaffold
cd RTX-CRM-Expansao
```
Confirmar que `src/styles/tokens.css`, `docs/`, `README.md` e `_archive/` continuam intactos, e que `app/`, `package.json`, `tsconfig.json` foram criados.

- [ ] **Step 2: Fixar versões e wire dos tokens**

Editar `app/globals.css` para (mantendo diretivas do Tailwind):
```css
@import "tailwindcss";
@import "../src/styles/tokens.css";
```

- [ ] **Step 3: Instalar dependências de teste e Supabase**

Run:
```bash
pnpm add @supabase/supabase-js @supabase/ssr
pnpm add -D vitest @vitejs/plugin-react postgres dotenv
```

- [ ] **Step 4: Criar `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["tests/setup.ts"],
    include: ["tests/**/*.test.ts"],
    testTimeout: 20000,
  },
});
```

- [ ] **Step 5: Criar `tests/setup.ts`**

```ts
import { config } from "dotenv";
config({ path: ".env.local" });
config({ path: ".env.test.local" });
```

- [ ] **Step 6: Adicionar scripts em `package.json`**

Garantir em `"scripts"`:
```json
{
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "next lint",
  "typecheck": "tsc --noEmit",
  "test": "vitest run"
}
```

- [ ] **Step 7: Escrever teste de fumaça**

`tests/smoke.test.ts`:
```ts
import { describe, it, expect } from "vitest";

describe("smoke", () => {
  it("ambiente de teste roda", () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 8: Rodar teste, typecheck e build**

Run: `pnpm test && pnpm typecheck && pnpm build`
Expected: teste PASS; typecheck sem erros; build conclui.

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat: scaffold Next 16 + Tailwind 4 + Vitest com tokens Close CRM"
```

---

## Task 2: Supabase local (Docker) inicializado

**Files:**
- Create: `supabase/config.toml` (gerado), `.env.test.local` (gitignored)

**Interfaces:**
- Produces: stack Postgres local acessível; `supabase status` expõe DB URL + service_role key para os testes.

- [ ] **Step 1: Inicializar Supabase no projeto**

Run:
```bash
supabase init
```
Expected: cria `supabase/config.toml`. (Se perguntar sobre VS Code/Deno settings, responder não.)

- [ ] **Step 2: Subir a stack local**

Run:
```bash
supabase start
```
Expected: imprime `API URL`, `DB URL`, `anon key`, `service_role key`. **Copiar o DB URL e o service_role key.**

- [ ] **Step 3: Gravar credenciais LOCAIS de teste em `.env.test.local`**

Criar `.env.test.local` (já coberto por `.env*.local` no `.gitignore`):
```bash
SUPABASE_TEST_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
SUPABASE_TEST_SERVICE_ROLE_KEY=<service_role_key_do_supabase_status>
SUPABASE_TEST_URL=http://127.0.0.1:54321
```
> A porta padrão do Postgres local do Supabase é `54322`; confirmar no output do `supabase status`.

- [ ] **Step 4: Verificar conexão**

Run:
```bash
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -c "select 1 as ok;"
```
Expected: retorna `ok = 1`.

- [ ] **Step 5: Commit**

```bash
git add supabase/config.toml
git commit -m "chore: inicializa Supabase local (Docker) para dev e testes"
```

---

## Task 3: Migration 0001 — roles, permissions, products + seed

**Files:**
- Create: `supabase/migrations/0001_core.sql`, `supabase/seed.sql`
- Test: `tests/db/schema-core.test.ts`

**Interfaces:**
- Produces: tabelas `public.roles`, `public.permissions`, `public.products`; seed com 3 papéis e 5 planos.

- [ ] **Step 1: Escrever o teste de integração (falha primeiro)**

`tests/db/schema-core.test.ts`:
```ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });
afterAll(async () => { await sql.end(); });

describe("migration 0001 core", () => {
  it("cria roles com os 3 papéis", async () => {
    const rows = await sql`select name from public.roles order by name`;
    expect(rows.map((r) => r.name)).toEqual(["admin", "direction", "executive"]);
  });
  it("semeia os 5 planos em products", async () => {
    const rows = await sql`select code from public.products order by code`;
    expect(rows.map((r) => r.code).sort()).toEqual(["D2", "EVOLVE", "PRIVATE", "PRO", "SELECT"]);
  });
  it("products tem term_days nulo para D+2", async () => {
    const [d2] = await sql`select term_days from public.products where code = 'D2'`;
    expect(d2.term_days).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar o teste e ver falhar**

Run: `pnpm test -- tests/db/schema-core.test.ts`
Expected: FAIL (relation "public.roles" does not exist).

- [ ] **Step 3: Escrever a migration `0001_core.sql`**

```sql
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name in ('admin','direction','executive')),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references public.roles(id) on delete cascade,
  resource text not null,
  action text not null check (action in ('read','create','update','delete')),
  allowed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (role_id, resource, action)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  term_days integer,
  term_label text not null,
  min_investment numeric(14,2) not null,
  monthly_return_min numeric(5,4) not null,
  monthly_return_max numeric(5,4) not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

- [ ] **Step 4: Escrever `supabase/seed.sql`**

```sql
insert into public.roles (name, description) values
  ('admin','Administrador Geral'),
  ('direction','Diretoria de Expansão'),
  ('executive','Executivo da Praça')
on conflict (name) do nothing;

insert into public.products (name, code, term_days, term_label, min_investment, monthly_return_min, monthly_return_max) values
  ('Evolve','EVOLVE',60,'60 dias',5000,0.0100,0.0150),
  ('Private','PRIVATE',120,'120 dias',10000,0.0100,0.0190),
  ('Pro','PRO',365,'12 meses',10000,0.0100,0.0280),
  ('Select','SELECT',548,'18 meses',50000,0.0100,0.0350),
  ('D+2','D2',null,'Sem prazo',200000,0.0100,0.0140)
on conflict (code) do nothing;
```

- [ ] **Step 5: Aplicar migration + seed no banco local**

Run:
```bash
supabase db reset
```
Expected: aplica migrations e roda `seed.sql` sem erro.

- [ ] **Step 6: Rodar o teste e ver passar**

Run: `pnpm test -- tests/db/schema-core.test.ts`
Expected: PASS (3 testes).

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/0001_core.sql supabase/seed.sql tests/db/schema-core.test.ts
git commit -m "feat(db): tabelas core (roles, permissions, products) + seed dos 5 planos"
```

---

## Task 4: Migration 0002 — profiles (1:1 auth.users)

**Files:**
- Create: `supabase/migrations/0002_profiles.sql`
- Test: `tests/db/schema-profiles.test.ts`

**Interfaces:**
- Produces: `public.profiles` com FK para `auth.users(id)` e `roles(id)`.

- [ ] **Step 1: Escrever teste (falha primeiro)**

`tests/db/schema-profiles.test.ts`:
```ts
import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";
const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });
afterAll(async () => { await sql.end(); });

describe("migration 0002 profiles", () => {
  it("profiles referencia auth.users e roles", async () => {
    const cols = await sql`
      select column_name from information_schema.columns
      where table_schema='public' and table_name='profiles' order by column_name`;
    const names = cols.map((c) => c.column_name);
    expect(names).toEqual(
      expect.arrayContaining(["id","name","email","role_id","status","created_at","updated_at"])
    );
  });
});
```

- [ ] **Step 2: Rodar teste e ver falhar**

Run: `pnpm test -- tests/db/schema-profiles.test.ts` → FAIL.

- [ ] **Step 3: Escrever `0002_profiles.sql`**

```sql
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  role_id uuid not null references public.roles(id),
  status text not null default 'active' check (status in ('active','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.profiles (role_id);
```

- [ ] **Step 4: Aplicar e testar**

Run: `supabase db reset && pnpm test -- tests/db/schema-profiles.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0002_profiles.sql tests/db/schema-profiles.test.ts
git commit -m "feat(db): tabela profiles ligada ao auth.users"
```

---

## Task 5: Migration 0003 — branches, executives, advisors, goals

**Files:**
- Create: `supabase/migrations/0003_operations.sql`
- Test: `tests/db/schema-operations.test.ts`

**Interfaces:**
- Produces: `branches`, `executives`, `advisors`, `goals` com FKs (incluindo FK circular `branches.executive_id → executives.id`).

- [ ] **Step 1: Escrever teste (falha primeiro)**

`tests/db/schema-operations.test.ts`:
```ts
import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";
const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });
afterAll(async () => { await sql.end(); });

describe("migration 0003 operations", () => {
  it("cria as 4 tabelas operacionais", async () => {
    const rows = await sql`
      select table_name from information_schema.tables
      where table_schema='public' and table_name in ('branches','executives','advisors','goals')
      order by table_name`;
    expect(rows.map((r) => r.table_name)).toEqual(["advisors","branches","executives","goals"]);
  });
  it("aceita praça com 24 metas mensais", async () => {
    const [b] = await sql`insert into public.branches (name, tier) values ('Teste','A') returning id`;
    for (let m = 0; m < 24; m++) {
      await sql`insert into public.goals (branch_id, period_type, period_start, period_end, target_amount)
                values (${b.id}, 'month', ${`2026-0${1}-01`}, ${`2026-0${1}-28`}, 1000)`;
    }
    const [{ count }] = await sql`select count(*)::int from public.goals where branch_id = ${b.id}`;
    expect(count).toBe(24);
    await sql`delete from public.branches where id = ${b.id}`;
  });
});
```

- [ ] **Step 2: Rodar teste e ver falhar**

Run: `pnpm test -- tests/db/schema-operations.test.ts` → FAIL.

- [ ] **Step 3: Escrever `0003_operations.sql`**

```sql
create table public.branches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  state text,
  tier text not null check (tier in ('A','B','C')),
  status text not null default 'planning' check (status in ('planning','deployment','active')),
  start_date date,
  executive_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.executives (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  branch_id uuid not null references public.branches(id) on delete cascade,
  name text not null,
  status text not null default 'active' check (status in ('hiring','active','attention','replacement','dismissed')),
  start_date date,
  management_fee_rate numeric(5,4),
  commission_rate numeric(5,4),
  performance_status text not null default 'green' check (performance_status in ('green','yellow','red')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.branches
  add constraint branches_executive_fk
  foreign key (executive_id) references public.executives(id) on delete set null;

create table public.advisors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  branch_id uuid not null references public.branches(id) on delete cascade,
  executive_id uuid references public.executives(id) on delete set null,
  name text not null,
  status text not null default 'active' check (status in ('active','attention','dismissed')),
  onboarding_start_date date,
  commission_rate numeric(5,4),
  performance_status text not null default 'green' check (performance_status in ('green','yellow','red')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  executive_id uuid references public.executives(id) on delete set null,
  advisor_id uuid references public.advisors(id) on delete set null,
  period_type text not null check (period_type in ('month','quarter','semester','year','custom')),
  period_start date not null,
  period_end date not null,
  target_amount numeric(14,2) not null default 0,
  realized_amount numeric(14,2) not null default 0,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.executives (branch_id);
create index on public.advisors (branch_id);
create index on public.goals (branch_id, period_type, period_start);
```

- [ ] **Step 4: Aplicar e testar**

Run: `supabase db reset && pnpm test -- tests/db/schema-operations.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0003_operations.sql tests/db/schema-operations.test.ts
git commit -m "feat(db): tabelas operacionais (branches, executives, advisors, goals)"
```

---

## Task 6: Migration 0004 — audit_logs

**Files:**
- Create: `supabase/migrations/0004_audit.sql`
- Test: `tests/db/schema-audit.test.ts`

**Interfaces:**
- Produces: `public.audit_logs` para registro de alterações.

- [ ] **Step 1: Escrever teste (falha primeiro)**

`tests/db/schema-audit.test.ts`:
```ts
import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";
const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });
afterAll(async () => { await sql.end(); });

describe("migration 0004 audit", () => {
  it("audit_logs aceita registro jsonb", async () => {
    const [row] = await sql`
      insert into public.audit_logs (resource, action, new_value)
      values ('branches','create', ${sql.json({ name: 'X' })}) returning id, new_value`;
    expect(row.new_value).toEqual({ name: "X" });
    await sql`delete from public.audit_logs where id = ${row.id}`;
  });
});
```

- [ ] **Step 2: Rodar teste e ver falhar** → FAIL.

- [ ] **Step 3: Escrever `0004_audit.sql`**

```sql
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  resource text not null,
  resource_id uuid,
  action text not null,
  old_value jsonb,
  new_value jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);
create index on public.audit_logs (resource, resource_id);
```

- [ ] **Step 4: Aplicar e testar**

Run: `supabase db reset && pnpm test -- tests/db/schema-audit.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0004_audit.sql tests/db/schema-audit.test.ts
git commit -m "feat(db): tabela audit_logs"
```

---

## Task 7: Migration 0005 — RLS (funções helper + policies)

**Files:**
- Create: `supabase/migrations/0005_rls.sql`
- Test: `tests/db/rls.test.ts`

**Interfaces:**
- Consumes: todas as tabelas anteriores.
- Produces: funções `public.current_role_name()`, `public.current_executive_branch_ids()`; RLS habilitada com policies por papel.

- [ ] **Step 1: Escrever o teste de RLS (falha primeiro)**

`tests/db/rls.test.ts` — usa `set local request.jwt.claims` para simular usuários:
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
  });
}

let adminId: string, execId: string, execUserId: string;
let branchA: string, branchB: string;

beforeAll(async () => {
  // cria dois usuários auth crus + profiles (via role service, sem RLS aqui usamos postgres owner)
  const [au] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'admin@rtx.test') returning id`;
  const [eu] = await sql`insert into auth.users (id, email) values (gen_random_uuid(), 'exec@rtx.test') returning id`;
  adminId = au.id; execUserId = eu.id;
  const [adminRole] = await sql`select id from public.roles where name='admin'`;
  const [execRole] = await sql`select id from public.roles where name='executive'`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${adminId},'Admin','admin@rtx.test',${adminRole.id})`;
  await sql`insert into public.profiles (id, name, email, role_id) values (${execUserId},'Exec','exec@rtx.test',${execRole.id})`;
  const [ba] = await sql`insert into public.branches (name, tier) values ('Praça A','A') returning id`;
  const [bb] = await sql`insert into public.branches (name, tier) values ('Praça B','A') returning id`;
  branchA = ba.id; branchB = bb.id;
  const [ex] = await sql`insert into public.executives (branch_id, name, user_id) values (${branchA},'Exec da A',${execUserId}) returning id`;
  execId = ex.id;
});

afterAll(async () => {
  await sql`delete from auth.users where email in ('admin@rtx.test','exec@rtx.test')`;
  await sql`delete from public.branches where name in ('Praça A','Praça B')`;
  await sql.end();
});

describe("RLS branches", () => {
  it("executivo enxerga só a própria praça", async () => {
    const rows = await asUser(execUserId, (tx) => tx`select id from public.branches`);
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(branchA);
    expect(ids).not.toContain(branchB);
  });
  it("admin enxerga todas as praças", async () => {
    const rows = await asUser(adminId, (tx) => tx`select id from public.branches`);
    const ids = rows.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining([branchA, branchB]));
  });
});
```

- [ ] **Step 2: Rodar teste e ver falhar**

Run: `pnpm test -- tests/db/rls.test.ts`
Expected: FAIL (sem RLS, executivo vê tudo → `not.toContain(branchB)` falha).

- [ ] **Step 3: Escrever `0005_rls.sql`**

```sql
-- Grants de tabela para o papel authenticated (RLS filtra as LINHAS; grants liberam a TABELA)
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Helpers (security definer: leem tabelas ignorando RLS do chamador)
create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select r.name from public.profiles p
  join public.roles r on r.id = p.role_id
  where p.id = auth.uid();
$$;

create or replace function public.current_executive_branch_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select e.branch_id from public.executives e where e.user_id = auth.uid();
$$;

create or replace function public.is_admin() returns boolean language sql stable as $$
  select public.current_role_name() = 'admin';
$$;
create or replace function public.is_direction_or_admin() returns boolean language sql stable as $$
  select public.current_role_name() in ('admin','direction');
$$;

-- Habilitar RLS
alter table public.profiles     enable row level security;
alter table public.roles        enable row level security;
alter table public.permissions  enable row level security;
alter table public.products     enable row level security;
alter table public.branches     enable row level security;
alter table public.executives   enable row level security;
alter table public.advisors     enable row level security;
alter table public.goals        enable row level security;
alter table public.audit_logs   enable row level security;

-- roles/permissions/products: leitura para qualquer autenticado; escrita só admin
create policy roles_read on public.roles for select to authenticated using (true);
create policy roles_admin on public.roles for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy perms_read on public.permissions for select to authenticated using (true);
create policy perms_admin on public.permissions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy products_read on public.products for select to authenticated using (true);
create policy products_admin on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- profiles: cada um lê o próprio; admin lê/gere todos
create policy profiles_self on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy profiles_admin on public.profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- branches: admin all; direction read all; executive read só as suas
create policy branches_admin on public.branches for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy branches_read on public.branches for select to authenticated
  using (public.is_direction_or_admin() or id in (select public.current_executive_branch_ids()));

-- executives/advisors/goals: mesmo padrão via branch_id
create policy executives_admin on public.executives for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy executives_read on public.executives for select to authenticated
  using (public.is_direction_or_admin() or branch_id in (select public.current_executive_branch_ids()));

create policy advisors_admin on public.advisors for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy advisors_rw_exec on public.advisors for all to authenticated
  using (branch_id in (select public.current_executive_branch_ids()))
  with check (branch_id in (select public.current_executive_branch_ids()));
create policy advisors_read on public.advisors for select to authenticated
  using (public.is_direction_or_admin() or branch_id in (select public.current_executive_branch_ids()));

create policy goals_admin on public.goals for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy goals_read on public.goals for select to authenticated
  using (public.is_direction_or_admin() or branch_id in (select public.current_executive_branch_ids()));
create policy goals_update_direction on public.goals for update to authenticated
  using (public.is_direction_or_admin()) with check (public.is_direction_or_admin());

-- audit_logs: só admin lê; inserção liberada para autenticados (gravada pela app)
create policy audit_admin_read on public.audit_logs for select to authenticated using (public.is_admin());
create policy audit_insert on public.audit_logs for insert to authenticated with check (true);
```

- [ ] **Step 4: Aplicar e testar**

Run: `supabase db reset && pnpm test -- tests/db/rls.test.ts`
Expected: PASS (executivo vê só Praça A; admin vê A e B).

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0005_rls.sql tests/db/rls.test.ts
git commit -m "feat(db): RLS por papel (admin/direction/executive) com testes de integração"
```

---

## Task 8: Clients Supabase + tipos gerados

**Files:**
- Create: `lib/supabase/browser.ts`, `lib/supabase/server.ts`, `lib/supabase/types.ts`
- Test: `tests/db/types-smoke.test.ts`

**Interfaces:**
- Produces:
  - `createBrowserSupabase(): SupabaseClient<Database>`
  - `createServerSupabase(): Promise<SupabaseClient<Database>>` (usa cookies do Next)
  - tipo `Database` (gerado).

- [ ] **Step 1: Gerar tipos do schema local**

Run:
```bash
supabase gen types typescript --local > lib/supabase/types.ts
```
Expected: arquivo com `export type Database = { ... }`.

- [ ] **Step 2: Escrever `lib/supabase/browser.ts`**

```ts
import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./types";

export function createBrowserSupabase() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
```

- [ ] **Step 3: Escrever `lib/supabase/server.ts`**

```ts
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "./types";

export async function createServerSupabase() {
  const cookieStore = await cookies();
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try { list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); }
          catch { /* chamado de Server Component: ignorar */ }
        },
      },
    },
  );
}
```

- [ ] **Step 4: Escrever teste de fumaça de tipos**

`tests/db/types-smoke.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import type { Database } from "@/lib/supabase/types";

describe("tipos gerados", () => {
  it("expõe a tabela branches", () => {
    type Branch = Database["public"]["Tables"]["branches"]["Row"];
    const sample: Pick<Branch, "tier"> = { tier: "A" };
    expect(sample.tier).toBe("A");
  });
});
```

- [ ] **Step 5: Typecheck + teste**

Run: `pnpm typecheck && pnpm test -- tests/db/types-smoke.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add lib/supabase tests/db/types-smoke.test.ts
git commit -m "feat: clients Supabase (browser/server SSR) + tipos gerados"
```

---

## Task 9: Auth helpers + middleware de proteção

**Files:**
- Create: `lib/auth/session.ts`, `middleware.ts`
- Test: `tests/auth/session.test.ts`

**Interfaces:**
- Consumes: `createServerSupabase`, tipo `Database`.
- Produces:
  - `getCurrentProfile(): Promise<Profile | null>` onde `Profile = { id, name, email, role: 'admin'|'direction'|'executive', status }`
  - `requireRole(roles: RoleName[]): Promise<Profile>` (lança se não autorizado)
  - middleware que redireciona para `/login` sem sessão.

- [ ] **Step 1: Escrever teste da normalização de perfil (falha primeiro)**

`tests/auth/session.test.ts` (testa o mapeamento puro role_id→nome):
```ts
import { describe, it, expect } from "vitest";
import { mapProfileRow } from "@/lib/auth/session";

describe("mapProfileRow", () => {
  it("normaliza row + role name", () => {
    const p = mapProfileRow(
      { id: "u1", name: "Kaio", email: "k@x", status: "active", role_id: "r1" },
      "admin",
    );
    expect(p).toEqual({ id: "u1", name: "Kaio", email: "k@x", status: "active", role: "admin" });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** → FAIL (mapProfileRow não existe).

- [ ] **Step 3: Escrever `lib/auth/session.ts`**

```ts
import { createServerSupabase } from "@/lib/supabase/server";

export type RoleName = "admin" | "direction" | "executive";
export type Profile = {
  id: string; name: string; email: string;
  status: "active" | "inactive"; role: RoleName;
};

export function mapProfileRow(
  row: { id: string; name: string; email: string; status: string; role_id: string },
  roleName: string,
): Profile {
  return {
    id: row.id, name: row.name, email: row.email,
    status: row.status as Profile["status"], role: roleName as RoleName,
  };
}

export async function getCurrentProfile(): Promise<Profile | null> {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id,name,email,status,role_id, roles(name)")
    .eq("id", user.id)
    .single();
  if (!data) return null;
  const roleName = (data as unknown as { roles: { name: string } }).roles.name;
  return mapProfileRow(data, roleName);
}

export async function requireRole(roles: RoleName[]): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile || !roles.includes(profile.role)) {
    throw new Error("UNAUTHORIZED");
  }
  return profile;
}
```

- [ ] **Step 4: Escrever `middleware.ts`**

```ts
import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

export async function middleware(request: NextRequest) {
  const response = NextResponse.next();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => list.forEach(({ name, value, options }) => response.cookies.set(name, value, options)),
      },
    },
  );
  const { data: { user } } = await supabase.auth.getUser();
  const isDashboard = request.nextUrl.pathname.startsWith("/dashboard")
    || request.nextUrl.pathname.startsWith("/branches")
    || request.nextUrl.pathname.startsWith("/executives")
    || request.nextUrl.pathname.startsWith("/advisors")
    || request.nextUrl.pathname.startsWith("/settings");
  if (isDashboard && !user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", "/branches/:path*", "/executives/:path*", "/advisors/:path*", "/settings/:path*"],
};
```

- [ ] **Step 5: Rodar teste + typecheck**

Run: `pnpm test -- tests/auth/session.test.ts && pnpm typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add lib/auth/session.ts middleware.ts tests/auth/session.test.ts
git commit -m "feat(auth): perfil atual, requireRole e middleware de proteção de rotas"
```

---

## Task 10: Fórmulas de metas (acumulados + meta do mês)

**Files:**
- Create: `lib/formulas/goals.ts`
- Test: `tests/formulas/goals.test.ts`

**Interfaces:**
- Produces:
  - `accumulatedTarget(monthly: number[], months: 6|12|18|24): number`
  - `currentMonthTarget(goals: MonthlyGoal[], ref: Date): number` onde `MonthlyGoal = { periodStart: string; targetAmount: number }`
  - `buildMonthlyGoalRows(startDate: string, targets: number[]): NewGoalRow[]` onde `NewGoalRow = { periodType: 'month'; periodStart: string; periodEnd: string; targetAmount: number }`

- [ ] **Step 1: Escrever testes (falham primeiro)**

`tests/formulas/goals.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { accumulatedTarget, currentMonthTarget, buildMonthlyGoalRows } from "@/lib/formulas/goals";

describe("accumulatedTarget", () => {
  it("soma os primeiros N meses", () => {
    const monthly = Array.from({ length: 24 }, (_, i) => (i + 1) * 100); // 100..2400
    expect(accumulatedTarget(monthly, 6)).toBe(100+200+300+400+500+600);
    expect(accumulatedTarget(monthly, 24)).toBe(monthly.reduce((a, b) => a + b, 0));
  });
});

describe("buildMonthlyGoalRows", () => {
  it("gera 24 linhas mensais a partir da data de início", () => {
    const rows = buildMonthlyGoalRows("2026-01-15", Array(24).fill(1000));
    expect(rows).toHaveLength(24);
    expect(rows[0]).toEqual({ periodType: "month", periodStart: "2026-01-01", periodEnd: "2026-01-31", targetAmount: 1000 });
    expect(rows[1].periodStart).toBe("2026-02-01");
    expect(rows[11].periodStart).toBe("2026-12-01");
    expect(rows[12].periodStart).toBe("2027-01-01");
  });
});

describe("currentMonthTarget", () => {
  it("acha a meta do mês de referência", () => {
    const goals = buildMonthlyGoalRows("2026-01-01", Array.from({ length: 24 }, (_, i) => i + 1))
      .map((g) => ({ periodStart: g.periodStart, targetAmount: g.targetAmount }));
    expect(currentMonthTarget(goals, new Date("2026-03-10"))).toBe(3);
  });
  it("retorna 0 se não houver meta no mês", () => {
    expect(currentMonthTarget([], new Date("2026-03-10"))).toBe(0);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** → FAIL.

- [ ] **Step 3: Escrever `lib/formulas/goals.ts`**

```ts
export type NewGoalRow = {
  periodType: "month";
  periodStart: string; // YYYY-MM-01
  periodEnd: string;   // YYYY-MM-último dia
  targetAmount: number;
};
export type MonthlyGoal = { periodStart: string; targetAmount: number };

export function accumulatedTarget(monthly: number[], months: 6 | 12 | 18 | 24): number {
  return monthly.slice(0, months).reduce((a, b) => a + b, 0);
}

function pad(n: number): string { return String(n).padStart(2, "0"); }

export function buildMonthlyGoalRows(startDate: string, targets: number[]): NewGoalRow[] {
  const [y0, m0] = startDate.split("-").map(Number); // ano, mês
  return targets.map((targetAmount, i) => {
    const monthIndex = m0 - 1 + i;
    const year = y0 + Math.floor(monthIndex / 12);
    const month = (monthIndex % 12) + 1;
    const lastDay = new Date(year, month, 0).getDate();
    return {
      periodType: "month" as const,
      periodStart: `${year}-${pad(month)}-01`,
      periodEnd: `${year}-${pad(month)}-${pad(lastDay)}`,
      targetAmount,
    };
  });
}

export function currentMonthTarget(goals: MonthlyGoal[], ref: Date): number {
  const key = `${ref.getFullYear()}-${pad(ref.getMonth() + 1)}`;
  const hit = goals.find((g) => g.periodStart.startsWith(key));
  return hit ? hit.targetAmount : 0;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm test -- tests/formulas/goals.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/formulas/goals.ts tests/formulas/goals.test.ts
git commit -m "feat(formulas): acumulados de meta e geração das 24 metas mensais"
```

---

## Task 11: Camada de dados — criação de praça com 24 metas (transacional)

**Files:**
- Create: `lib/data/branches.ts`
- Test: `tests/data/branches.test.ts`

**Interfaces:**
- Consumes: `buildMonthlyGoalRows` (Task 10), client `postgres` (nos testes), tipo `Database`.
- Produces:
  - `createBranchWithGoals(db, input): Promise<{ branchId: string; goalsCreated: number }>` onde `input = { name; state?; tier: 'A'|'B'|'C'; status?; startDate: string; executiveId?: string|null; monthlyTargets: number[] }`. Grava `branches` + N linhas em `goals` **numa transação**; registra em `audit_logs`.

- [ ] **Step 1: Escrever teste de integração (falha primeiro)**

`tests/data/branches.test.ts`:
```ts
import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";
import { createBranchWithGoals } from "@/lib/data/branches";

const sql = postgres(process.env.SUPABASE_TEST_DB_URL!, { max: 1 });
afterAll(async () => { await sql.end(); });

describe("createBranchWithGoals", () => {
  it("cria a praça + 24 metas mensais numa transação", async () => {
    const res = await createBranchWithGoals(sql, {
      name: "Curitiba", state: "PR", tier: "A", status: "planning",
      startDate: "2026-08-01", monthlyTargets: Array(24).fill(50000),
    });
    expect(res.goalsCreated).toBe(24);
    const [{ count }] = await sql`select count(*)::int from public.goals where branch_id = ${res.branchId}`;
    expect(count).toBe(24);
    const [{ count: audit }] = await sql`select count(*)::int from public.audit_logs where resource='branches' and resource_id = ${res.branchId}`;
    expect(audit).toBe(1);
    await sql`delete from public.branches where id = ${res.branchId}`;
  });

  it("rejeita quantidade de metas diferente de 24", async () => {
    await expect(createBranchWithGoals(sql, {
      name: "X", tier: "A", startDate: "2026-08-01", monthlyTargets: Array(12).fill(1),
    })).rejects.toThrow(/24/);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** → FAIL.

- [ ] **Step 3: Escrever `lib/data/branches.ts`**

```ts
import type { Sql } from "postgres";
import { buildMonthlyGoalRows } from "@/lib/formulas/goals";

export type CreateBranchInput = {
  name: string;
  state?: string | null;
  tier: "A" | "B" | "C";
  status?: "planning" | "deployment" | "active";
  startDate: string; // YYYY-MM-DD
  executiveId?: string | null;
  monthlyTargets: number[]; // deve ter 24 posições
};

export async function createBranchWithGoals(
  db: Sql,
  input: CreateBranchInput,
): Promise<{ branchId: string; goalsCreated: number }> {
  if (input.monthlyTargets.length !== 24) {
    throw new Error("monthlyTargets deve ter exatamente 24 posições");
  }
  const rows = buildMonthlyGoalRows(input.startDate, input.monthlyTargets);

  return db.begin(async (tx) => {
    const [branch] = await tx`
      insert into public.branches (name, state, tier, status, start_date, executive_id)
      values (${input.name}, ${input.state ?? null}, ${input.tier},
              ${input.status ?? "planning"}, ${input.startDate}, ${input.executiveId ?? null})
      returning id`;
    for (const g of rows) {
      await tx`
        insert into public.goals (branch_id, period_type, period_start, period_end, target_amount)
        values (${branch.id}, ${g.periodType}, ${g.periodStart}, ${g.periodEnd}, ${g.targetAmount})`;
    }
    await tx`
      insert into public.audit_logs (resource, resource_id, action, new_value)
      values ('branches', ${branch.id}, 'create', ${tx.json({ name: input.name, tier: input.tier })})`;
    return { branchId: branch.id, goalsCreated: rows.length };
  });
}
```

- [ ] **Step 4: Aplicar/testar**

Run: `pnpm test -- tests/data/branches.test.ts`
Expected: PASS (2 testes).

- [ ] **Step 5: Commit**

```bash
git add lib/data/branches.ts tests/data/branches.test.ts
git commit -m "feat(data): criação transacional de praça com 24 metas + auditoria"
```

---

## Task 12: Fórmulas de KPI de contagem (Visão Executiva — parte real do M1)

**Files:**
- Create: `lib/formulas/kpis.ts`
- Test: `tests/formulas/kpis.test.ts`

**Interfaces:**
- Produces:
  - `activeCounts(input): { branches: number; executives: number; advisors: number }`
  - `consolidatedMonthlyGoal(branchGoals: { periodStart: string; targetAmount: number }[][], ref: Date): number` (soma a meta do mês de todas as praças)

- [ ] **Step 1: Escrever testes (falham primeiro)**

`tests/formulas/kpis.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { activeCounts, consolidatedMonthlyGoal } from "@/lib/formulas/kpis";

describe("activeCounts", () => {
  it("conta entidades ativas", () => {
    const r = activeCounts({
      branches: [{ status: "active" }, { status: "planning" }],
      executives: [{ status: "active" }, { status: "dismissed" }],
      advisors: [{ status: "active" }, { status: "active" }, { status: "attention" }],
    });
    expect(r).toEqual({ branches: 1, executives: 1, advisors: 3 });
  });
});

describe("consolidatedMonthlyGoal", () => {
  it("soma a meta do mês de todas as praças", () => {
    const p1 = [{ periodStart: "2026-03-01", targetAmount: 100 }];
    const p2 = [{ periodStart: "2026-03-01", targetAmount: 250 }];
    expect(consolidatedMonthlyGoal([p1, p2], new Date("2026-03-05"))).toBe(350);
  });
});
```

> Nota de regra: `advisors` conta `active` **e** `attention` como ativos (só `dismissed` sai); `executives` conta apenas `active`. Alinhar com README §20.4/§12 na revisão.

- [ ] **Step 2: Rodar e ver falhar** → FAIL.

- [ ] **Step 3: Escrever `lib/formulas/kpis.ts`**

```ts
import { currentMonthTarget, type MonthlyGoal } from "./goals";

export function activeCounts(input: {
  branches: { status: string }[];
  executives: { status: string }[];
  advisors: { status: string }[];
}): { branches: number; executives: number; advisors: number } {
  return {
    branches: input.branches.filter((b) => b.status === "active").length,
    executives: input.executives.filter((e) => e.status === "active").length,
    advisors: input.advisors.filter((a) => a.status !== "dismissed").length,
  };
}

export function consolidatedMonthlyGoal(branchGoals: MonthlyGoal[][], ref: Date): number {
  return branchGoals.reduce((sum, goals) => sum + currentMonthTarget(goals, ref), 0);
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `pnpm test -- tests/formulas/kpis.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/formulas/kpis.ts tests/formulas/kpis.test.ts
git commit -m "feat(formulas): KPIs de contagem e meta mensal consolidada"
```

---

## Task 13: Suite verde + push

**Files:** nenhum novo.

- [ ] **Step 1: Rodar tudo**

Run: `supabase db reset && pnpm test && pnpm typecheck && pnpm build`
Expected: todos os testes PASS, sem erros de tipo, build ok.

- [ ] **Step 2: Push**

```bash
git push
```

- [ ] **Step 3: Registrar conclusão da Parte A**

Confirmar checklist da seção "Critérios de aceite (Parte A)" abaixo.

---

## Critérios de aceite (Parte A)

- [ ] `pnpm dev/build/test/typecheck` funcionam.
- [ ] `supabase db reset` aplica 5 migrations + seed sem erro.
- [ ] `roles` (3) e `products` (5 planos) semeados.
- [ ] Tabelas `profiles`, `branches`, `executives`, `advisors`, `goals`, `audit_logs` criadas com FKs.
- [ ] RLS provada por teste: executivo não vê praça alheia; admin vê tudo.
- [ ] Clients Supabase (browser/server) + tipos gerados compilam.
- [ ] `getCurrentProfile`/`requireRole` + middleware protegendo rotas.
- [ ] `createBranchWithGoals` grava praça + 24 metas transacionalmente + auditoria.
- [ ] Fórmulas de acumulado, meta do mês e KPIs de contagem testadas.

## Fora de escopo (vai para o Plano B — após o checkpoint de UI)

- Login page, DashboardShell (sidebar/topbar/page-header), Visão Executiva visual, telas de Cidades/Praças/Executivos/Assessores/Configurações.
- Server Actions/Route Handlers que expõem `lib/data` para a UI.
- Provisionamento de usuário pelo Admin (tela).
- `supabase link` + `supabase db push` para o projeto remoto (precisa da senha do banco).

## Riscos / notas

- **Docker necessário** para o Supabase local (dev/test). Confirmar `docker` rodando antes da Task 2.
- **`@supabase/ssr` API de cookies** mudou entre versões; se `getAll/setAll` divergir, ajustar conforme a versão instalada (checar via context7/docs na hora).
- **Testes de RLS** dependem de `set local request.jwt.claims`; manter o cliente `postgres` com `max: 1` para preservar a sessão da transação.
- A migration remota (projeto `cftqnnpfisduwtexzqmz`) só roda quando a senha do banco for fornecida — item do Plano B/execução.
