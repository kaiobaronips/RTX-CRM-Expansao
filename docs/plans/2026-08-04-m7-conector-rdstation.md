# M7 — Fundação de Conectores Remotos + RD Station CRM Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Buscar contatos do RD Station CRM (via API, gated por env) e ingeri-los como leads pela pipeline do M6 (`importLeads` + `integration_runs`), com um botão "Sincronizar" e praça-alvo em `/integracoes`, sobre uma fundação de conector remoto reusável.

**Architecture:** Uma interface `RemoteLeadConnector` + um `HttpGet` injetável (fetch-like) formam a fundação, ao lado do `csvConnector` do M6. O `rdStationConnector` pagina a API do RD Station e mapeia contatos para `RawLeadRecord`. Um serviço fino `syncRemoteConnector` reusa `importLeads` (source='rdstation', dedupe idempotente). A tela `/integracoes` ganha um painel com select de praça + botão Sincronizar.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5, Supabase (Postgres+RLS), `postgres` (tx). Nenhuma dependência nova.

## Global Constraints

- pt-BR na UI; banco inglês/snake_case. **LEI VISUAL:** radius 0, sem sombras, sem hex literal (só `var(--...)`), sem emoji/gradiente/badge fora de `Chip`/`SemaforoChip`.
- **Segurança:** ingestão é caminho privilegiado — `requireRole(["admin","direction"])` ANTES de `getDb()`; ingestão via `importLeads(getDb(), ...)` (reuso M6, transacional + audit). **Token do RD Station NUNCA logado** nem exposto em erro ao usuário.
- **Gated por env:** `RDSTATION_CRM_TOKEN`. `isConfigured()` false → ação responde "Conector RD Station não configurado (defina RDSTATION_CRM_TOKEN).". Nenhum teste faz rede (HTTP injetado/fake).
- **Datas:** derivar/comparar `YYYY-MM-DD` por string; nunca `new Date(stringDeData)`. **Números:** `Number(...)` em coluna numérica; `.error` checado em toda leitura Supabase.
- **Sem migration** — `leads.source`/`external_crm_id`, `integration_runs` e o índice `leads_source_external_uidx` já existem (M6). Nada a aplicar no remoto.
- **Não quebrar o M6:** `LeadSourceConnector`/`csvConnector`/`importLeads`/tela CSV permanecem intactos; só adicionar ao lado.
- Testes com `fileParallelism:false` (já configurado). Comandos: `rtk proxy npx vitest run <arquivo>`, `rtk proxy npm run typecheck`, `rtk proxy npm run build`.

## Interfaces existentes (consumir, não recriar)

- `lib/integrations/types.ts` (M6): `RawLeadRecord` (campos: `externalCrmId, fullName, personType('pf'|'pj'), documentNumber, city, state, branchName, productName, funnelStage, leadStatus, temperature, nextAction, nextActionDate, origin, channel`), `ParseIssue = { row: number; message: string }`, `ParseResult = { records: RawLeadRecord[]; issues: ParseIssue[] }`. **Adicionar** os tipos remotos NESTE arquivo.
- `lib/data/import-leads.ts` (M6): `importLeads(db: Sql, input: { records: RawLeadRecord[]; issues?: ParseIssue[]; source: string; actorId: string | null }): Promise<ImportResult>`; `ImportResult = { runId: string; total: number; created: number; updated: number; skipped: number; errors: ParseIssue[] }`. Dedupe por `(source, external_crm_id)`.
- `lib/auth/session`: `requireRole(roles)` (lança `Error("UNAUTHORIZED")`), `getCurrentProfile()` (`{ id, role, ... } | null`, `role: "admin"|"direction"|"executive"`). `lib/db` `getDb(): Sql`. `lib/supabase/server` `createServerSupabase()`.
- Padrão da ação privilegiada + estado: `app/(dashboard)/integracoes/actions.ts` `importLeadsAction` (requireRole→getDb→importLeads; `ImportActionState = { ok?: true; error?: string; result?: ImportResult }`). Padrão do form client: `app/(dashboard)/integracoes/upload-form.tsx` (`useActionState`/`useFormStatus`, `MAX_ERRORS_SHOWN=10`, mostra `${created} criados · ${updated} atualizados · ${skipped} ignorados` + `result.errors.slice(0,10)`).
- Padrão do env-gated sender (referência de estilo): `lib/email/resend.ts` (`getEmailSender()` lê `process.env` por chamada → null quando não configurado). O teste de gating salva/restaura env por caso: `tests/email/resend.test.ts`.
- `components/ui/*`: `Panel`, `Button`, `EmptyState`. `app/(dashboard)/integracoes/page.tsx`: `allowed = admin|direction`, carrega `integration_runs` (histórico) via `createServerSupabase`.

---

### Task 1: Fundação de conector remoto + conector RD Station (TDD, HTTP injetado)

**Files:**
- Modify: `lib/integrations/types.ts` (adicionar tipos remotos)
- Create: `lib/integrations/http.ts` (`defaultHttpGet`)
- Create: `lib/integrations/rdstation-connector.ts`
- Create: `lib/integrations/remote-registry.ts`
- Test: `tests/integrations/rdstation-connector.test.ts`

**Interfaces:**
- Produces:
  - (types.ts) `HttpResponse = { status: number; ok: boolean; json(): Promise<unknown>; text(): Promise<string> }`; `HttpGet = (url: string) => Promise<HttpResponse>`; `RemoteLeadConnector = { key: string; label: string; isConfigured(): boolean; fetchLeads(opts: { branchName: string; httpGet?: HttpGet }): Promise<ParseResult> }`.
  - (http.ts) `defaultHttpGet: HttpGet`.
  - (rdstation-connector.ts) `rdStationConnector: RemoteLeadConnector` (key `"rdstation"`, label `"RD Station CRM"`).
  - (remote-registry.ts) `REMOTE_CONNECTORS: RemoteLeadConnector[]`; `getRemoteConnector(key: string): RemoteLeadConnector | undefined`.

- [ ] **Step 1: Adicionar tipos em `lib/integrations/types.ts`** (append, sem tocar no que existe):

```ts
export type HttpResponse = {
  status: number;
  ok: boolean;
  json(): Promise<unknown>;
  text(): Promise<string>;
};
export type HttpGet = (url: string) => Promise<HttpResponse>;

export type RemoteLeadConnector = {
  key: string; // vira integration_runs.source e leads.source (ex.: 'rdstation')
  label: string;
  isConfigured(): boolean;
  fetchLeads(opts: { branchName: string; httpGet?: HttpGet }): Promise<ParseResult>;
};
```

- [ ] **Step 2: Criar `lib/integrations/http.ts`**:

```ts
import type { HttpGet } from "@/lib/integrations/types";

/** Wrapper do fetch global para produção; os testes injetam um fake (sem rede). */
export const defaultHttpGet: HttpGet = async (url: string) => {
  const res = await fetch(url);
  return {
    status: res.status,
    ok: res.ok,
    json: () => res.json(),
    text: () => res.text(),
  };
};
```

- [ ] **Step 3: Escrever o teste falho `tests/integrations/rdstation-connector.test.ts`** (HTTP fake, sem rede):

```ts
import { describe, it, expect, afterEach } from "vitest";
import { rdStationConnector } from "@/lib/integrations/rdstation-connector";
import type { HttpGet, HttpResponse } from "@/lib/integrations/types";

const ORIG = process.env.RDSTATION_CRM_TOKEN;
afterEach(() => {
  if (ORIG === undefined) delete process.env.RDSTATION_CRM_TOKEN;
  else process.env.RDSTATION_CRM_TOKEN = ORIG;
});

function jsonResponse(body: unknown, status = 200): HttpResponse {
  return { status, ok: status >= 200 && status < 300, json: async () => body, text: async () => JSON.stringify(body) };
}

// httpGet fake paginado: página 1 com 2 contatos, página 2 vazia
function pagedHttpGet(pages: Record<number, unknown>): HttpGet {
  return async (url: string) => {
    const m = url.match(/[?&]page=(\d+)/);
    const page = m ? Number(m[1]) : 1;
    return jsonResponse(pages[page] ?? []);
  };
}

describe("rdStationConnector.isConfigured", () => {
  it("false sem RDSTATION_CRM_TOKEN", () => {
    delete process.env.RDSTATION_CRM_TOKEN;
    expect(rdStationConnector.isConfigured()).toBe(false);
  });
  it("true com token", () => {
    process.env.RDSTATION_CRM_TOKEN = "tok_123";
    expect(rdStationConnector.isConfigured()).toBe(true);
  });
});

describe("rdStationConnector.fetchLeads", () => {
  it("mapeia contatos da página para RawLeadRecord com a praça-alvo", async () => {
    process.env.RDSTATION_CRM_TOKEN = "tok_123";
    const httpGet = pagedHttpGet({
      1: [
        { id: "c1", name: "João Silva" },
        { id: "c2", name: "Beta Ltda" },
      ],
      2: [],
    });
    const { records, issues } = await rdStationConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(issues).toEqual([]);
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      externalCrmId: "c1",
      fullName: "João Silva",
      branchName: "Curitiba",
      personType: "pf",
      funnelStage: "lead_generated",
      leadStatus: "new",
      temperature: "warm",
    });
  });

  it("contato sem nome vira issue e é pulado", async () => {
    process.env.RDSTATION_CRM_TOKEN = "tok_123";
    const httpGet = pagedHttpGet({ 1: [{ id: "c1", name: "" }, { id: "c2", name: "Ok" }], 2: [] });
    const { records, issues } = await rdStationConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(records).toHaveLength(1);
    expect(records[0].fullName).toBe("Ok");
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });

  it("contato sem id vira issue e é pulado (sem id não há dedupe)", async () => {
    process.env.RDSTATION_CRM_TOKEN = "tok_123";
    const httpGet = pagedHttpGet({ 1: [{ name: "Sem Id" }], 2: [] });
    const { records, issues } = await rdStationConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(records).toHaveLength(0);
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });

  it("HTTP não-2xx gera issue e para a paginação", async () => {
    process.env.RDSTATION_CRM_TOKEN = "tok_123";
    const httpGet: HttpGet = async () => jsonResponse({ error: "unauthorized" }, 401);
    const { records, issues } = await rdStationConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(records).toHaveLength(0);
    expect(issues[0].message).toMatch(/401/);
  });

  it("respeita envelope { contacts: [...] } além de array puro", async () => {
    process.env.RDSTATION_CRM_TOKEN = "tok_123";
    const httpGet = pagedHttpGet({ 1: { contacts: [{ id: "c9", name: "Env" }] }, 2: { contacts: [] } });
    const { records } = await rdStationConnector.fetchLeads({ branchName: "Maringá", httpGet });
    expect(records).toHaveLength(1);
    expect(records[0].branchName).toBe("Maringá");
  });
});
```

Run: `rtk proxy npx vitest run tests/integrations/rdstation-connector.test.ts` → FAIL.

- [ ] **Step 4: Implementar `lib/integrations/rdstation-connector.ts`**. Requisitos:
  - `import { defaultHttpGet } from "@/lib/integrations/http";` e os tipos de `@/lib/integrations/types`.
  - `const BASE = "https://crm.rdstation.com/api/v1/contacts";` `const LIMIT = 200;` `const MAX_PAGES = 50;`
  - `function isConfigured(): boolean { const t = process.env.RDSTATION_CRM_TOKEN; return typeof t === "string" && t.trim() !== ""; }` (lê env por chamada — como `resend.ts`).
  - `function extractContacts(body: unknown): unknown[]` — `Array.isArray(body) ? body : Array.isArray((body as { contacts?: unknown[] })?.contacts) ? (body as { contacts: unknown[] }).contacts : []`.
  - `async function fetchLeads({ branchName, httpGet = defaultHttpGet }): Promise<ParseResult>`:
    - `const token = process.env.RDSTATION_CRM_TOKEN ?? "";` `const records: RawLeadRecord[] = []; const issues: ParseIssue[] = [];`
    - laço `for (let page = 1; page <= MAX_PAGES; page++)`:
      - `const url = \`${BASE}?token=${encodeURIComponent(token)}&page=${page}&limit=${LIMIT}\`;`
      - `const res = await httpGet(url);` se `!res.ok` → `issues.push({ row: -1, message: \`RD Station retornou HTTP ${res.status}\` }); break;`
      - `const body = await res.json(); const contacts = extractContacts(body);` se `contacts.length === 0` → `break;`
      - para cada `raw` (índice `i`, 0-based dentro da página): `const c = raw as Record<string, unknown>;`
        - `const id = c.id ?? c._id;` se `!id` → `issues.push({ row: (page-1)*LIMIT + i + 1, message: "Contato sem id" }); continue;`
        - `const name = String(c.name ?? "").trim();` se `name === ""` → `issues.push({ row: ..., message: "Contato sem nome" }); continue;`
        - montar `RawLeadRecord`: `externalCrmId: String(id)`, `fullName: name`, `personType: "pf"`, `documentNumber: strOrNull(c.cpf ?? c.cnpj ?? c.document)`, `city: strOrNull(c.city)`, `state: strOrNull(c.state)`, `branchName`, `productName: null`, `funnelStage: "lead_generated"`, `leadStatus: "new"`, `temperature: "warm"`, `nextAction: null`, `nextActionDate: null`, `origin: strOrNull(c.source) ?? "RD Station"`, `channel: null`. `push`.
      - se `contacts.length < LIMIT` → `break;` (última página).
    - `return { records, issues };`
  - helper `function strOrNull(v: unknown): string | null { const s = typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim(); return s === "" ? null : s; }`
  - `export const rdStationConnector: RemoteLeadConnector = { key: "rdstation", label: "RD Station CRM", isConfigured, fetchLeads };`
  - **Nunca** logar `token`.
  - NOTA (comentário no arquivo): os nomes exatos dos campos de documento/cidade/estado/fonte do RD Station podem variar por conta; o mapeamento acima é tolerante (ausência → null) e deve ser confirmado contra uma resposta real — a forma do envelope e de `id`/`name` é o essencial.

Run: `rtk proxy npx vitest run tests/integrations/rdstation-connector.test.ts` → PASS.

- [ ] **Step 5: Criar `lib/integrations/remote-registry.ts`**:

```ts
import type { RemoteLeadConnector } from "@/lib/integrations/types";
import { rdStationConnector } from "@/lib/integrations/rdstation-connector";

export const REMOTE_CONNECTORS: RemoteLeadConnector[] = [rdStationConnector];

export function getRemoteConnector(key: string): RemoteLeadConnector | undefined {
  return REMOTE_CONNECTORS.find((c) => c.key === key);
}
```

- [ ] **Step 6: Verificar** `rtk proxy npm run typecheck`. **Step 7: Commit** `feat(integrations): fundação de conector remoto + conector RD Station CRM`.

---

### Task 2: Serviço `syncRemoteConnector` (reusa importLeads, idempotente)

**Files:**
- Create: `lib/data/sync-connector.ts`
- Test: `tests/data/sync-connector.test.ts`

**Interfaces:**
- Consumes: `RemoteLeadConnector` (Task 1); `importLeads`/`ImportResult` (M6).
- Produces: `syncRemoteConnector(input: { connector: RemoteLeadConnector; branchName: string; db: Sql; actorId: string | null }): Promise<ImportResult>`.

- [ ] **Step 1: Teste falho `tests/data/sync-connector.test.ts`** (DB + connector fake, sem rede) — harness postgres `sql` estilo `tests/data/import-leads.test.ts`. Seed 1 praça "Sync Praça" (`insert into public.branches (name, state, tier, status, start_date) values ('Sync Praça','PR','A','active','2026-01-01')`) + admin actor (auth.users + profile admin). Connector fake:

```ts
import type { RemoteLeadConnector } from "@/lib/integrations/types";
function fakeConnector(records, issues = []): RemoteLeadConnector {
  return { key: "rdstation", label: "RD Station CRM", isConfigured: () => true, fetchLeads: async () => ({ records, issues }) };
}
```
Casos:
  - sync cria leads: `records = [{ externalCrmId:"RD-1", fullName:"Ana", personType:"pf", documentNumber:null, city:null, state:null, branchName:"Sync Praça", productName:null, funnelStage:"lead_generated", leadStatus:"new", temperature:"warm", nextAction:null, nextActionDate:null, origin:"RD Station", channel:null }]` → `syncRemoteConnector({ connector: fakeConnector(records), branchName:"Sync Praça", db: sql, actorId })` → `result.created === 1`; lead no banco com `source='rdstation'`, `external_crm_id='RD-1'`; `integration_runs` com `source='rdstation'`.
  - **idempotência**: rodar de novo o MESMO record (nome alterado) → `result.updated === 1`, `created === 0`; total de leads da praça continua 1.
  - Limpar leads/integration_runs/branch/user no `afterAll`.

- [ ] **Step 2: Rodar** → FAIL. **Step 3: Implementar `lib/data/sync-connector.ts`**:

```ts
import type { Sql } from "postgres";
import type { RemoteLeadConnector } from "@/lib/integrations/types";
import { importLeads, type ImportResult } from "@/lib/data/import-leads";

export async function syncRemoteConnector(input: {
  connector: RemoteLeadConnector;
  branchName: string;
  db: Sql;
  actorId: string | null;
}): Promise<ImportResult> {
  const { records, issues } = await input.connector.fetchLeads({ branchName: input.branchName });
  return importLeads(input.db, {
    records,
    issues,
    source: input.connector.key,
    actorId: input.actorId,
  });
}
```

Run: `rtk proxy npx vitest run tests/data/sync-connector.test.ts` → PASS. `rtk proxy npm run typecheck`.

- [ ] **Step 4: Commit** `feat(integrations): syncRemoteConnector — reusa importLeads (idempotente)`.

---

### Task 3: Ação `syncRdStationAction` + painel RD Station em `/integracoes`

**Files:**
- Modify: `app/(dashboard)/integracoes/actions.ts` (add `syncRdStationAction`)
- Create: `app/(dashboard)/integracoes/rdstation-sync-form.tsx` (client)
- Modify: `app/(dashboard)/integracoes/page.tsx` (painel "RD Station CRM")

**Interfaces:**
- Consumes: `rdStationConnector` (Task 1), `syncRemoteConnector` (Task 2), `importLeads`'s `ImportResult`.
- Produces: `syncRdStationAction(prev, formData): Promise<SyncActionState>`; `SyncActionState = { ok?: true; error?: string; result?: ImportResult }`.

- [ ] **Step 1: `actions.ts` — add** (o arquivo já importa `requireRole`, `getDb`, `revalidatePath`, `ImportResult`; adicionar imports de `rdStationConnector` de `@/lib/integrations/rdstation-connector`, `syncRemoteConnector` de `@/lib/data/sync-connector`, e `createServerSupabase` de `@/lib/supabase/server`):

```ts
export type SyncActionState = { ok?: true; error?: string; result?: ImportResult };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Sync de CRM externo é caminho privilegiado: requireRole ANTES de getDb(). */
export async function syncRdStationAction(
  _prev: SyncActionState,
  formData: FormData,
): Promise<SyncActionState> {
  let actorId: string;
  try {
    const profile = await requireRole(["admin", "direction"]);
    actorId = profile.id;
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") return { error: "Sem permissão." };
    throw err;
  }

  const branchId = String(formData.get("branchId") ?? "").trim();
  if (!UUID_RE.test(branchId)) return { error: "Escolha uma praça de destino." };

  const supabase = await createServerSupabase();
  const { data: branch, error: branchErr } = await supabase
    .from("branches").select("name").eq("id", branchId).single();
  if (branchErr || !branch) return { error: "Escolha uma praça de destino." };

  if (!rdStationConnector.isConfigured()) {
    return { error: "Conector RD Station não configurado (defina RDSTATION_CRM_TOKEN)." };
  }

  try {
    const result = await syncRemoteConnector({
      connector: rdStationConnector,
      branchName: branch.name,
      db: getDb(),
      actorId,
    });
    revalidatePath("/integracoes");
    return { ok: true, result };
  } catch (err) {
    console.error("syncRdStationAction falhou:", err); // NUNCA logar o token
    return { error: "Falha ao sincronizar com o RD Station." };
  }
}
```

- [ ] **Step 2: `rdstation-sync-form.tsx`** (client) — mirror `upload-form.tsx`: `"use client"`, `useActionState(syncRdStationAction, {})`, `MAX_ERRORS_SHOWN = 10`, inner `SubmitButton` (`useFormStatus`, "Sincronizando…"/"Sincronizar"). Props `{ branches: { id: string; name: string }[] }`. Form: `<select name="branchId">` com `<option value="">Praça de destino…</option>` + branches, e o `SubmitButton`. Ao `state.ok && state.result`: `${result.created} criados · ${result.updated} atualizados · ${result.skipped} ignorados` (`text-[14px] text-[var(--text)]`) + `result.errors.slice(0, MAX_ERRORS_SHOWN)` em `<li className="text-[12px] text-[var(--danger)]">` (com `issue.row >= 0 ? \`Linha ${issue.row}: \` : ""` + `issue.message`). `state.error` em `--danger`. Usar `SELECT_CLASS` local (copiar do padrão do projeto: `"h-8 px-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[14px] focus:outline-none focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1"`). LEI VISUAL.
- [ ] **Step 3: `page.tsx`** — no ramo `allowed` (admin/diretoria), carregar praças: `const branchesRes = await supabase.from("branches").select("id,name").order("name");` (`.error` → array vazio). Adicionar, ANTES do `Panel "Histórico de sincronizações"`, um `Panel "RD Station CRM"` com um parágrafo curto pt-BR ("Importe contatos do RD Station CRM para uma praça. Requer RDSTATION_CRM_TOKEN configurado.") + `<RdStationSyncForm branches={dialogBranches} />` (import do novo componente). Mantém o painel de CSV e o histórico como estão.
- [ ] **Step 4: Verificar** `rtk proxy npm run typecheck` + `rtk proxy npm run build` (rota `/integracoes` compila) + `rtk proxy npx vitest run` (verde). **Step 5: Commit** `feat(integracoes): painel RD Station — sync por praça (gated)`.

---

### Task 4: Gate final M7

- [ ] **Step 1:** `rtk proxy npx supabase db reset` (0001..0012 — **sem migration nova no M7**; confirmar que nada quebrou).
- [ ] **Step 2:** `rtk proxy npx vitest run` → suíte verde (inclui rdstation-connector + sync-connector). Se falha transitória de conexão pós-reset no `afterAll`, reexecutar uma vez.
- [ ] **Step 3:** `rtk proxy npm run typecheck` + `rtk proxy npm run build` limpos (`/integracoes`).
- [ ] **Step 4: E2E browser real** (seed admin `admin@rtx.local`/`Admin@12345` + praça "Curitiba"; ver gate M6): login admin → `/integracoes` → conferir o painel "RD Station CRM" com select de praça + "Sincronizar". **Sem `RDSTATION_CRM_TOKEN`**: escolher Curitiba + Sincronizar → conferir "Conector RD Station não configurado (defina RDSTATION_CRM_TOKEN)." (gate). Verificar que um executivo (`exec@rtx.local`) NÃO vê o painel (mesmo gate `allowed` do CSV). O caminho feliz de ingestão é coberto pelos testes unitários (sync-connector com connector fake → importLeads real → integration_runs). (Opcional, se o Kaio fornecer um `RDSTATION_CRM_TOKEN` real: setar no `.env.local`, sincronizar Curitiba e conferir leads reais importados + linha no histórico com source rdstation.) Screenshots: `m7-rdstation-panel.png`, `m7-gated.png`.
- [ ] **Step 5: Review final** — `scripts/review-package <base> HEAD`; revisão inline opus cobrindo: token nunca logado (nem em erro); `requireRole` antes de `getDb`; gating `isConfigured()`; paginação com `MAX_PAGES` (anti-runaway) + para em não-2xx; mapeamento tolerante (ausência→null, sem id/nome→skip); `syncRemoteConnector` reusa `importLeads` (idempotente, source='rdstation'); `.error`/`Number()`; LEI VISUAL; nenhuma rede nos testes; M6 (CSV) intacto. Fix wave se necessário.
- [ ] **Step 6: Merge + deploy** — `finishing-a-development-branch`: ff `feat/m7-rdstation` → `main` + push. **Sem migration remota** (schema inalterado). Documentar `RDSTATION_CRM_TOKEN` no `.env.local` (comentado) e instruir setar no Vercel para ativar. Smoke prod: `/integracoes` → 307.
- [ ] **Step 7:** Atualizar ledger `.superpowers/sdd/progress.md` e memória: **M7 COMPLETO**. Registrar que o sync real depende de `RDSTATION_CRM_TOKEN` no Vercel; próximos vendors (HubSpot/Pipedrive/Salesforce) = marcos finos sobre a fundação.

---

## Self-Review (feita)

**1. Spec coverage:** fundação `RemoteLeadConnector`+`HttpGet`/`defaultHttpGet`+registro sem quebrar CSV (Task 1) ✓; `rdStationConnector` paginado/mapeado/gated/token-não-logado (Task 1) ✓; `syncRemoteConnector` reusa importLeads idempotente (Task 2) ✓; painel /integracoes select praça+Sincronizar+resultado+gate (Task 3) ✓; histórico source='rdstation' (herdado do M6, sem código novo) ✓; sem migration (Task 4) ✓; testes sem rede (Tasks 1/2) ✓; gate + env doc + smoke (Task 4) ✓.
**2. Placeholders:** types/http/registro/connector/serviço com código completo; ação com código completo; UI especificada por contrato/campos concretos espelhando `upload-form.tsx`. Os nomes de campo do RD Station são tolerantes por design (não são placeholder — o essencial `id`/`name`/envelope está fixado e testado).
**3. Type consistency:** `RemoteLeadConnector`/`HttpGet`/`ParseResult` idênticos entre Tasks 1/2/3; `syncRemoteConnector({connector,branchName,db,actorId})` idem Tasks 2/3; `ImportResult`/`SyncActionState` idem Tasks 3; `rdStationConnector.key='rdstation'` = source em toda a trilha.

## Riscos / decisões de execução

- **Campos do RD Station**: `id`/`name`/envelope fixados e testados; documento/cidade/estado/fonte tolerantes (ausência→null) — confirmar contra resposta real quando houver token, sem bloquear.
- **E2E sem token**: valida UI + gating; caminho feliz por teste unitário (connector fake + importLeads real). Sync real fica para quando o Kaio fornecer `RDSTATION_CRM_TOKEN`.
- **Sem migration**: M7 não toca schema — nada a aplicar no remoto (diferente de M6/M5.2/M5.3).
