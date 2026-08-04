# M7.2 — Conector Pipedrive Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Buscar contatos (Persons) do Pipedrive via API (gated por env) e ingeri-los como leads pela pipeline do M6/M7, com a ação/form de sync generalizados por registry (RD Station + Pipedrive), sem migration.

**Architecture:** Um `pipedriveConnector` implementa `RemoteLeadConnector` (paginação por `next_start` do Pipedrive). A ação e o form de sync do M7 (específicos do RD Station) são generalizados para serem dirigidos pelo `remote-registry`, e `/integracoes` renderiza um painel por conector registrado.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5, Supabase (Postgres+RLS). Nenhuma dependência nova.

## Global Constraints

- pt-BR na UI; **LEI VISUAL:** radius 0, sem sombras, só `var(--...)` (nunca hex), sem emoji/badge fora de `Chip`/`SemaforoChip`.
- **Segurança:** ingestão privilegiada — `requireRole(["admin","direction"])` ANTES de `getDb()`. **Token Pipedrive NUNCA logado** (nem em erro). Env-gated: `PIPEDRIVE_API_TOKEN`; `isConfigured()` false → "Conector Pipedrive não configurado.". Testes sem rede (HTTP fake).
- **Sem migration** — reusa `leads.source`/`external_crm_id` + `integration_runs` + `importLeads` (M6) + `RemoteLeadConnector`/`HttpGet`/`syncRemoteConnector`/`getRemoteConnector` (M7).
- **Não quebrar** o M6 (CSV) nem o M7 (RD Station connector/serviço) — a generalização substitui só a AÇÃO e o FORM específicos do RD Station, mantendo o comportamento.
- `.error`/`Number()` checados. Testes `fileParallelism:false` (já configurado). Comandos: `rtk proxy npx vitest run <arquivo>`, `rtk proxy npm run typecheck`, `rtk proxy npm run build`.

## Interfaces existentes (consumir)

- `lib/integrations/types.ts`: `RawLeadRecord` (campos: `externalCrmId, fullName, personType('pf'|'pj'), documentNumber, city, state, branchName, productName, funnelStage, leadStatus, temperature, nextAction, nextActionDate, origin, channel`), `ParseIssue = { row: number; message: string }`, `ParseResult = { records; issues }`, `HttpGet = (url) => Promise<HttpResponse>`, `RemoteLeadConnector = { key; label; isConfigured(): boolean; fetchLeads({ branchName, httpGet? }): Promise<ParseResult> }`.
- `lib/integrations/http.ts`: `defaultHttpGet: HttpGet`.
- `lib/integrations/rdstation-connector.ts` (M7): `rdStationConnector` — TEMPLATE do Pipedrive; contém um helper `strOrNull` local (a extrair p/ util compartilhado na Task 1).
- `lib/integrations/remote-registry.ts` (M7): `REMOTE_CONNECTORS: RemoteLeadConnector[]`, `getRemoteConnector(key)`.
- `lib/data/sync-connector.ts` (M7): `syncRemoteConnector({ connector, branchName, db, actorId }): Promise<ImportResult>`.
- `app/(dashboard)/integracoes/actions.ts` (M7): `syncRdStationAction` + `SyncActionState = { ok?: true; error?: string; result?: ImportResult }` + `UUID_RE`. Importa `requireRole`, `getDb`, `createServerSupabase`, `rdStationConnector`, `syncRemoteConnector`.
- `app/(dashboard)/integracoes/rdstation-sync-form.tsx` (M7): TEMPLATE do form genérico (`useActionState`/`useFormStatus`, `MAX_ERRORS_SHOWN=10`, `SELECT_CLASS`, display de resultado).
- `app/(dashboard)/integracoes/page.tsx` (M7): ramo `allowed` (admin/diretoria) carrega `syncBranches` e renderiza `Panel "RD Station CRM"` com `<RdStationSyncForm branches={syncBranches} />` entre o CSV e o histórico.

---

### Task 1: Conector Pipedrive + util `strOrNull` compartilhado (TDD, HTTP fake)

**Files:**
- Create: `lib/integrations/connector-utils.ts` (`strOrNull`)
- Create: `lib/integrations/pipedrive-connector.ts`
- Modify: `lib/integrations/rdstation-connector.ts` (importar `strOrNull` do util em vez do local)
- Modify: `lib/integrations/remote-registry.ts` (registrar `pipedriveConnector`)
- Test: `tests/integrations/pipedrive-connector.test.ts`

**Interfaces:**
- Produces: `strOrNull(v: unknown): string | null` (connector-utils.ts); `pipedriveConnector: RemoteLeadConnector` (key `"pipedrive"`, label `"Pipedrive"`).

- [ ] **Step 1: Criar `lib/integrations/connector-utils.ts`**:

```ts
/** Normaliza um valor desconhecido para string trim ou null (campos opcionais de API). */
export function strOrNull(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
  return s === "" ? null : s;
}
```

- [ ] **Step 2: Refatorar `rdstation-connector.ts`** — remover o `strOrNull` local e `import { strOrNull } from "@/lib/integrations/connector-utils";` (comportamento idêntico). Rodar `rtk proxy npx vitest run tests/integrations/rdstation-connector.test.ts` → ainda PASS (garante não-regressão).

- [ ] **Step 3: Teste falho `tests/integrations/pipedrive-connector.test.ts`** (HTTP fake, sem rede):

```ts
import { describe, it, expect, afterEach } from "vitest";
import { pipedriveConnector } from "@/lib/integrations/pipedrive-connector";
import type { HttpGet, HttpResponse } from "@/lib/integrations/types";

const ORIG = process.env.PIPEDRIVE_API_TOKEN;
afterEach(() => {
  if (ORIG === undefined) delete process.env.PIPEDRIVE_API_TOKEN;
  else process.env.PIPEDRIVE_API_TOKEN = ORIG;
});

function jsonResponse(body: unknown, status = 200): HttpResponse {
  return { status, ok: status >= 200 && status < 300, json: async () => body, text: async () => JSON.stringify(body) };
}

// Fake paginado por start: página start=0 tem 2 pessoas + more_items, start=2 vazia + no more.
function pagedHttpGet(pagesByStart: Record<number, { data: unknown[]; more: boolean; next: number | null }>): HttpGet {
  return async (url: string) => {
    const m = url.match(/[?&]start=(\d+)/);
    const start = m ? Number(m[1]) : 0;
    const p = pagesByStart[start] ?? { data: [], more: false, next: null };
    return jsonResponse({
      success: true,
      data: p.data,
      additional_data: { pagination: { start, limit: 100, more_items_in_collection: p.more, next_start: p.next } },
    });
  };
}

describe("pipedriveConnector.isConfigured", () => {
  it("false sem PIPEDRIVE_API_TOKEN", () => {
    delete process.env.PIPEDRIVE_API_TOKEN;
    expect(pipedriveConnector.isConfigured()).toBe(false);
  });
  it("true com token", () => {
    process.env.PIPEDRIVE_API_TOKEN = "pd_123";
    expect(pipedriveConnector.isConfigured()).toBe(true);
  });
});

describe("pipedriveConnector.fetchLeads", () => {
  it("mapeia persons e pagina por next_start", async () => {
    process.env.PIPEDRIVE_API_TOKEN = "pd_123";
    const httpGet = pagedHttpGet({
      0: { data: [{ id: 1, name: "João Silva" }, { id: 2, name: "Beta Ltda" }], more: true, next: 2 },
      2: { data: [{ id: 3, name: "Terceiro" }], more: false, next: null },
    });
    const { records, issues } = await pipedriveConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(issues).toEqual([]);
    expect(records).toHaveLength(3);
    expect(records[0]).toMatchObject({
      externalCrmId: "1",
      fullName: "João Silva",
      branchName: "Curitiba",
      personType: "pf",
      origin: "Pipedrive",
      funnelStage: "lead_generated",
      leadStatus: "new",
      temperature: "warm",
    });
  });

  it("person sem nome/id vira issue e é pulada", async () => {
    process.env.PIPEDRIVE_API_TOKEN = "pd_123";
    const httpGet = pagedHttpGet({
      0: { data: [{ id: 1, name: "" }, { name: "Sem Id" }, { id: 4, name: "Ok" }], more: false, next: null },
    });
    const { records, issues } = await pipedriveConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(records).toHaveLength(1);
    expect(records[0].fullName).toBe("Ok");
    expect(issues.length).toBeGreaterThanOrEqual(2);
  });

  it("data vazio para a paginação", async () => {
    process.env.PIPEDRIVE_API_TOKEN = "pd_123";
    const httpGet = pagedHttpGet({ 0: { data: [], more: true, next: 100 } });
    const { records } = await pipedriveConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(records).toHaveLength(0);
  });

  it("HTTP não-2xx gera issue e para", async () => {
    process.env.PIPEDRIVE_API_TOKEN = "pd_123";
    const httpGet: HttpGet = async () => jsonResponse({ success: false }, 401);
    const { records, issues } = await pipedriveConnector.fetchLeads({ branchName: "Curitiba", httpGet });
    expect(records).toHaveLength(0);
    expect(issues[0].message).toMatch(/401/);
  });
});
```

Run: `rtk proxy npx vitest run tests/integrations/pipedrive-connector.test.ts` → FAIL.

- [ ] **Step 4: Implementar `lib/integrations/pipedrive-connector.ts`**:
  - `import { defaultHttpGet } from "@/lib/integrations/http";`, tipos de `@/lib/integrations/types`, `import { strOrNull } from "@/lib/integrations/connector-utils";`
  - `const BASE = "https://api.pipedrive.com/v1/persons";` `const LIMIT = 100;` `const MAX_PAGES = 50;`
  - `function isConfigured(): boolean { const t = process.env.PIPEDRIVE_API_TOKEN; return typeof t === "string" && t.trim() !== ""; }` (lê env por chamada).
  - `async function fetchLeads({ branchName, httpGet = defaultHttpGet }): Promise<ParseResult>`:
    - `const token = process.env.PIPEDRIVE_API_TOKEN ?? "";` `const records: RawLeadRecord[] = []; const issues: ParseIssue[] = []; let start = 0;`
    - laço `for (let pageCount = 0; pageCount < MAX_PAGES; pageCount++)`:
      - `const url = \`${BASE}?api_token=${encodeURIComponent(token)}&start=${start}&limit=${LIMIT}\`;`
      - `const res = await httpGet(url);` `if (!res.ok) { issues.push({ row: -1, message: \`Pipedrive retornou HTTP ${res.status}\` }); break; }`
      - `const body = (await res.json()) as { data?: unknown[]; additional_data?: { pagination?: { more_items_in_collection?: boolean; next_start?: number | null } } };`
      - `const data = Array.isArray(body.data) ? body.data : [];` `if (data.length === 0) break;`
      - para cada `raw` (índice `i`): `const p = raw as Record<string, unknown>; const globalRow = start + i + 1;`
        - `const id = p.id;` `if (id === undefined || id === null || id === "") { issues.push({ row: globalRow, message: "Contato sem id" }); continue; }`
        - `const name = String(p.name ?? "").trim();` `if (name === "") { issues.push({ row: globalRow, message: "Contato sem nome" }); continue; }`
        - `records.push({ externalCrmId: String(id), fullName: name, personType: "pf", documentNumber: strOrNull(p.document ?? p.cpf ?? p.cnpj), city: strOrNull(p.city), state: strOrNull(p.state), branchName, productName: null, funnelStage: "lead_generated", leadStatus: "new", temperature: "warm", nextAction: null, nextActionDate: null, origin: "Pipedrive", channel: null });`
      - `const pg = body.additional_data?.pagination; if (pg?.more_items_in_collection && typeof pg.next_start === "number") { start = pg.next_start; } else { break; }`
    - `return { records, issues };`
  - `export const pipedriveConnector: RemoteLeadConnector = { key: "pipedrive", label: "Pipedrive", isConfigured, fetchLeads };`
  - **Nunca** logar `token`. Comentário: nomes de documento/cidade/estado vêm de custom fields e variam; mapeamento tolerante (ausência→null); `id`/`name`/`data`/`pagination` é o essencial.

Run: `rtk proxy npx vitest run tests/integrations/pipedrive-connector.test.ts` → PASS.

- [ ] **Step 5: Registrar** em `lib/integrations/remote-registry.ts`: `import { pipedriveConnector } from "@/lib/integrations/pipedrive-connector";` e `export const REMOTE_CONNECTORS: RemoteLeadConnector[] = [rdStationConnector, pipedriveConnector];`.
- [ ] **Step 6:** `rtk proxy npm run typecheck`. **Step 7: Commit** `feat(integrations): conector Pipedrive (paginação next_start) + util strOrNull`.

---

### Task 2: Generalizar ação + form (registry-driven) e renderizar um painel por conector

**Files:**
- Modify: `app/(dashboard)/integracoes/actions.ts` (substituir `syncRdStationAction` por `syncConnectorAction`)
- Create: `app/(dashboard)/integracoes/connector-sync-form.tsx` (client, genérico)
- Delete: `app/(dashboard)/integracoes/rdstation-sync-form.tsx`
- Modify: `app/(dashboard)/integracoes/page.tsx` (renderizar `REMOTE_CONNECTORS.map` de painéis)

**Interfaces:**
- Consumes: `getRemoteConnector`/`REMOTE_CONNECTORS` (Task 1 + M7), `syncRemoteConnector` (M7), `SyncActionState` (M7).
- Produces: `syncConnectorAction(prev, formData): Promise<SyncActionState>`; `<ConnectorSyncForm connectorKey label branches />`.

- [ ] **Step 1: `actions.ts`** — remover `syncRdStationAction` e o import de `rdStationConnector`; adicionar `import { getRemoteConnector } from "@/lib/integrations/remote-registry";` (manter `syncRemoteConnector`, `createServerSupabase`, `requireRole`, `getDb`, `SyncActionState`, `UUID_RE`). Adicionar:

```ts
export async function syncConnectorAction(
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

  const connectorKey = String(formData.get("connectorKey") ?? "").trim();
  const connector = getRemoteConnector(connectorKey);
  if (!connector) return { error: "Conector inválido." };

  const branchId = String(formData.get("branchId") ?? "").trim();
  if (!UUID_RE.test(branchId)) return { error: "Escolha uma praça de destino." };

  const supabase = await createServerSupabase();
  const { data: branch, error: branchErr } = await supabase
    .from("branches").select("name").eq("id", branchId).single();
  if (branchErr || !branch) return { error: "Escolha uma praça de destino." };

  if (!connector.isConfigured()) {
    return { error: `Conector ${connector.label} não configurado.` };
  }

  try {
    const result = await syncRemoteConnector({ connector, branchName: branch.name, db: getDb(), actorId });
    revalidatePath("/integracoes");
    return { ok: true, result };
  } catch (err) {
    console.error("syncConnectorAction falhou:", err); // NUNCA logar o token
    return { error: `Falha ao sincronizar com ${connector.label}.` };
  }
}
```

- [ ] **Step 2: `connector-sync-form.tsx`** (client) — copiar `rdstation-sync-form.tsx` e generalizar: props `{ connectorKey: string; label: string; branches: { id: string; name: string }[] }`; `useActionState(syncConnectorAction, {})`; adicionar `<input type="hidden" name="connectorKey" value={connectorKey} />` no form; manter o `<select name="branchId">` (com `<option value="">Praça de destino…</option>`), o `SubmitButton` (`useFormStatus`, "Sincronizando…"/"Sincronizar"), o `SELECT_CLASS`, `MAX_ERRORS_SHOWN=10`, e o mesmo display (`${created} criados · ${updated} atualizados · ${skipped} ignorados` + `result.errors.slice(0,10)` com `issue.row >= 0 ? \`Linha ${issue.row}: \` : ""`). `state.error` em `--danger`. Importar `syncConnectorAction`/`SyncActionState` de `./actions`.
- [ ] **Step 3: Deletar `app/(dashboard)/integracoes/rdstation-sync-form.tsx`** (`rtk git rm`).
- [ ] **Step 4: `page.tsx`** — trocar o import `RdStationSyncForm` por `ConnectorSyncForm` de `./connector-sync-form` e `import { REMOTE_CONNECTORS } from "@/lib/integrations/remote-registry";`. Substituir o `Panel "RD Station CRM"` fixo por um `.map` (mantendo posição: entre o painel CSV e o histórico):

```tsx
{REMOTE_CONNECTORS.map((c) => (
  <Panel key={c.key} title={c.label}>
    <div className="flex flex-col gap-3">
      <p className="text-[14px] text-[var(--text-secondary)]">
        Importe contatos de {c.label} para uma praça. Requer o token do conector configurado.
      </p>
      <ConnectorSyncForm connectorKey={c.key} label={c.label} branches={syncBranches} />
    </div>
  </Panel>
))}
```

  `syncBranches` já existe no ramo `allowed` (M7). Mantém o painel CSV e o histórico. LEI VISUAL.
- [ ] **Step 5:** `rtk proxy npm run typecheck` + `rtk proxy npm run build` (`/integracoes` compila) + `rtk proxy npx vitest run` (verde; se falha transitória pós-reset no `afterAll`, reexecutar uma vez). **Step 6: Commit** `feat(integracoes): sync generalizado por registry (RD Station + Pipedrive)`.

---

### Task 3: Gate final M7.2

- [ ] **Step 1:** `rtk proxy npx supabase db reset` (0001..0012 — **sem migration nova**). **Step 2:** `rtk proxy npx vitest run` → suíte verde (inclui pipedrive-connector). **Step 3:** `rtk proxy npm run typecheck` + `rtk proxy npm run build` limpos.
- [ ] **Step 4: E2E browser real** (seed admin `admin@rtx.local`/`Admin@12345` + praça "Curitiba"; ver gate M7): login admin → `/integracoes` → conferir **dois painéis** de conector ("RD Station CRM" e "Pipedrive"), cada um com select de praça + "Sincronizar". Sem tokens: em "Pipedrive", escolher Curitiba + Sincronizar → "Conector Pipedrive não configurado." (gate). Repetir em "RD Station CRM" → "Conector RD Station não configurado." (não-regressão). Verificar que um executivo (`exec@rtx.local`) NÃO vê os painéis ("Acesso restrito"). Caminho feliz de ingestão coberto pelos testes (M7 `sync-connector.test.ts` + conectores). Screenshots: `m7-2-pipedrive-panel.png`, `m7-2-gated.png`.
- [ ] **Step 5: Review final** — `scripts/review-package <base> HEAD`; revisão inline opus: token nunca logado; `requireRole` antes de `getDb`; gating por conector (label dinâmico); paginação Pipedrive (`next_start`/`more_items_in_collection`, `MAX_PAGES`); mapeamento tolerante (skip sem id/nome); `syncConnectorAction` valida `connectorKey`+praça; RD Station intacto (mesma UX via form genérico); `strOrNull` compartilhado; LEI VISUAL; testes sem rede. Fix wave se necessário.
- [ ] **Step 6: Merge + deploy** — `finishing-a-development-branch`: ff `feat/m7-2-pipedrive` → `main` + push. **Sem migration remota**. Documentar `PIPEDRIVE_API_TOKEN` no `.env.local` (comentado). Smoke prod: `/integracoes` → 307.
- [ ] **Step 7:** Atualizar ledger e memória: **M7.2 COMPLETO**. Registrar que o sync real de cada conector depende do respectivo token no Vercel (`RDSTATION_CRM_TOKEN`/`PIPEDRIVE_API_TOKEN`); próximos vendors OAuth (HubSpot/Salesforce) sobre a mesma fundação (podem exigir tabela de conexões).

---

## Self-Review (feita)

**1. Spec coverage:** conector Pipedrive paginado/mapeado/gated/token-não-logado (Task 1) ✓; util `strOrNull` compartilhado + RD Station não-regressão (Task 1) ✓; generalização ação/form registry-driven + painel por conector (Task 2) ✓; histórico source='pipedrive' (herdado, sem código) ✓; sem migration (Task 3) ✓; testes sem rede (Task 1) ✓; gate + env doc + smoke (Task 3) ✓.
**2. Placeholders:** connector/util/registro/ação/form com código completo; page com `.map` concreto. Nomes de campo tolerantes por design.
**3. Type consistency:** `RemoteLeadConnector`/`HttpGet`/`ParseResult` idênticos entre M7 e Tasks 1/2; `syncConnectorAction`/`SyncActionState` idem Task 2; `ConnectorSyncForm` props consistentes; `pipedriveConnector.key='pipedrive'` = source na trilha.

## Riscos / decisões de execução

- **Generalização toca código do M7** (action/form RD Station) — substituição com comportamento idêntico, revalidada por E2E dos DOIS conectores.
- **Campos Pipedrive**: `id`/`name`/`data`/`pagination` fixados e testados; documento/cidade/estado tolerantes (custom fields variam).
- **E2E sem token**: valida os dois painéis + gating; caminho feliz por teste unitário. Sync real quando o Kaio fornecer os tokens.
