# M7.2 — Conector Pipedrive (Design/Spec)

**Data:** 2026-08-04
**Projeto:** RTX CRM Expansão
**Marco:** M7.2 (segundo vendor por-vendor). Depende de M1–M7 (em produção). Reusa a fundação
de conectores remotos do M7.

## Objetivo

Adicionar o **conector Pipedrive** — busca contatos (Persons) da API do Pipedrive e os ingere
como leads pela mesma pipeline do M6/M7 (`syncRemoteConnector` → `importLeads` +
`integration_runs`, dedupe por `(source, external_crm_id)`). Como é o **segundo** conector e há
mais vendors no roadmap (HubSpot/Salesforce), a ação e o form de sync são **generalizados**
(dirigidos pelo `remote-registry`), eliminando a duplicação por-vendor introduzida no M7.

## Escopo (decisões herdadas da família de conectores — M7)

- **Auth/config:** env vars, gated: `PIPEDRIVE_API_TOKEN`. Sem a var → "Conector Pipedrive não
  configurado". Ativar = setar no Vercel.
- **Entidade:** **Persons** (contatos do Pipedrive — o analog de "lead"), consistente com os
  contatos do RD Station. Deals/Organizations/Leads-nativos fora de escopo.
- **Praça:** praça-alvo escolhida no sync.
- **Escopo:** só contatos, gatilho manual (botão "Sincronizar" em `/integracoes`).

**Sem migration** — reusa `leads.source`/`external_crm_id` + `integration_runs` + `importLeads`
(M6) + `RemoteLeadConnector`/`HttpGet`/`syncRemoteConnector` (M7). Nada a aplicar no remoto.

## Arquitetura

### 1. Conector Pipedrive (`lib/integrations/pipedrive-connector.ts`)

- **Config:** lê `process.env.PIPEDRIVE_API_TOKEN`. `isConfigured()` = token presente/não-vazio.
  **Nunca logar o token.**
- **Base/endpoint:** `https://api.pipedrive.com/v1/persons?api_token=<TOKEN>&start=<S>&limit=100`
  (Pipedrive API v1, auth por query param `api_token`; base genérica `api.pipedrive.com`).
- **Paginação (difere do RD Station):** resposta `{ success, data: [...], additional_data: {
  pagination: { start, limit, more_items_in_collection: boolean, next_start: number|null } } }`.
  Começa em `start=0`; após cada página, se `more_items_in_collection === true` e `next_start`
  não-nulo → continua com `start = next_start`; senão para. `MAX_PAGES = 50` (salvaguarda). `data`
  nulo/vazio → para.
- **`fetchLeads({ branchName, httpGet = defaultHttpGet })`:**
  - `const res = await httpGet(url);` `!res.ok` → `ParseIssue { row: -1, message: "Pipedrive retornou HTTP " + res.status }` e **para** (parcial).
  - `const body = await res.json(); const data = Array.isArray((body as {data?: unknown[]}).data) ? (body as {data: unknown[]}).data : [];` vazio → para.
  - Para cada person (índice global `row`): `id` ausente → issue+skip; `name` (`String(p.name ?? "").trim()`) vazio → issue+skip. Senão → `RawLeadRecord`: `externalCrmId: String(id)`, `fullName: name`, `personType: "pf"`, `documentNumber: strOrNull(p.document ?? p.cpf ?? p.cnpj)`, `city: strOrNull(p.city)`, `state: strOrNull(p.state)`, `branchName`, `productName: null`, `funnelStage: "lead_generated"`, `leadStatus: "new"`, `temperature: "warm"`, `nextAction: null`, `nextActionDate: null`, `origin: "Pipedrive"`, `channel: null`.
  - Próximo `start` via `additional_data.pagination`.
- **Export:** `pipedriveConnector: RemoteLeadConnector` (key `"pipedrive"`, label `"Pipedrive"`).
- Reusa o helper `strOrNull` (extrair para `lib/integrations/connector-utils.ts` compartilhado
  entre RD Station e Pipedrive — DRY; RD Station passa a importar de lá). Comentário: os nomes
  exatos de documento/cidade/estado do Pipedrive vêm de custom fields e podem variar; mapeamento
  tolerante (ausência → null), `id`/`name`/envelope é o essencial.

### 2. Generalização registry-driven (`app/(dashboard)/integracoes/`)

Substitui a ação/form específicos do RD Station por versões genéricas dirigidas pelo registry.
(Comportamento idêntico; elimina duplicação e escala para os próximos vendors.)

- **`getRemoteConnector`/`REMOTE_CONNECTORS`** (M7) passam a incluir o Pipedrive:
  `REMOTE_CONNECTORS = [rdStationConnector, pipedriveConnector]`.
- **Ação `syncConnectorAction(prev, formData)`** (substitui `syncRdStationAction`):
  `requireRole(["admin","direction"])` ANTES de `getDb()`; lê `connectorKey` + `branchId` do form;
  `const connector = getRemoteConnector(connectorKey);` inválido → `{ error: "Conector inválido." }`;
  valida `branchId` (UUID) e resolve o `name` da praça (via `createServerSupabase`) → inválida →
  "Escolha uma praça de destino."; `if (!connector.isConfigured()) return { error: \`Conector
  ${connector.label} não configurado.\` };`; try `syncRemoteConnector({ connector, branchName,
  db: getDb(), actorId })` catch → `console.error` (sem token) + `{ error: \`Falha ao sincronizar
  com ${connector.label}.\` }`; `revalidatePath`; `{ ok: true, result }`. `SyncActionState` mantido.
- **`ConnectorSyncForm`** (client, substitui `rdstation-sync-form.tsx`): props `{ connectorKey:
  string; label: string; branches: { id:string; name:string }[] }`; hidden `<input name="connectorKey">`
  + select de praça + "Sincronizar"; mesmo display de resultado (criados/atualizados/ignorados +
  primeiros 10 erros). `useActionState(syncConnectorAction, {})`.
- **`/integracoes` page:** no ramo `allowed`, além do painel CSV e do histórico, renderizar **um
  `Panel` por conector remoto**: `REMOTE_CONNECTORS.map((c) => <Panel key={c.key} title={c.label}>
  <p>…{c.label}… (requer <VAR> configurado)</p><ConnectorSyncForm connectorKey={c.key}
  label={c.label} branches={syncBranches} /></Panel>)`. Mantém CSV + histórico. Executivo não vê
  (gate `allowed`). LEI VISUAL.

### 3. Histórico

`integration_runs` já grava `source='pipedrive'`; o histórico de sincronizações do M6 lista
automaticamente (nenhum código novo).

## Dados & segurança

- Ingestão via `importLeads(getDb(), ...)` após `requireRole` (privilegiado). Leitura de praças
  via `createServerSupabase` (RLS). **Token Pipedrive nunca logado** nem exposto em erro.
- Dedupe idempotente por `(source='pipedrive', external_crm_id)` → UPDATE (preserva praça).

## Tratamento de erros

- `isConfigured()` falso → "Conector Pipedrive não configurado." (label dinâmico).
- HTTP não-2xx → `ParseIssue` + para a paginação (import parcial).
- Exceção → `console.error` (sem token) + "Falha ao sincronizar com Pipedrive.".
- Praça inválida → "Escolha uma praça de destino."; connector key inválido → "Conector inválido.".
- Person sem id/nome → `ParseIssue` + skip.

## Testes

- **Conector Pipedrive** (`tests/integrations/pipedrive-connector.test.ts`, `httpGet` fake — sem
  rede): mapeia `data[]` → `RawLeadRecord` com a praça; **paginação por `next_start`**
  (`more_items_in_collection` true→continua, false→para); person sem id/nome → issue+skip; HTTP
  não-2xx → issue + para; `isConfigured()` (env flip salvar/restaurar como `resend.test.ts`).
- **`syncConnectorAction`**: a lógica de ingestão (`syncRemoteConnector`→`importLeads`) já é coberta
  pelo teste do M7 (`sync-connector.test.ts`); a generalização é validada por typecheck/build + E2E
  (painel Pipedrive renderiza e faz o gate). Sem novo teste de DB necessário.
- **Sem rede em nenhum teste.** `fileParallelism:false` (já configurado).

## Fora de escopo (M7.2)

- HubSpot / Salesforce (OAuth) → marcos futuros; a generalização registry-driven já os prepara.
- Deals/Organizations/Leads-nativos do Pipedrive — só Persons→leads.
- Sync agendado (cron); OAuth/tabela de conexões.
- Mapeamento de campos configurável (praça escolhida no sync; campos usam defaults do M6).

## Critérios de aceite

- [ ] `pipedriveConnector` busca Persons (paginado por `next_start`), mapeia p/ `RawLeadRecord` com
      a praça-alvo, gated por `PIPEDRIVE_API_TOKEN`, token nunca logado; testado com `httpGet` fake.
- [ ] Ação/form generalizados (registry-driven) substituem os específicos do RD Station sem regressão;
      `/integracoes` renderiza um painel por conector (RD Station + Pipedrive).
- [ ] Ingestão reusa `syncRemoteConnector`/`importLeads` (source='pipedrive', idempotente); histórico
      lista `source='pipedrive'`.
- [ ] `.error`/`Number()`; ingestão após `requireRole`; LEI VISUAL; executivo não vê os painéis.
- [ ] Suíte/typecheck/build verdes; E2E browser real (RD Station + Pipedrive gated); **sem migration
      remota**; smoke de produção. Documentar `PIPEDRIVE_API_TOKEN` no `.env.local`/Vercel.
