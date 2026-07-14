# M6 — Fundação de Ingestão de CRM Externo (Design/Spec)

**Data:** 2026-07-14
**Projeto:** RTX CRM Expansão
**Marco:** M6 (fundação agnóstica; MVP = import CSV de leads). Depende de M1–M5 (em produção).

## Objetivo

Entregar a **fundação de ingestão de dados de CRM externo** (README §26), agnóstica a
vendor: importar **leads** de um CRM externo para o dashboard, rastreando origem
(`external_crm_id`, `source`, `last_synced_at`), com **dedupe**, **logs de sincronização**
e uma **interface de conector plugável**. O MVP usa **import de CSV** como primeiro
conector; conectores de vendor reais (HubSpot, Pipedrive, RD Station, Salesforce,
Exclusiva) entram depois — quando houver credencial — sem reescrever o núcleo.

## Escopo (decisões do Kaio, 2026-07-14)

- **Alvo:** nenhum vendor específico agora → **fundação agnóstica** (não construir conector
  de vendor real neste marco).
- **MVP:** **import de CSV de leads** + campos de origem + dedupe + logs + tela
  `/integracoes` + interface de conector plugável (CSV é o 1º conector). (Kaio ausente na
  pergunta de MVP → default recomendado adotado.)
- **Diretriz do README §26 respeitada:** o CRM externo é a **origem primária de leads**,
  mas o dashboard é a **fonte de verdade executiva** — a importação SÓ cria/atualiza
  `leads`; nunca toca metas, comissões, aportes, investors ou oportunidades.

## Contexto do schema atual

A tabela `leads` (migration 0007) **já possui** `external_crm_id text`, além de `origin`
e `channel` (campos comerciais do lead — origem/canal, NÃO a proveniência de integração).
Faltam apenas os campos de proveniência de sincronização. Roles: `admin`, `direction`,
`executive`. Helpers RLS existentes (reutilizar, nunca redefinir): `is_admin()`,
`is_direction_or_admin()`, `current_role_name()`, `current_executive_branch_ids()`.

## Arquitetura

### 1. Migration 0010 (`supabase/migrations/0010_integrations.sql`)

- `alter table public.leads add column source text` — sistema de origem ('csv', e futuros
  'hubspot' etc.); `null` = lead interno.
- `alter table public.leads add column last_synced_at timestamptz` — última sync do
  registro externo.
- `create unique index leads_source_external_uidx on public.leads (source, external_crm_id)
  where source is not null and external_crm_id is not null;` — dedupe do mesmo registro
  externo por sistema de origem.
- `create table public.integration_runs (` id uuid pk, `source text not null`,
  `kind text not null default 'lead_import'`, `status text not null check in
  ('success','partial','failed')`, `rows_total int not null default 0`,
  `rows_created int not null default 0`, `rows_updated int not null default 0`,
  `rows_skipped int not null default 0`, `errors jsonb not null default '[]'`,
  `started_at timestamptz not null default now()`, `finished_at timestamptz`,
  `user_id uuid references auth.users(id)`, `created_at timestamptz not null default now()` `)`.
- Grants + RLS: `alter table public.integration_runs enable row level security;`
  policy `integration_runs_direction_all` — `is_direction_or_admin()` para `all` (using +
  with check). (Integração é área de liderança; executivos não leem os runs.)
- Índice `integration_runs (source, started_at desc)`.

### 2. Interface de conector plugável (`lib/integrations/types.ts`)

```ts
/** Registro cru vindo de uma fonte externa, já mapeado para os campos canônicos de lead. */
export type RawLeadRecord = {
  externalCrmId: string | null;
  fullName: string;
  personType: "pf" | "pj";
  documentNumber: string | null;
  city: string | null;
  state: string | null;
  branchName: string;             // resolvido para branch_id no serviço
  productName: string | null;     // resolvido para product_id (opcional)
  funnelStage: string;            // default 'lead_generated'
  leadStatus: string;             // default 'new'
  temperature: string;            // default 'warm'
  nextAction: string | null;
  nextActionDate: string | null;  // 'YYYY-MM-DD' ou null
  origin: string | null;
  channel: string | null;
};

/** Erro de parsing/validação por linha, reportado no resultado do import. */
export type ParseIssue = { row: number; message: string };

export type ParseResult = { records: RawLeadRecord[]; issues: ParseIssue[] };

/** Conector de fonte de leads. O CSV é a 1ª implementação; vendors reais são novos conectores. */
export type LeadSourceConnector = {
  key: string;      // 'csv'
  label: string;    // 'Arquivo CSV'
  parse: (input: string) => ParseResult;
};
```

### 3. Conector CSV (`lib/integrations/csv-connector.ts`)

- Parser CSV robusto (RFC 4180: aspas, vírgulas e quebras dentro de aspas). Sem dependência
  externa se um parser simples e testado bastar; caso contrário usar um parser mínimo local.
- Cabeçalho canônico (pt-BR) → campos de `RawLeadRecord`:
  `nome_completo`→fullName (obrigatório), `tipo_pessoa`→personType (pf/pj, obrigatório),
  `documento`→documentNumber, `cidade`→city, `estado`→state, `praca`→branchName
  (obrigatório), `produto`→productName, `etapa_funil`→funnelStage (default 'lead_generated'),
  `status`→leadStatus (default 'new'), `temperatura`→temperature (default 'warm'),
  `proximo_passo`→nextAction, `data_proximo_passo`→nextActionDate ('YYYY-MM-DD' validado),
  `id_externo`→externalCrmId, `origem`→origin, `canal`→channel.
- Validação por linha: `nome_completo`, `tipo_pessoa` (∈ pf/pj) e `praca` obrigatórios;
  `etapa_funil`/`status`/`temperatura` validados contra os CHECKs de `leads` (senão usa o
  default e registra um `ParseIssue` de aviso? — **decisão:** valor inválido em campo com
  CHECK vira `ParseIssue` e a linha é **skipped**, para nunca violar constraint). Linha sem
  obrigatório → `ParseIssue` + skip. Datas via string/validação regex, nunca `new Date(str)`.

### 4. Serviço de importação privilegiado (`lib/data/import-leads.ts`)

`importLeads(db, { records, source, actorId }): Promise<ImportResult>` onde
`ImportResult = { runId, total, created, updated, skipped, errors: ParseIssue[] }`.

- **Caminho privilegiado**: chamado só após `requireRole(["admin","direction"])` na ação;
  recebe `getDb()` (transacional). Tudo numa `db.begin`:
  1. Resolve `branchName`→`branch_id` e `productName`→`product_id` via mapas carregados no
     início (case-insensitive por nome). Nome de praça não resolvido → linha skipped + erro.
  2. Para cada record válido, **dedupe**:
     - se `externalCrmId` presente: procurar lead com `source = ${source} and
       external_crm_id = ${externalCrmId}` → se existe, **UPDATE** (refresh dos campos
       mapeados + `last_synced_at = now()`); senão **INSERT**.
     - se `externalCrmId` ausente: fallback por `document_number` **na mesma praça**
       (`branch_id`) → se existe, UPDATE; senão INSERT. (Se `documentNumber` também ausente,
       sempre INSERT — não há chave de dedupe.)
     - contabiliza created/updated/skipped.
  3. INSERT/UPDATE define `source`, `external_crm_id`, `last_synced_at`; nunca sobrescreve
     `branch_id` de um lead existente para outra praça (update preserva a praça original;
     se o CSV indicar praça diferente, registra aviso e mantém a original — evita "roubo" de
     lead entre praças).
  4. Grava um `integration_runs` (source, kind='lead_import', status success/partial/failed
     conforme houver erros, contagens, errors jsonb, finished_at) com `user_id = actorId`.
  5. `logAudit(... resource:'integration_runs', action:'import' ...)`.
- **Segurança inegociável (padrão do projeto):** `requireRole` ANTES de `getDb()`; writes
  via `getDb()` são transacionais e auditados; nada de dados sensíveis em log além do
  `console.error` padrão. Import é idempotente por `(source, external_crm_id)` — reimportar
  o mesmo CSV atualiza em vez de duplicar.

### 5. Tela `/integracoes` (`app/(dashboard)/integracoes/`)

- Nav novo **"Integrações"** (`components/dashboard/nav-items.ts`, `enabled:true`), visível
  a todos no menu mas a PÁGINA é gated a admin+diretoria (server: `getCurrentProfile`;
  `role` ∉ {admin,direction} → `EmptyState "Acesso restrito"` ou `notFound()`; a ação de
  import é `requireRole(["admin","direction"])`).
- **Upload de CSV**: `<form>` com `<input type="file" accept=".csv">` → server action
  `importLeadsAction` (admin+direction). A ação lê o arquivo (FormData), roda o conector CSV
  → `ParseResult`, chama `importLeads(getDb(), {records, source:'csv', actorId})`, revalida.
- **Resultado do último import**: criados/atualizados/ignorados + lista de erros por linha.
- **Histórico** (`DataTable` de `integration_runs`): Data, Origem, Status, Total, Criados,
  Atualizados, Ignorados. `.error`-checado; `Number()`.
- **Template**: um bloco na tela listando os headers esperados (pt-BR) + um botão "Baixar
  modelo" apontando para `app/(dashboard)/integracoes/template/route.ts` (GET), que devolve
  um CSV com a linha de cabeçalho canônica e uma linha de exemplo, com
  `Content-Disposition: attachment; filename="modelo-leads.csv"` e BOM (igual ao export do
  M5). O cabeçalho do template é a MESMA constante usada pelo conector CSV (fonte única).
- **LEI VISUAL:** pt-BR, radius 0, sem sombras, sem hex literal (só `var(--...)`), sem
  emoji/gradiente/badge colorido fora de `Chip`/`SemaforoChip`. Coerente com as telas atuais.

## Dados & Segurança

- RLS: `integration_runs` legível/gravável só por admin+diretoria (`is_direction_or_admin()`).
  `leads` já tem RLS por praça (0007) — a importação via `getDb()` (service-role) contorna
  RLS por ser caminho privilegiado admin+diretoria, exatamente como `registerContribution`.
- Dedupe idempotente evita duplicidade em reimport. `next_action_date` e datas via
  string/regex — nunca `new Date(string)`.
- `Number()` em colunas numéricas; `.error` em toda leitura.

## Tratamento de erros

- Erros de parsing/validação por linha viram `ParseIssue` e a linha é **skipped** (o import
  continua). Se TODAS as linhas falham → `integration_runs.status='failed'`; se algumas →
  `'partial'`; se nenhuma → `'success'`. A ação nunca lança por causa de linha inválida;
  só lança (e reporta erro genérico) em falha de infraestrutura (transação).
- Arquivo não-CSV / vazio → erro amigável na tela, sem `integration_runs`.

## Testes

- **Conector CSV** (`tests/integrations/csv-connector.test.ts`): parsing com aspas/vírgulas/
  quebras; mapeamento de headers; defaults; `ParseIssue` para obrigatório ausente e para
  valor inválido de CHECK; data inválida.
- **importLeads** (`tests/data/import-leads.test.ts`, harness `postgres` + tx como
  contributions.test.ts): INSERT de lead novo com source/external_crm_id/last_synced_at;
  UPDATE por `(source, external_crm_id)` em reimport (sem duplicar); UPDATE por
  `document_number` na praça quando sem id externo; skip de praça inexistente; contagens
  corretas; `integration_runs` gravado com ator; preserva praça original no update.
- **RLS** (`tests/db/schema-integrations.test.ts`): `integration_runs` — admin/diretoria
  leem+escrevem; executivo NÃO lê (zero linhas ou 42501). Índice único de dedupe rejeita
  `(source, external_crm_id)` duplicado.
- Suíte com `fileParallelism: false` (já configurado).

## Fora de escopo (M6)

- Conectores de vendor reais (HubSpot/Pipedrive/RD/Salesforce/Exclusiva) — cada um é um
  marco futuro por vendor, quando houver credencial (usar API ou MCP).
- Webhook em tempo real; sync periódica agendada (cron); sync de oportunidades, reuniões,
  propostas, responsáveis e próximas ações como entidades próprias (MVP importa só leads —
  `next_action` já entra como campo do lead).
- Mapeamento de colunas configurável pela UI (o MVP usa um template de cabeçalho fixo).

## Critérios de aceite

- [ ] Migration 0010: `leads.source`/`last_synced_at`, índice único de dedupe,
      `integration_runs` com RLS admin+diretoria — provado por teste.
- [ ] Conector CSV parseia o template, valida linhas e reporta `ParseIssue`.
- [ ] `importLeads` cria/atualiza com dedupe idempotente por `(source, external_crm_id)` e
      fallback por documento; grava `integration_runs` + audit; transacional; admin+diretoria.
- [ ] `/integracoes`: upload de CSV → resultado (criados/atualizados/ignorados/erros) +
      histórico de runs; gated a admin+diretoria; nav habilitado.
- [ ] Reimportar o mesmo CSV NÃO duplica leads.
- [ ] LEI VISUAL respeitada; suíte/typecheck/build verdes; E2E browser real; produção com
      0010 aplicada no remoto (pooler).
