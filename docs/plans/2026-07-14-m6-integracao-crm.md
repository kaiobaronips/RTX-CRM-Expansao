# M6 — Fundação de Ingestão de CRM Externo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Importar leads de um CRM externo via CSV para o dashboard, com rastreio de origem (`source`/`external_crm_id`/`last_synced_at`), dedupe idempotente, logs de sincronização e uma tela `/integracoes` — tudo sobre uma interface de conector plugável (CSV é o 1º conector).

**Architecture:** Migration 0010 adiciona proveniência em `leads` + tabela `integration_runs`. Um conector CSV (`lib/integrations/`) parseia/valida o arquivo em `RawLeadRecord[]`. Um serviço privilegiado (`lib/data/import-leads.ts`, admin+diretoria, transacional via `getDb()`) faz dedupe/upsert e grava o run + audit. A tela `/integracoes` faz upload → resultado → histórico.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5, Supabase (Postgres+RLS), `postgres` (tx server-side).

## Global Constraints

- pt-BR na UI; banco inglês/snake_case. **LEI VISUAL:** radius 0, sem sombras, sem hex literal (só `var(--...)`), sem emoji/gradiente/badge colorido fora de `Chip`/`SemaforoChip`.
- **Segurança (inegociável):** import é caminho privilegiado — `requireRole(["admin","direction"])` ANTES de `getDb()`; writes transacionais (`db.begin`); auditar dentro da tx com `actorId` (mesmo padrão de `lib/data/commissions.ts`). Nada de dado sensível em log além de `console.error`.
- **Datas:** `next_action_date` e afins via string/regex `^\d{4}-\d{2}-\d{2}$` — NUNCA `new Date(string)`.
- **Números:** `Number(...)` em coluna numérica; `.error` checado em toda leitura Supabase.
- **RLS:** `integration_runs` só admin+diretoria (`public.is_direction_or_admin()`); reusar helpers existentes, nunca redefinir. Import via `getDb()` (service-role) contorna RLS por ser privilegiado, como `registerContribution`.
- **Diretriz do README §26:** o import SÓ cria/atualiza `leads`; nunca toca metas/comissões/aportes/investors/oportunidades.
- **Sem duplicar:** o cabeçalho canônico do CSV é UMA constante, reusada pelo conector e pelo endpoint de template.
- Migrations são aditivas. Testes com `fileParallelism:false` (já configurado). Comandos: `rtk proxy npx vitest run <arquivo>`, `rtk proxy npm run typecheck`, `rtk proxy npm run build`, `rtk proxy npx supabase db reset`.

## Interfaces existentes (consumir, não recriar)

- `lib/data/contributions.ts` / `lib/data/commissions.ts` — padrão do caminho privilegiado (`requireRole` na ação → `getDb()` → `db.begin` → audit-in-tx com `actorId`). LER antes de escrever a Task 3.
- `lib/auth/session` → `requireRole(roles: string[])` (lança `"UNAUTHORIZED"`) e `getCurrentProfile()`.
- `lib/db` → `getDb(): Sql` (postgres). `lib/supabase/server` → `createServerSupabase()`.
- RLS helpers no banco: `public.is_admin()`, `public.is_direction_or_admin()`.
- `components/ui/*`: `Panel`, `StatRow`, `EmptyState`, `Button`, `Chip`, `DataTable`+`DataTableColumn<T>`.
- `components/dashboard/nav-items.ts` → `NAV_ITEMS` (adicionar "Integrações").
- Colunas de `leads` (0007): `full_name, person_type(pf|pj), document_number, city, state, branch_id, origin, channel, profile, estimated_capacity, potential_ticket, declared_interest, product_id, advisor_id, executive_id, funnel_stage, lead_status, temperature, next_action, next_action_date, commercial_notes, compliance_notes, external_crm_id` (+ `source`, `last_synced_at` da Task 1). CHECKs: `funnel_stage ∈ {lead_generated,qualified,meeting_done,proposal_sent,closed_won,closed_lost}`; `lead_status ∈ {new,qualifying,qualified,meeting_scheduled,meeting_done,proposal_sent,negotiating,contract_sent,contract_signed,integralized,active,lost,inactive,redeemed}`; `temperature ∈ {cold,warm,hot}`; `person_type ∈ {pf,pj}`.

---

### Task 1: Migration 0010 — proveniência em `leads` + `integration_runs` + RLS

**Files:**
- Create: `supabase/migrations/0010_integrations.sql`
- Test: `tests/db/schema-integrations.test.ts`
- Modify: `lib/supabase/types.ts` (regenerar tipos após a migration)

**Interfaces:**
- Produces: colunas `leads.source text`, `leads.last_synced_at timestamptz`; índice único `leads_source_external_uidx`; tabela `integration_runs`; policy `integration_runs_direction_all`.

- [ ] **Step 1: Escrever `supabase/migrations/0010_integrations.sql`**

```sql
-- M6 — Fundação de ingestão de CRM externo. Aditivo. Reusa public.is_direction_or_admin().

alter table public.leads add column if not exists source text;
alter table public.leads add column if not exists last_synced_at timestamptz;

-- Dedupe: o mesmo registro externo (por sistema de origem) é único.
create unique index if not exists leads_source_external_uidx
  on public.leads (source, external_crm_id)
  where source is not null and external_crm_id is not null;

create table if not exists public.integration_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  kind text not null default 'lead_import',
  status text not null check (status in ('success', 'partial', 'failed')),
  rows_total int not null default 0,
  rows_created int not null default 0,
  rows_updated int not null default 0,
  rows_skipped int not null default 0,
  errors jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists integration_runs_source_started_idx
  on public.integration_runs (source, started_at desc);

grant select, insert, update, delete on public.integration_runs to authenticated;

alter table public.integration_runs enable row level security;

-- Integração é área de liderança: admin + diretoria leem e escrevem; executivo não acessa.
create policy integration_runs_direction_all on public.integration_runs
  for all to authenticated
  using (public.is_direction_or_admin())
  with check (public.is_direction_or_admin());
```

- [ ] **Step 2: Aplicar a migration** — `rtk proxy npx supabase db reset` (deve terminar em `Applying migration 0010_integrations.sql`). Expected: sem erro.

- [ ] **Step 3: Regenerar tipos** — `rtk proxy npx supabase gen types typescript --local > lib/supabase/types.ts` (conferir que `integration_runs` e `leads.source`/`last_synced_at` aparecem; se o CLI vazar stdout ruído, o gate pega). Rodar `rtk proxy npm run typecheck`.

- [ ] **Step 4: Escrever `tests/db/schema-integrations.test.ts`** — harness `asUser` copiado de `tests/db/schema-commissions.test.ts` (postgres `sql`, `set local role authenticated` + jwt claims). Seed: admin, diretoria e executivo (auth.users + profiles + roles). Testes:

```ts
// 1. colunas source/last_synced_at existem em leads
// 2. índice único de dedupe rejeita (source, external_crm_id) duplicado
it("índice único rejeita (source, external_crm_id) duplicado", async () => {
  const [b] = await sql`insert into public.branches (name, tier) values ('Integr Praça','A') returning id`;
  await sql`insert into public.leads (full_name, person_type, branch_id, funnel_stage, lead_status, temperature, source, external_crm_id)
            values ('Lead A','pf',${b.id},'lead_generated','new','warm','csv','EXT-1')`;
  await expect(
    sql`insert into public.leads (full_name, person_type, branch_id, funnel_stage, lead_status, temperature, source, external_crm_id)
        values ('Lead A2','pf',${b.id},'lead_generated','new','warm','csv','EXT-1')`
  ).rejects.toThrow();
  await sql`delete from public.leads where branch_id=${b.id}`;
  await sql`delete from public.branches where id=${b.id}`;
});
// 3. RLS integration_runs: admin insere+lê; diretoria lê; executivo NÃO lê (zero linhas ou 42501)
```
Modelar os testes de RLS exatamente como `schema-commissions.test.ts` (asUser(admin) insere run; asUser(exec) `select` retorna 0 linhas ou lança 42501). Limpar tudo no `afterAll`.

- [ ] **Step 5: Rodar** `rtk proxy npx vitest run tests/db/schema-integrations.test.ts` → PASS.
- [ ] **Step 6: Commit** `feat(db): 0010 — proveniência de integração em leads + integration_runs (RLS)`.

---

### Task 2: Conector CSV — tipos + parser + mapeamento (TDD puro)

**Files:**
- Create: `lib/integrations/types.ts`
- Create: `lib/integrations/csv-connector.ts`
- Test: `tests/integrations/csv-connector.test.ts`

**Interfaces:**
- Produces: `RawLeadRecord`, `ParseIssue`, `ParseResult`, `LeadSourceConnector` (types); `CSV_TEMPLATE_HEADERS` (string[] — cabeçalho canônico, fonte única); `csvConnector: LeadSourceConnector` com `parse(input: string): ParseResult`.

- [ ] **Step 1: Escrever `lib/integrations/types.ts`** (verbatim do spec §2):

```ts
export type RawLeadRecord = {
  externalCrmId: string | null;
  fullName: string;
  personType: "pf" | "pj";
  documentNumber: string | null;
  city: string | null;
  state: string | null;
  branchName: string;
  productName: string | null;
  funnelStage: string;
  leadStatus: string;
  temperature: string;
  nextAction: string | null;
  nextActionDate: string | null;
  origin: string | null;
  channel: string | null;
};

export type ParseIssue = { row: number; message: string };
export type ParseResult = { records: RawLeadRecord[]; issues: ParseIssue[] };

export type LeadSourceConnector = {
  key: string;
  label: string;
  parse: (input: string) => ParseResult;
};
```

- [ ] **Step 2: Teste falho `tests/integrations/csv-connector.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { csvConnector, CSV_TEMPLATE_HEADERS } from "@/lib/integrations/csv-connector";

const HEADER = CSV_TEMPLATE_HEADERS.join(",");

describe("csvConnector.parse", () => {
  it("mapeia uma linha válida com defaults e id externo", () => {
    const csv = `${HEADER}\nJoão Silva,pf,12345678900,Curitiba,PR,Curitiba,Evolve,,,,Ligar,2026-08-01,EXT-9,Indicação,WhatsApp`;
    const { records, issues } = csvConnector.parse(csv);
    expect(issues).toEqual([]);
    expect(records).toHaveLength(1);
    const r = records[0];
    expect(r.fullName).toBe("João Silva");
    expect(r.personType).toBe("pf");
    expect(r.branchName).toBe("Curitiba");
    expect(r.externalCrmId).toBe("EXT-9");
    expect(r.funnelStage).toBe("lead_generated"); // default (coluna vazia)
    expect(r.leadStatus).toBe("new");
    expect(r.temperature).toBe("warm");
    expect(r.nextActionDate).toBe("2026-08-01");
  });

  it("respeita aspas com vírgula/quebra de linha", () => {
    const csv = `${HEADER}\n"Silva, Maria",pj,,"São Paulo",SP,Curitiba,,,,,,,,,`;
    const { records } = csvConnector.parse(csv);
    expect(records[0].fullName).toBe("Silva, Maria");
    expect(records[0].personType).toBe("pj");
    expect(records[0].city).toBe("São Paulo");
  });

  it("linha sem obrigatório (nome/praca/tipo) vira ParseIssue e é pulada", () => {
    const csv = `${HEADER}\n,pf,,Curitiba,PR,Curitiba,,,,,,,,,\nJoão,xx,,,,,,,,,,,,,`;
    const { records, issues } = csvConnector.parse(csv);
    expect(records).toHaveLength(0);
    expect(issues.length).toBeGreaterThanOrEqual(2); // nome ausente; tipo inválido
  });

  it("valor inválido de CHECK (etapa_funil) vira ParseIssue e pula a linha", () => {
    const csv = `${HEADER}\nJoão,pf,,Curitiba,PR,Curitiba,,etapa_inexistente,,,,,,,`;
    const { records, issues } = csvConnector.parse(csv);
    expect(records).toHaveLength(0);
    expect(issues[0].message).toMatch(/etapa/i);
  });

  it("data inválida vira ParseIssue e pula a linha", () => {
    const csv = `${HEADER}\nJoão,pf,,Curitiba,PR,Curitiba,,,,,,2026-13-40,,,`;
    const { records, issues } = csvConnector.parse(csv);
    expect(records).toHaveLength(0);
    expect(issues[0].message).toMatch(/data/i);
  });
});
```

Run: `rtk proxy npx vitest run tests/integrations/csv-connector.test.ts` → FAIL.

- [ ] **Step 3: Implementar `lib/integrations/csv-connector.ts`**

Requisitos exatos:
- `export const CSV_TEMPLATE_HEADERS = ["nome_completo","tipo_pessoa","documento","cidade","estado","praca","produto","etapa_funil","status","temperatura","proximo_passo","data_proximo_passo","id_externo","origem","canal"];` (ordem canônica).
- Parser CSV RFC 4180 local (sem dependência): respeita aspas, `""` escapado, vírgula e `\n`/`\r\n` dentro de aspas. Primeira linha = cabeçalho; mapear por NOME de coluna (não por posição) — tolerar reordenação e colunas ausentes (campo vira default/null). Ignorar linhas totalmente vazias.
- Validação por linha (índice 1-based da linha de dados para `ParseIssue.row`):
  - `nome_completo` vazio → issue "Nome obrigatório", pula.
  - `tipo_pessoa` ∉ {pf,pj} → issue "Tipo de pessoa inválido", pula.
  - `praca` vazio → issue "Praça obrigatória", pula.
  - `etapa_funil`: vazio → default `lead_generated`; preenchido e ∉ CHECK → issue "Etapa de funil inválida", pula.
  - `status`: vazio → default `new`; ∉ CHECK → issue "Status inválido", pula.
  - `temperatura`: vazio → default `warm`; ∉ {cold,warm,hot} → issue "Temperatura inválida", pula.
  - `data_proximo_passo`: vazio → null; preenchido e não casa `^\d{4}-\d{2}-\d{2}$` OU mês/dia fora de faixa → issue "Data inválida", pula. (Validar faixa via checagem numérica de mês 1-12 e dia 1-31; NÃO usar `new Date(string)`.)
  - demais campos: string trim → null se vazia.
- Exportar `export const csvConnector: LeadSourceConnector = { key:"csv", label:"Arquivo CSV", parse };`.
- Definir as listas de valores válidos (`FUNNEL_STAGES`, `LEAD_STATUSES`, `TEMPERATURES`) como constantes locais espelhando os CHECKs de `leads`.

Run: `rtk proxy npx vitest run tests/integrations/csv-connector.test.ts` → PASS.

- [ ] **Step 4: Commit** `feat(integrations): conector CSV — tipos, parser RFC4180 e mapeamento`.

---

### Task 3: Serviço privilegiado `importLeads` (dedupe/upsert transacional + run + audit)

**Files:**
- Create: `lib/data/import-leads.ts`
- Test: `tests/data/import-leads.test.ts`

**Interfaces:**
- Consumes: `RawLeadRecord`/`ParseIssue` (Task 2); `getDb()` (Sql).
- Produces: `importLeads(db: Sql, input: { records: RawLeadRecord[]; issues?: ParseIssue[]; source: string; actorId: string | null }): Promise<ImportResult>` onde `ImportResult = { runId: string; total: number; created: number; updated: number; skipped: number; errors: ParseIssue[] }`.

**Lógica (dentro de `db.begin`):**
- Carregar mapas: `select id, lower(name) as name from public.branches` e `... from public.products` → `Map<lowerName, id>`.
- `created=updated=skipped=0`, `errors = [...(input.issues ?? [])]` (os issues de parsing já contam como skipped? — **decisão:** `input.issues` são linhas JÁ puladas no parse; somá-las a `skipped` e a `errors`. `records` são só as válidas). Portanto inicial `skipped = input.issues?.length ?? 0`.
- Para cada `r` de `records`:
  - `branchId = branchMap.get(r.branchName.toLowerCase())`; se ausente → `skipped++`, push `errors {row:-1, message:"Praça não encontrada: "+r.branchName}` (row-1 = pós-parse), `continue`.
  - `productId = r.productName ? productMap.get(r.productName.toLowerCase()) ?? null : null` (produto não encontrado → null, sem pular).
  - **dedupe**:
    - se `r.externalCrmId`: `const [existing] = await tx\`select id from public.leads where source=${input.source} and external_crm_id=${r.externalCrmId}\``;
    - senão se `r.documentNumber`: `const [existing] = await tx\`select id from public.leads where document_number=${r.documentNumber} and branch_id=${branchId} and source is not distinct from ${input.source}\``; (dedupe por documento na praça, mesma origem)
    - senão `existing = undefined`.
  - se `existing`: `UPDATE public.leads set full_name=..., person_type=..., document_number=..., city=..., state=..., product_id=..., funnel_stage=..., lead_status=..., temperature=..., next_action=..., next_action_date=..., origin=..., channel=..., external_crm_id=..., source=${input.source}, last_synced_at=now(), updated_at=now() where id=${existing.id}` (NÃO altera `branch_id` — preserva a praça original); `updated++`.
  - senão: `INSERT into public.leads (full_name, person_type, document_number, city, state, branch_id, product_id, funnel_stage, lead_status, temperature, next_action, next_action_date, origin, channel, external_crm_id, source, last_synced_at) values (...)`; `created++`.
- `status = errors.length===0 ? 'success' : (created+updated===0 ? 'failed' : 'partial')`.
- INSERT `integration_runs (source, kind, status, rows_total, rows_created, rows_updated, rows_skipped, errors, started_at, finished_at, user_id) values (${source}, 'lead_import', ${status}, ${records.length + skipped}, ${created}, ${updated}, ${skipped}, ${tx.json(errors)}, now(), now(), ${actorId})` returning id → `runId`.
- Audit dentro da tx (mirror commissions.ts): `insert into public.audit_logs (user_id, resource, resource_id, action, new_value) values (${actorId}, 'integration_runs', ${runId}, 'import', ${tx.json({source, created, updated, skipped})})`.
- retornar `{ runId, total: records.length + skipped, created, updated, skipped, errors }`.

- [ ] **Step 1: Teste falho `tests/data/import-leads.test.ts`** (harness postgres `sql` + tx, estilo `contributions.test.ts`). Seed: 1 praça "Import Praça" + 1 produto. Casos:
  - INSERT novo (external id EXT-100) → `created===1`; lead no banco com `source='csv'`, `external_crm_id='EXT-100'`, `last_synced_at` não-nulo.
  - Reimport do MESMO record (EXT-100, nome alterado) → `updated===1`, `created===0`; total de leads da praça continua 1; nome atualizado (dedupe idempotente).
  - Record sem external id mas com documento igual a um lead existente na praça → `updated===1` (fallback por documento).
  - Record com praça inexistente → `skipped>=1`, erro registrado, lead não criado.
  - `integration_runs` gravado com `user_id=actorId`, contagens corretas, `status` coerente.
  - UPDATE preserva `branch_id` original mesmo se o record trouxer outra praça.
  Usar um `actorId` de um auth.user de teste (criar como em commissions.test.ts).

- [ ] **Step 2: Rodar** → FAIL. **Step 3: Implementar `lib/data/import-leads.ts`** conforme a lógica acima (validar `input.source` ∈ non-empty; `PERSON`/defaults já vieram do conector). **Step 4: Rodar** → PASS.
- [ ] **Step 5: Commit** `feat(integrations): serviço importLeads — dedupe/upsert transacional + run + audit`.

---

### Task 4: Tela `/integracoes` — upload, resultado, histórico, template, nav

**Files:**
- Create: `app/(dashboard)/integracoes/page.tsx` (server)
- Create: `app/(dashboard)/integracoes/actions.ts` (`importLeadsAction`)
- Create: `app/(dashboard)/integracoes/upload-form.tsx` (client)
- Create: `app/(dashboard)/integracoes/template/route.ts` (GET template CSV)
- Modify: `components/dashboard/nav-items.ts` (adicionar Integrações)

**Interfaces:**
- Consumes: `importLeads` (Task 3), `csvConnector`+`CSV_TEMPLATE_HEADERS` (Task 2), `requireRole`/`getCurrentProfile`, `getDb`, `createServerSupabase`.

- [ ] **Step 1: nav** — em `components/dashboard/nav-items.ts` adicionar (após "Relatórios" ou junto de Configurações): `{ label: "Integrações", href: "/integracoes", enabled: true }`.

- [ ] **Step 2: `template/route.ts`** (GET):
```ts
import { CSV_TEMPLATE_HEADERS } from "@/lib/integrations/csv-connector";
import { getCurrentProfile } from "@/lib/auth/session";
export async function GET(): Promise<Response> {
  const profile = await getCurrentProfile();
  if (!profile || (profile.role !== "admin" && profile.role !== "direction")) {
    return new Response("Não autorizado", { status: 401 });
  }
  const example = ["João Silva","pf","12345678900","Curitiba","PR","Curitiba","Evolve","lead_generated","new","warm","Ligar para agendar","2026-08-01","EXT-1","Indicação","WhatsApp"];
  const body = "﻿" + CSV_TEMPLATE_HEADERS.join(",") + "\r\n" + example.map((c)=> /[",\n\r]/.test(c) ? `"${c.replace(/"/g,'""')}"` : c).join(",") + "\r\n";
  return new Response(body, { headers: { "Content-Type":"text/csv; charset=utf-8", "Content-Disposition":'attachment; filename="modelo-leads.csv"' } });
}
```

- [ ] **Step 3: `actions.ts`** — `importLeadsAction(prev, formData): Promise<ImportActionState>`:
  - `requireRole(["admin","direction"])` ANTES de qualquer `getDb()`; em `UNAUTHORIZED` → `{ error:"Sem permissão." }`.
  - `const file = formData.get("file");` validar `instanceof File` e nome `.csv`/tamanho>0 → senão `{ error:"Envie um arquivo CSV." }`.
  - `const text = await file.text();`
  - `const { records, issues } = csvConnector.parse(text);`
  - `const result = await importLeads(getDb(), { records, issues, source:"csv", actorId: profile.id });` (try/catch → `console.error` + `{ error:"Falha ao importar." }`).
  - `revalidatePath("/integracoes");` retornar `{ ok:true, result }` (result = ImportResult).
  - `ImportActionState = { ok?:true; error?:string; result?: ImportResult }`.

- [ ] **Step 4: `upload-form.tsx`** (client) — `useActionState(importLeadsAction, {})`; `<form action={formAction}>` com `<input type="file" name="file" accept=".csv">` + `<Button type="submit" disabled={pending}>Importar</Button>` (usar `useFormStatus`). Ao `state.ok`, mostrar resumo: `${result.created} criados · ${result.updated} atualizados · ${result.skipped} ignorados`; se `result.errors.length` listar as primeiras N mensagens (`text-[12px] text-[var(--danger)]`). `state.error` em `--danger`.

- [ ] **Step 5: `page.tsx`** (server):
  - `const profile = await getCurrentProfile(); const allowed = profile?.role === "admin" || profile?.role === "direction";` se `!allowed` → `Panel` com `EmptyState "Acesso restrito"` (página alcançável mas sem conteúdo operacional).
  - Se allowed: `const supabase = await createServerSupabase();` carregar histórico `supabase.from("integration_runs").select("id,source,status,rows_total,rows_created,rows_updated,rows_skipped,started_at").order("started_at",{ascending:false}).limit(50)` (`.error`-checado → EmptyState de erro).
  - Layout `p-6 flex flex-col gap-4`: `Panel "Importar leads (CSV)"` com um parágrafo do template (lista `CSV_TEMPLATE_HEADERS` + botão/anchor "Baixar modelo" → `/integracoes/template`) + `<UploadForm/>`. `Panel "Histórico de sincronizações"` com `DataTable` (Data via `formatDateBR`/hora, Origem, Status via `Chip` tone success/warning/neutral, Total, Criados, Atualizados, Ignorados; `Number()` nas contagens). `EmptyState "Nenhuma sincronização"` se vazio.
  - LEI VISUAL; pt-BR; sem hex/emoji.

- [ ] **Step 6: Verificar** `rtk proxy npm run typecheck` e `rtk proxy npm run build` (rotas `/integracoes` e `/integracoes/template` registradas). `rtk proxy npx vitest run` verde.
- [ ] **Step 7: Commit** `feat(integrations): tela /integracoes — upload CSV, resultado e histórico`.

---

### Task 5: Gate final M6

- [ ] **Step 1:** `rtk proxy npx supabase db reset` (0001..0010 + seed) — confirmar 0010 aplicada.
- [ ] **Step 2:** `rtk proxy npx vitest run` → suíte verde (inclui novos testes).
- [ ] **Step 3:** `rtk proxy npm run typecheck` + `rtk proxy npm run build` limpos (rotas `/integracoes`, `/integracoes/template`).
- [ ] **Step 4: E2E browser real** (seed praça "Curitiba"; ver gate M5 p/ seed admin): login admin → `/integracoes` → baixar modelo (conferir CSV) → subir um CSV com 2 leads novos (1 com id_externo, 1 sem) → conferir "2 criados"; conferir no banco os leads com `source='csv'`/`last_synced_at`; **reimportar o MESMO CSV** → conferir "2 atualizados, 0 criados" (dedupe) e que a contagem de leads da praça não dobrou; subir um CSV com uma linha de praça inexistente → "ignorados ≥1" + erro listado; conferir o histórico de runs na tela. Verificar que um usuário executivo NÃO vê conteúdo em `/integracoes` (acesso restrito). Screenshots: `m6-integracoes.png`, `m6-import-resultado.png`.
- [ ] **Step 5: Review final** — `scripts/review-package <base> HEAD`; revisão inline opus cobrindo: `requireRole` antes de `getDb` na action; import transacional + audit c/ ator; dedupe idempotente; import NÃO toca metas/comissões/aportes; RLS `integration_runs` (admin+diretoria); `.error`/`Number()`/datas-de-string; LEI VISUAL; template = mesma constante do conector. Fix wave se necessário.
- [ ] **Step 6: Merge + deploy** — `finishing-a-development-branch`: ff `feat/m6-integracao` → `main` + push. Aplicar **0010 no REMOTO** via pooler psql (`alter table leads ...` + `create table integration_runs` + índice + RLS — conferir). Smoke prod: `/integracoes`→307; `/integracoes/template` sem auth →401.
- [ ] **Step 7:** Atualizar ledger `.superpowers/sdd/progress.md` e memória: **M6 COMPLETO**.

---

## Self-Review (feita)

**1. Spec coverage:** proveniência `source`/`last_synced_at` + índice dedupe + `integration_runs`/RLS (Task 1) ✓; interface de conector + CSV parse/map/validação (Task 2) ✓; `importLeads` dedupe/upsert/transacional/run/audit/admin+diretoria (Task 3) ✓; tela upload+resultado+histórico+template+nav (Task 4) ✓; reimport não duplica (Task 3 teste + Task 5 E2E) ✓; RLS provada (Task 1) ✓; produção com 0010 (Task 5) ✓; import só toca leads (Task 3 lógica — sem writes em outras tabelas) ✓.
**2. Placeholders:** migration e conector com código/constantes exatas; `importLeads` e a tela especificados por SQL/campos/contrato concretos.
**3. Type consistency:** `RawLeadRecord`/`ParseResult`/`ImportResult` usados uniformemente entre Tasks 2-4; `CSV_TEMPLATE_HEADERS` é a fonte única (conector + template route); `source:'csv'` constante em todo o fluxo.

## Riscos / decisões de execução

- **gen types**: regenerar `types.ts` após 0010 (Task 1 Step 3); se o CLI poluir o arquivo, o typecheck/gate detecta.
- **Dedupe por documento**: só dentro da mesma praça e mesma origem (evita colidir leads homônimos entre praças). Documentado na lógica.
- **Update preserva praça**: um reimport nunca move o lead de praça (evita "roubo" entre praças); se o CSV divergir, mantém a original (o teste cobre).
