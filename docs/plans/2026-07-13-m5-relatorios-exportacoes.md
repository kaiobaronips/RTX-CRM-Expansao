# M5 — Relatórios & Exportações Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar a tela `/reports` com os 8 relatórios obrigatórios (filtros período/praça/executivo/assessor/status) e exportação CSV/Excel/PDF, cada relatório com fonte única consumida por tela, export e impressão.

**Architecture:** Um registry de relatórios (`lib/reports/`), onde cada relatório é uma função `run(supabase, filters) → { columns, rows, meta }` que consulta via `createServerSupabase()` (RLS aplica) e reusa as fórmulas existentes. A tela, o route handler de export e a view de impressão consomem o mesmo registry. Serializadores puros (`lib/export/csv.ts`, `xlsx.ts`) transformam `ReportResult` em arquivo.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5, Tailwind 4, Supabase (RLS), `exceljs` (novo, server-only).

## Global Constraints

- pt-BR na UI; banco/inglês snake_case. Moeda via `Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})`; percent 2 casas.
- **LEI VISUAL:** radius 0, sem sombras, sem hex literal (só `var(--...)`), sem emoji/gradiente/badge colorido fora de `Chip`/`SemaforoChip`. Coerente com telas atuais.
- **Segurança/dados:** relatórios usam SEMPRE `createServerSupabase()` (client de sessão, RLS aplica) — NUNCA `getDb()`. `.error` checado em toda query. `Number(...)` em toda coluna numérica antes de agregar.
- **Datas:** mês derivado de string `YYYY-MM` via `.slice`/`.split` ou constructor numérico do `Date` — NUNCA `new Date(stringDeData)`.
- **DRY de fórmulas:** relatórios agregam reusando `lib/formulas/*` e `lib/data/semaforo-status.ts`; não reimplementam matemática.
- **Sem migration:** M5 não altera schema.
- Testes de integração rodam com `fileParallelism: false` (já configurado em `vitest.config.ts`).
- Comando de teste: `rtk proxy npx vitest run <arquivo>`. Typecheck `rtk proxy npm run typecheck`. Build `rtk proxy npm run build`.

## Interfaces existentes (consumir, não recriar)

- `@/lib/supabase/server` → `createServerSupabase(): Promise<SupabaseClient<Database>>`.
- `@/lib/supabase/types` → `Database`.
- `@/lib/formulas/crm` → `aumTotal(InvestorLike[])`, `monthCaptation(ContributionLike[], ref: Date)`, `avgTicket(InvestorLike[])`, `rankBy<T>(items, keyFn, valFn)`; tipos `InvestorLike {currentBalance,status}`, `ContributionLike {amount,contributionDate}`.
- `@/lib/formulas/metas` → `realizedAccumulated(ContribAttr[], startKey, endKey)`, `expectedAccumulated(MonthlyGoalLike[], ref)`, `attainmentPct(realized, expected): number|null`; tipo `ContribAttr {amount,contributionDate,branchId,executiveId,advisorId}`.
- `@/lib/formulas/forecast` → `pipelineAberto(OppLike[])`, `coverage(...)`; tipo `OppLike {potentialValue,stage,status,branchId,executiveId,advisorId}`.
- `@/lib/formulas/commissions` → `advisorCommissionRate(pct)`, `executiveFeeRate(pct)`, `commissionAmount(base,rate)`.
- `@/lib/formulas/performance` → `concentration(own,total)`.
- `@/lib/data/semaforo-status` → `computeSemaforo({monthlyTargets,contribs,opps,ref}) → { status, attainmentPct, coverage }`.
- `@/lib/data/stage-probabilities` → `getStageProbabilities(supabase): Promise<Record<string,number>>` (para valor ponderado do pipeline).
- `@/components/ui/*` → `Panel`, `StatRow`, `EmptyState`, `Button`, `Chip`, `DataTable` + `DataTableColumn<T>` (`{key,header,align?,render?}`; `<DataTable columns rows rowKey emptyMessage?>`), `SemaforoChip` (`status`).
- Harness RLS de teste `asUser(uid, fn)` — copiar de `tests/db/schema-commissions.test.ts` (set local role authenticated + jwt claims).

---

### Task 1: Fundação — tipos, registry, serializadores CSV/XLSX, dep exceljs

**Files:**
- Create: `lib/reports/types.ts`
- Create: `lib/reports/registry.ts`
- Create: `lib/export/csv.ts`
- Create: `lib/export/xlsx.ts`
- Test: `tests/export/csv.test.ts`, `tests/export/xlsx.test.ts`
- Modify: `package.json` (dep `exceljs`)

**Interfaces:**
- Produces: os tipos `ReportFilters`, `ReportColumn`, `ReportResult`, `ReportDefinition`; `REPORTS: ReportDefinition[]` e `getReport(key): ReportDefinition | undefined` (registry, inicialmente vazio — reports são adicionados nas Tasks 2-5); `toCsv(result): string`; `toXlsx(result): Promise<Buffer>`.

- [ ] **Step 1: Adicionar dependência exceljs**

Run: `rtk proxy pnpm add exceljs`
Expected: exceljs adicionado a `dependencies`.

- [ ] **Step 2: Escrever `lib/reports/types.ts`**

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

export type ReportFilters = {
  periodStart?: string; // 'YYYY-MM-01' inclusivo
  periodEnd?: string;   // 'YYYY-MM-01' inclusivo
  branchId?: string;
  executiveId?: string;
  advisorId?: string;
  status?: string;
};

export type ReportColumnFormat = "text" | "currency" | "percent" | "date" | "number";

export type ReportColumn = {
  key: string;
  header: string;
  align?: "left" | "right";
  format?: ReportColumnFormat; // default 'text'
};

export type ReportRow = Record<string, string | number | null>;

export type ReportResult = {
  columns: ReportColumn[];
  rows: ReportRow[];
  meta?: { title: string; subtitle?: string; totals?: Record<string, number>; error?: boolean };
};

export type ReportFilterKey = keyof ReportFilters;

export type ReportDefinition = {
  key: string;
  label: string;
  supportedFilters: ReportFilterKey[];
  statusOptions?: { value: string; label: string }[];
  run: (supabase: SupabaseClient<Database>, filters: ReportFilters) => Promise<ReportResult>;
};
```

- [ ] **Step 3: Escrever `lib/reports/registry.ts` (vazio, preenchido nas Tasks 2-5)**

```ts
import type { ReportDefinition } from "./types";

// Reports são registrados aqui pelas Tasks 2-5 (import + push na ordem do README §19).
export const REPORTS: ReportDefinition[] = [];

export function getReport(key: string): ReportDefinition | undefined {
  return REPORTS.find((r) => r.key === key);
}
```

- [ ] **Step 4: Teste falho `tests/export/csv.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { toCsv } from "@/lib/export/csv";
import type { ReportResult } from "@/lib/reports/types";

const result: ReportResult = {
  columns: [
    { key: "name", header: "Nome" },
    { key: "amount", header: "Valor", format: "currency" },
  ],
  rows: [
    { name: "Ana, Souza", amount: 1000 },
    { name: 'Aspas "duplas"', amount: null },
    { name: "Quebra\nlinha", amount: 2000 },
  ],
};

describe("toCsv", () => {
  it("gera cabeçalho + linhas com escaping RFC 4180 e valores numéricos crus", () => {
    const csv = toCsv(result);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("Nome,Valor");
    expect(lines[1]).toBe('"Ana, Souza",1000');
    expect(lines[2]).toBe('"Aspas ""duplas""",');
    expect(lines[3]).toBe('"Quebra\nlinha",2000');
  });
});
```

Run: `rtk proxy npx vitest run tests/export/csv.test.ts` → FAIL (module não existe).

- [ ] **Step 5: Implementar `lib/export/csv.ts`**

```ts
import type { ReportResult, ReportRow } from "@/lib/reports/types";

function escapeCell(value: string | number | null): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(result: ReportResult): string {
  const header = result.columns.map((c) => escapeCell(c.header)).join(",");
  const body = result.rows.map((row: ReportRow) =>
    result.columns.map((c) => escapeCell(row[c.key] ?? null)).join(","),
  );
  return [header, ...body].join("\r\n");
}
```

Run: `rtk proxy npx vitest run tests/export/csv.test.ts` → PASS.

- [ ] **Step 6: Teste falho `tests/export/xlsx.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { toXlsx } from "@/lib/export/xlsx";
import type { ReportResult } from "@/lib/reports/types";

const result: ReportResult = {
  columns: [
    { key: "name", header: "Nome" },
    { key: "amount", header: "Valor", format: "currency" },
  ],
  rows: [{ name: "Ana", amount: 1000 }],
  meta: { title: "Teste" },
};

describe("toXlsx", () => {
  it("gera um buffer .xlsx legível com cabeçalho e valor numérico", async () => {
    const buf = await toXlsx(result);
    expect(buf.length).toBeGreaterThan(0);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const ws = wb.worksheets[0];
    expect(ws.getRow(1).getCell(1).value).toBe("Nome");
    expect(ws.getRow(1).getCell(2).value).toBe("Valor");
    expect(ws.getRow(2).getCell(1).value).toBe("Ana");
    expect(ws.getRow(2).getCell(2).value).toBe(1000);
  });
});
```

Run: `rtk proxy npx vitest run tests/export/xlsx.test.ts` → FAIL.

- [ ] **Step 7: Implementar `lib/export/xlsx.ts`**

```ts
import ExcelJS from "exceljs";
import type { ReportResult } from "@/lib/reports/types";

export async function toXlsx(result: ReportResult): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(result.meta?.title?.slice(0, 31) || "Relatório");
  ws.addRow(result.columns.map((c) => c.header));
  ws.getRow(1).font = { bold: true };
  for (const row of result.rows) {
    ws.addRow(result.columns.map((c) => row[c.key] ?? null));
  }
  result.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    const maxLen = Math.max(
      c.header.length,
      ...result.rows.map((r) => String(r[c.key] ?? "").length),
    );
    col.width = Math.min(Math.max(maxLen + 2, 10), 40);
  });
  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
```

Run: `rtk proxy npx vitest run tests/export/xlsx.test.ts` → PASS.

- [ ] **Step 8: Commit**

```bash
rtk git add lib/reports/types.ts lib/reports/registry.ts lib/export/csv.ts lib/export/xlsx.ts tests/export package.json pnpm-lock.yaml
rtk git commit -m "feat(reports): fundação — tipos, registry, serializadores CSV/XLSX (exceljs)"
```

---

### Task 2: Relatórios `executivo-consolidado` + `por-praca`

**Files:**
- Create: `lib/reports/executivo-consolidado.ts`, `lib/reports/por-praca.ts`
- Modify: `lib/reports/registry.ts` (import + push, nesta ordem)
- Test: `tests/reports/executivo-consolidado.test.ts`, `tests/reports/por-praca.test.ts`

**Interfaces:**
- Consumes: `ReportDefinition`/`ReportResult`/`ReportFilters` (Task 1); `aumTotal`, `monthCaptation`, `avgTicket` (crm); `realizedAccumulated`, `expectedAccumulated`, `attainmentPct` (metas); `computeSemaforo` (semaforo-status).
- Produces: `executivoConsolidadoReport`, `porPracaReport` (ambos `ReportDefinition`), registrados no registry.

**Definição de dados (ambos):** o período é o intervalo de meses `[periodStart, periodEnd]` (default: mês corrente em ambos, derivado por `new Date()` + constructor numérico). Captação do período = Σ aportes com `to_char(contribution_date,'YYYY-MM')` entre os meses-chave do intervalo. AUM = `aumTotal(investors ativos da praça)` (ponto-no-tempo). `ref = new Date()`.

**`executivo-consolidado`** — `key:'executivo-consolidado'`, `label:'Executivo consolidado'`, `supportedFilters:['periodStart','periodEnd','branchId']`. Uma linha por praça (filtrada por `branchId` se dado) + linha final de total. Colunas:
`[{key:'branch',header:'Praça'},{key:'aum',header:'AUM',align:'right',format:'currency'},{key:'captacao',header:'Captação',align:'right',format:'currency'},{key:'meta',header:'Meta',align:'right',format:'currency'},{key:'atingimento',header:'Atingimento',align:'right',format:'percent'},{key:'cotistas',header:'Cotistas',align:'right',format:'number'},{key:'ticket',header:'Ticket médio',align:'right',format:'currency'},{key:'semaforo',header:'Semáforo'}]`.
Por praça: AUM via `aumTotal`; captação via soma no intervalo; meta = Σ `target_amount` das goals dimensão-praça (executive_id null, advisor_id null, period_type='month') com period_start no intervalo; atingimento via `attainmentPct(captação, metaEsperada)` onde metaEsperada usa `expectedAccumulated` com `ref`; cotistas = nº investors ativos; ticket = `avgTicket`; semáforo = `computeSemaforo({...}).status`. `meta.totals` soma AUM/captação/meta. A coluna `semaforo` no CSV/Excel exporta o rótulo textual ("No ritmo"/"Atenção"/"Crítico") — mapear status→label (verde/amarelo/vermelho → No ritmo/Atenção/Crítico); a tela usa `SemaforoChip` no render (ver Task 6, coluna com `render` por `format` especial — na verdade `semaforo` é `format:'text'` e a tela detecta a chave `'semaforo'` para renderizar chip). Guardar o status cru numa coluna paralela não exportada NÃO é necessário: exporte o label textual e a tela re-deriva o chip a partir do label via mapa reverso. **Decisão:** a linha carrega `semaforo: <label textual>`; a tela mapeia label→status para o chip.

**`por-praca`** — `key:'por-praca'`, `label:'Por praça'`, `supportedFilters:['periodStart','periodEnd','branchId']`. Uma linha por praça. Colunas:
`[{key:'branch',header:'Praça'},{key:'tier',header:'Tier'},{key:'status',header:'Status'},{key:'aum',header:'AUM',align:'right',format:'currency'},{key:'captacao',header:'Captação',align:'right',format:'currency'},{key:'meta',header:'Meta',align:'right',format:'currency'},{key:'realizado',header:'Realizado',align:'right',format:'currency'},{key:'atingimento',header:'Atingimento',align:'right',format:'percent'},{key:'cobertura',header:'Cobertura',align:'right',format:'number'},{key:'semaforo',header:'Semáforo'}]`. `realizado` = captação do intervalo; `cobertura` = `computeSemaforo(...).coverage` (pipeline aberto da praça ÷ meta restante); status/tier direto de `branches`.

- [ ] **Step 1: Teste falho `tests/reports/executivo-consolidado.test.ts`** — semear (harness `sql`, mesmo estilo de `tests/data/commissions.test.ts`): 1 praça ativa, 2 investors (saldo 800k+200k), aportes do mês (700k+300k), goal praça 1M no mês. Rodar `executivoConsolidadoReport.run(sql-as-supabase?...)`.

  > NOTA de teste (HARNESS JÁ EXISTE — reusar, não inventar): `run` recebe um `SupabaseClient`. Copiar o padrão EXATO de `tests/data/stage-probabilities.test.ts`: `const sql = postgres(process.env.SUPABASE_TEST_DB_URL!,{max:1})` p/ seed/cleanup; `createAdminSupabase()` (helper existente) p/ `admin.auth.admin.createUser({email,password,email_confirm:true})`; inserir profile com role; `createClient<Database>(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)` + `signInWithPassword` p/ obter um client AUTENTICADO por papel (adminClient p/ ver tudo; execClient de OUTRA praça p/ o teste de isolamento RLS da Task 2 Step 5). Passar esse client a `report.run(client, filters)`. Afirmar: 1 linha da praça + total; AUM=1.000.000; captação=1.000.000; atingimento≈ (com pró-rata) coerente; cotistas=2.

  Asserções mínimas: `result.columns.map(c=>c.key)` bate a lista acima; existe uma linha com `branch` = nome da praça e `aum === 1000000`; `meta.totals.aum === 1000000`.

- [ ] **Step 2: Rodar teste** → FAIL.
- [ ] **Step 3: Implementar `executivo-consolidado.ts`** (queries via o `SupabaseClient` recebido; `.error` checado; `Number()`).
- [ ] **Step 4: Rodar teste** → PASS.
- [ ] **Step 5: Teste `por-praca` + RLS** — incluir um caso `asUser(execDeOutraPraca)` afirmando que ele NÃO vê a praça alheia (via um SupabaseClient autenticado como aquele usuário — usar o helper de client com JWT do usuário, ou o harness `asUser` no nível SQL se o teste for de RLS pura). Implementar `por-praca.ts`.
- [ ] **Step 6: Registrar ambos no `registry.ts`** (push na ordem: consolidado, por-praca).
- [ ] **Step 7: Rodar ambos os testes** → PASS.
- [ ] **Step 8: Commit** `feat(reports): relatórios executivo-consolidado e por-praça`.

---

### Task 3: Relatórios `pipeline` + `captacao`

**Files:**
- Create: `lib/reports/pipeline.ts`, `lib/reports/captacao.ts`
- Modify: `lib/reports/registry.ts`
- Test: `tests/reports/pipeline.test.ts`, `tests/reports/captacao.test.ts`

**Interfaces:**
- Consumes: `OppLike`/`pipelineAberto` (forecast), `getStageProbabilities` (stage-probabilities).
- Produces: `pipelineReport`, `captacaoReport` no registry.

**`pipeline`** — `key:'pipeline'`, `label:'Pipeline'`, `supportedFilters:['branchId','executiveId','advisorId']`. Oportunidades abertas (`status='open'`), filtradas. Colunas:
`[{key:'branch',header:'Praça'},{key:'stage',header:'Etapa'},{key:'qtde',header:'Qtde',align:'right',format:'number'},{key:'potencial',header:'Valor potencial',align:'right',format:'currency'},{key:'ponderado',header:'Valor ponderado',align:'right',format:'currency'}]`. Agregar por (praça, etapa): qtde, Σ potential_value, Σ potential_value×probabilidade (probabilidade via `getStageProbabilities`, fallback à `opportunities.probability`/100 quando o mapa não tiver a etapa). `meta.totals` = potencial e ponderado totais. Rótulo da etapa: mapear o slug de `stage` para pt-BR usando o MESMO mapa já usado em `/pipeline` (importar de onde ele vive; se for local à página, extrair para `lib/formulas/forecast.ts` ou um `lib/labels.ts` e reusar — verificar antes de duplicar).

**`captacao`** — `key:'captacao'`, `label:'Captação'`, `supportedFilters:['periodStart','periodEnd','branchId','executiveId','advisorId']`. Aportes no intervalo. Colunas:
`[{key:'date',header:'Data',format:'date'},{key:'branch',header:'Praça'},{key:'executive',header:'Executivo'},{key:'advisor',header:'Assessor'},{key:'investor',header:'Cotista'},{key:'product',header:'Produto'},{key:'amount',header:'Valor',align:'right',format:'currency'}]`. Uma linha por aporte (join investors/executives/advisors/products por id em memória via Maps, como as telas fazem). `meta.totals.amount` = Σ. Ordenar por data desc.

- [ ] Steps TDD análogos à Task 2 (teste falho com dados semeados → implementar → registrar → commit). Teste de `captacao` afirma nº de linhas = nº de aportes no intervalo e `meta.totals.amount` = soma; teste de `pipeline` afirma agregação por etapa e ponderado = Σ potencial×prob. Registrar ambos. Commit `feat(reports): relatórios pipeline e captação`.

---

### Task 4: Relatórios `cotistas` + `comissoes`

**Files:**
- Create: `lib/reports/cotistas.ts`, `lib/reports/comissoes.ts`
- Modify: `lib/reports/registry.ts`
- Test: `tests/reports/cotistas.test.ts`, `tests/reports/comissoes.test.ts`

**`cotistas`** — `key:'cotistas'`, `label:'Cotistas'`, `supportedFilters:['branchId','status']`, `statusOptions:[{value:'active',label:'Ativo'},{value:'redeemed',label:'Resgatado'},{value:'inactive',label:'Inativo'}]`. Colunas:
`[{key:'name',header:'Nome'},{key:'branch',header:'Praça'},{key:'product',header:'Produto'},{key:'balance',header:'Saldo atual',align:'right',format:'currency'},{key:'status',header:'Status'}]`. Uma linha por investor (filtra por `branchId`/`status`). `meta.totals.balance` = Σ. Status exporta rótulo pt-BR.

**`comissoes`** — `key:'comissoes'`, `label:'Comissões'`, `supportedFilters:['periodStart','periodEnd','branchId','status']`, `statusOptions:[{value:'pending',label:'Pendente'},{value:'paid',label:'Paga'},{value:'canceled',label:'Cancelada'}]`. Colunas:
`[{key:'beneficiary',header:'Beneficiário'},{key:'type',header:'Tipo'},{key:'branch',header:'Praça'},{key:'base',header:'Base',align:'right',format:'currency'},{key:'rate',header:'Alíquota',align:'right',format:'percent'},{key:'amount',header:'Valor',align:'right',format:'currency'},{key:'status',header:'Status'}]`. Uma linha por commission com `period_start` no intervalo. `type` = 'Executivo' se `executive_id`, senão 'Assessor'. `meta.totals.amount` = Σ. Reusa a mesma resolução beneficiário/tipo de `/comissoes`.

- [ ] Steps TDD análogos. Testes afirmam filtro por status e totais. Registrar ambos. Commit `feat(reports): relatórios cotistas e comissões`.

---

### Task 5: Relatórios `performance-executivos` + `performance-assessores`

**Files:**
- Create: `lib/reports/performance-executivos.ts`, `lib/reports/performance-assessores.ts`
- Modify: `lib/reports/registry.ts`
- Test: `tests/reports/performance-executivos.test.ts`, `tests/reports/performance-assessores.test.ts`

**Interfaces:**
- Consumes: `concentration` (performance), `executiveFeeRate`/`advisorCommissionRate`/`commissionAmount` (commissions), `aumTotal`, `realizedAccumulated`/`expectedAccumulated`/`attainmentPct`, `computeSemaforo`.
- **Consistência M4:** a matemática por-pessoa aqui replica EXATAMENTE a das telas `executives/[id]`/`advisors/[id]` (ponto-no-tempo, `ref=new Date()`): não invente nova base. Ler essas páginas e a função `generateMonthlyCommissions` antes de implementar.

**`performance-executivos`** — `key:'performance-executivos'`, `label:'Performance de executivos'`, `supportedFilters:['periodStart','periodEnd','branchId','executiveId']`. Colunas:
`[{key:'executive',header:'Executivo'},{key:'branch',header:'Praça'},{key:'aum',header:'AUM da praça',align:'right',format:'currency'},{key:'captacao',header:'Captação',align:'right',format:'currency'},{key:'concentracao',header:'Concentração',align:'right',format:'percent'},{key:'atingimento',header:'Atingimento',align:'right',format:'percent'},{key:'comissao',header:'Comissão',align:'right',format:'currency'},{key:'semaforo',header:'Semáforo'}]`. Base fee = AUM da praça; concentração = `concentration(captaçãoPrópria(advisor_id null), captaçãoTotalPraça)`; comissão = `commissionAmount(AUM, executiveFeeRate(atingimento))`.

**`performance-assessores`** — `key:'performance-assessores'`, `label:'Performance de assessores'`, `supportedFilters:['periodStart','periodEnd','branchId','executiveId','advisorId']`. Colunas:
`[{key:'advisor',header:'Assessor'},{key:'branch',header:'Praça'},{key:'executive',header:'Executivo'},{key:'captacao',header:'Captação do mês',align:'right',format:'currency'},{key:'meta',header:'Meta',align:'right',format:'currency'},{key:'atingimento',header:'Atingimento',align:'right',format:'percent'},{key:'integralizacoes',header:'Integralizações',align:'right',format:'number'},{key:'ticket',header:'Ticket médio',align:'right',format:'currency'},{key:'comissao',header:'Comissão',align:'right',format:'currency'}]`. Base = captação do mês; comissão = `commissionAmount(captação, advisorCommissionRate(atingimento))`; ticket = captação÷integralizações (0 se 0).

- [ ] Steps TDD análogos. Testes afirmam concentração e comissão coerentes com a matemática de M4. Registrar ambos (agora o registry tem 8, na ordem do README §19). Commit `feat(reports): relatórios de performance de executivos e assessores`.

---

### Task 6: Tela `/reports` (seletor + filtros + tabela + ações de export)

**Files:**
- Create: `app/(dashboard)/reports/page.tsx`
- Create: `app/(dashboard)/reports/report-table.tsx` (client? não — server; ver abaixo)
- Modify: `components/dashboard/nav-items.ts` (habilitar Relatórios)
- Test: (sem teste unitário de página; validado no gate E2E)

**Interfaces:**
- Consumes: `REPORTS`/`getReport` (registry), `createServerSupabase`, `Panel`/`StatRow`/`EmptyState`/`Button`/`DataTable`/`Chip`/`SemaforoChip`.

- [ ] **Step 1: Habilitar nav** — em `components/dashboard/nav-items.ts` trocar `{ label: "Relatórios", href: "/reports", enabled: false }` para `enabled: true`.

- [ ] **Step 2: Implementar `page.tsx`** (server component). Contrato:
  - `searchParams`: `report` (default `REPORTS[0].key`), `mesInicial`/`mesFinal` (`YYYY-MM`), `branch`/`exec`/`advisor` (uuid), `status`.
  - Validar `report` via `getReport`; se inválido, usar `REPORTS[0]`.
  - Montar `ReportFilters` só com os `supportedFilters` do relatório (ignorar params não suportados; validar uuids por regex `^[0-9a-f-]{36}$`; meses por `^\d{4}-\d{2}$` → `${mes}-01`). Default de período = mês corrente (via `new Date()` + constructor numérico) quando o relatório suporta período e o param falta.
  - `const supabase = await createServerSupabase();` → carregar listas de filtro (branches/executives/advisors via `.select('id,name')`, `.error`-checado) para popular os `<select>`.
  - `const result = await definition.run(supabase, filters);`
  - Renderizar: barra `<form method="get">` com `<select name="report">` (8 opções) + inputs condicionais (`mesInicial`/`mesFinal` se suporta período; selects praça/exec/assessor/status conforme `supportedFilters`/`statusOptions`) + `<Button type="submit">Aplicar</Button>`. Reusar `SELECT_CLASS` de `/comissoes` (copiar a constante).
  - `Panel` título = `definition.label`, com `actions` = 3 links: `CSV`, `Excel`, `Imprimir (PDF)`. CSV/Excel → `/reports/export?report=..&format=csv|xlsx&<mesmos params>`; PDF → `/reports/print?<mesmos params>` (target `_blank`). Construir a querystring a partir dos `searchParams` atuais.
  - `DataTable` com `columns` = `result.columns` mapeadas para `DataTableColumn` com `render` por `format`: `currency`→`Intl` moeda; `percent`→`Intl` percent (valor já é fração 0-1); `date`→`formatDateBR`; `number`→`String`; `text`→string; **exceção** coluna key `'semaforo'`→`<SemaforoChip status={labelToStatus(value)} />` (mapa label→status: 'No ritmo'→'green','Atenção'→'yellow','Crítico'→'red'). Totais no rodapé se `result.meta?.totals` (linha extra ou bloco StatRow).
  - `EmptyState` quando `result.rows.length===0` ou `result.meta?.error`.
  - LEI VISUAL respeitada.

- [ ] **Step 3: Verificar typecheck+build** — `rtk proxy npm run typecheck` e `rtk proxy npm run build` limpos, rota `/reports` registrada.
- [ ] **Step 4: Commit** `feat(reports): tela /reports com seletor, filtros e ações de export`.

---

### Task 7: Route handler de export (CSV/XLSX)

**Files:**
- Create: `app/(dashboard)/reports/export/route.ts`
- Test: `tests/reports/export-route.test.ts` (opcional/integração leve — ver abaixo)

**Interfaces:**
- Consumes: `getReport` (registry), `toCsv`/`toXlsx` (export), `createServerSupabase`.

- [ ] **Step 1: Implementar `route.ts`** (GET):
  - Ler `searchParams`: `report`, `format` (`csv`|`xlsx`), + filtros (mesmos nomes/normalização da Task 6). Extrair a normalização de filtros para um helper compartilhado `lib/reports/filters.ts` (`parseReportFilters(searchParams, definition): ReportFilters`) e reusá-lo na Task 6 e aqui (DRY).
  - `const def = getReport(report);` inválido → `new Response("Relatório inválido", { status: 400 })`. `format` inválido → 400.
  - `const supabase = await createServerSupabase();` → `const result = await def.run(supabase, filters);`.
  - CSV: `new Response(toCsv(result), { headers: { "Content-Type":"text/csv; charset=utf-8", "Content-Disposition": \`attachment; filename="${def.key}-${stamp}.csv"\` } })`. Prefixar BOM `﻿` para Excel abrir acentos.
  - XLSX: `const buf = await toXlsx(result);` → `new Response(buf, { headers: { "Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": \`attachment; filename="${def.key}-${stamp}.xlsx"\` } })`.
  - `stamp` = `YYYY-MM-DD` do dia (via constructor numérico do `Date`).
  - Auth: garantida pelo middleware/proxy (mesmo matcher das rotas protegidas) + RLS do client de sessão. Se `createServerSupabase` não tiver sessão, as queries retornam vazio (comportamento seguro).

- [ ] **Step 2: Refatorar Task 6 para usar `parseReportFilters`** (se ainda não). Verificar typecheck.
- [ ] **Step 3 (opcional): Teste** — se houver harness que faça request ao route handler, afirmar 400 para report inválido e content-type correto para csv. Caso contrário, cobrir `parseReportFilters` com um teste puro (`tests/reports/filters.test.ts`): uuids inválidos ignorados, meses normalizados, filtros não suportados removidos.
- [ ] **Step 4: Commit** `feat(reports): route handler de export CSV/XLSX`.

---

### Task 8: View de impressão `/reports/print` (PDF via navegador)

**Files:**
- Create: `app/(dashboard)/reports/print/page.tsx`
- Create: `app/(dashboard)/reports/print/print-trigger.tsx` (client)
- Create: `app/(dashboard)/reports/print/print.css` (ou classes Tailwind `print:`)

**Interfaces:**
- Consumes: `getReport`, `parseReportFilters`, `createServerSupabase`, `DataTable`/formatação (reusar a mesma renderização de célula da Task 6 — extrair `renderCell(column, value)` para `lib/reports/render.tsx` e reusar na Task 6 e aqui, DRY).

- [ ] **Step 1: `print-trigger.tsx`** (client): `"use client"; useEffect(() => { window.print(); }, []);` retorna `null`.
- [ ] **Step 2: `print/page.tsx`** (server): mesmos params/normalização; roda `def.run`; renderiza um layout de impressão — cabeçalho "GRUPO RTX — <label do relatório>", subtítulo com os filtros aplicados e a data, e a tabela (mesmas colunas/formatação via `renderCell`). Inclui `<PrintTrigger />`. CSS `@media print`: esconder nada extra (a rota não usa o shell/sidebar — colocá-la FORA do grupo visual não é possível pois precisa de auth; então dentro de `(dashboard)` mas o layout do dashboard renderiza sidebar — usar classes `print:hidden` na sidebar? NÃO alterar o layout). **Decisão:** a página print aplica `@media print { body * { visibility... } }`? Evitar. Em vez disso, a página print é uma rota simples cujo conteúdo tem classe `print-report`; adicionar no layout do dashboard uma regra que, na rota print, o shell não apareça é complexo. SIMPLIFICAÇÃO: tornar `/reports/print` uma rota que NÃO herda o shell — criar `app/(dashboard)/reports/print/layout.tsx` que renderiza só `{children}` (sobrepõe o shell do grupo? não sobrepõe — layouts aninham). Portanto: **a impressão usa CSS `@media print` que oculta `[data-shell]`**. Pré-requisito: garantir que o shell (sidebar/topbar em `app/(dashboard)/layout.tsx` ou no componente de shell) tenha um atributo `data-shell` no container; se não tiver, adicioná-lo (modificação mínima e segura). Regra global em `app/globals.css`: `@media print { [data-shell]{display:none!important} main{padding:0!important} }`.
- [ ] **Step 3: Verificar** typecheck+build; navegar `/reports/print?report=cotistas` no gate.
- [ ] **Step 4: Commit** `feat(reports): view de impressão /reports/print (PDF via navegador)`.

---

### Task 9: Gate final M5

- [ ] **Step 1:** `rtk proxy npx supabase db reset` (0001..0009 + seed) — confirmar sem migration nova.
- [ ] **Step 2:** `rtk proxy npx vitest run` → toda a suíte verde (inclui novos testes de export/reports).
- [ ] **Step 3:** `rtk proxy npm run typecheck` e `rtk proxy npm run build` limpos; rotas `/reports`, `/reports/export`, `/reports/print` registradas.
- [ ] **Step 4: E2E browser real** (seed coerente como no gate M4): login admin → `/reports` → para cada um dos 8 relatórios: selecionar, aplicar filtros, conferir tabela on-screen coerente com os dados; baixar **CSV** e **Excel** de ao menos 2 relatórios (conferir arquivo no disco: cabeçalho + linhas); abrir `/reports/print` de 1 relatório e conferir layout de impressão (via snapshot a11y se screenshot falhar). Filtro por praça/status restringe. Screenshots: `m5-reports.png`, `m5-report-comissoes.png`, `m5-report-print.png`.
- [ ] **Step 5: Review final** — pacote via `scripts/review-package <base> HEAD`; revisão inline opus (subagent opus bate limite semanal) cobrindo: RLS (createServerSupabase, nunca getDb) em todos os reports; `.error`/`Number()`/mês-de-string; DRY de `parseReportFilters`/`renderCell`; export = mesma fonte da tela; LEI VISUAL; sem vazamento de dado sensível. Fix wave se necessário.
- [ ] **Step 6: Merge + deploy** — `finishing-a-development-branch`: ff `feat/m5-reports` → `main` + push (auto-deploy Vercel). SEM migration remota. Smoke prod: `/reports`→307; após login manual não requerido — apenas confirmar `/reports`, `/reports/print`→307 e `/reports/export?report=cotistas&format=csv`→307 (sem sessão).
- [ ] **Step 7:** Atualizar ledger `.superpowers/sdd/progress.md` e a memória do projeto: **M5 COMPLETO**.

---

## Self-Review (feita)

**1. Spec coverage:** 8 relatórios (Tasks 2-5) ✓; filtros período/praça/exec/assessor/status (Tasks 6-7, `parseReportFilters`) ✓; export CSV/Excel (Tasks 1,7) ✓; PDF via print (Task 8) ✓; fonte única (registry consumido por tela/export/print) ✓; RLS (createServerSupabase + teste de isolamento Task 2) ✓; nav habilitada (Task 6) ✓; sem migration ✓.
**2. Placeholders:** código completo na fundação e serializadores; reports especificados por colunas exatas + queries + fórmulas reusadas (requisitos completos). As Tasks 2-5 seguem o template da Task 2 (não "similar a" — cada uma tem colunas/filtros próprios explícitos).
**3. Type consistency:** `ReportDefinition`/`ReportResult`/`ReportFilters` usados uniformemente; `parseReportFilters` (Task 7) e `renderCell` (Task 8) extraídos e reusados na Task 6; chave `'semaforo'` tratada igual na tela e no print.

## Riscos / decisões pendentes de execução

- **Harness de SupabaseClient nos testes: RESOLVIDO** — reusar o padrão de `tests/data/stage-probabilities.test.ts` (`createAdminSupabase()` + `auth.admin.createUser` p/ setup; `createClient(URL, PUBLISHABLE_KEY)`+`signInWithPassword` p/ clients autenticados por papel). Ver NOTA na Task 2 Step 1.
- **Mapa de rótulos de etapa (pipeline):** reusar o existente de `/pipeline`; extrair para módulo compartilhado se estiver inline (não duplicar).
- **Ocultar shell na impressão:** depende de um `data-shell` no container do shell; adicionar se ausente (modificação mínima).
