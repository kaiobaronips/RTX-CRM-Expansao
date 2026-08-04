# M7 — Fundação de Conectores Remotos + RD Station CRM (Design/Spec)

**Data:** 2026-08-04
**Projeto:** RTX CRM Expansão
**Marco:** M7 (primeiro conector por-vendor). Depende de M1–M6 (em produção). Reusa a fundação de ingestão do M6.

## Objetivo

Entregar a **fundação de conectores remotos** (interface + HTTP client injetável + serviço de
sync) e o **primeiro conector concreto: RD Station CRM**, que busca contatos na API do RD
Station e os ingere como leads pela mesma pipeline do M6 (`importLeads` + `integration_runs`,
dedupe por `(source, external_crm_id)`). Cada vendor seguinte (HubSpot, Pipedrive, Salesforce)
vira um marco fino reusando esta fundação.

## Escopo (decisões do Kaio, 2026-08-04)

- **Primeiro vendor:** **RD Station CRM** (brasileiro, auth por token de API — sem OAuth).
- **Credenciais:** **env vars, gated** (como Resend no M5.3): `RDSTATION_CRM_TOKEN`. Sem a var,
  a ação responde "Conector RD Station não configurado". Ativar = setar a var no Vercel.
- **Praça (branch):** **praça-alvo escolhida na sincronização** — o operador escolhe a praça de
  destino no botão "Sincronizar"; todos os leads do lote entram nela.
- **Escopo do conector:** **só leads/contatos, gatilho manual** (botão "Sincronizar" em
  `/integracoes`; sem cron). Reusa `importLeads` + `integration_runs`.

**Decomposição:** M7 = fundação + RD Station. HubSpot/Pipedrive/Salesforce → marcos futuros
(M7.2+), cada um um `RemoteLeadConnector` fino. Salesforce/HubSpot (OAuth) podem exigir, no
futuro, uma tabela `integration_connections` — **fora do escopo do M7** (RD Station usa token).

## Sem migration

`leads.source`, `leads.external_crm_id`, `integration_runs` e o índice único de dedupe
`leads_source_external_uidx (source, external_crm_id)` já existem (M6). `importLeads` é reusado
**sem alteração**. **M7 não altera o schema** — nada de migration nova, nada a aplicar no remoto.

## Arquitetura

### 1. Fundação de conectores remotos (`lib/integrations/`)

Adicionar ao lado do `csvConnector` (M6) — sem tocar em `LeadSourceConnector`/`csvConnector`:

```ts
// lib/integrations/types.ts (adições)
export type HttpResponse = {
  status: number;
  ok: boolean;
  json(): Promise<unknown>;
  text(): Promise<string>;
};
export type HttpGet = (url: string) => Promise<HttpResponse>;

export type RemoteLeadConnector = {
  key: string;                 // ex.: 'rdstation' (vira integration_runs.source e leads.source)
  label: string;               // ex.: 'RD Station CRM'
  isConfigured(): boolean;     // credenciais de env presentes (gating)
  fetchLeads(opts: { branchName: string; httpGet?: HttpGet }): Promise<ParseResult>;
};
```

- `lib/integrations/http.ts`: `export const defaultHttpGet: HttpGet` — embrulha o `fetch` global
  (`const res = await fetch(url); return { status: res.status, ok: res.ok, json: () => res.json(), text: () => res.text() };`).
  Produção usa `defaultHttpGet`; testes injetam um fake (sem rede).
- `ParseResult`/`RawLeadRecord`/`ParseIssue` são os do M6 (reuso).

### 2. Conector RD Station CRM (`lib/integrations/rdstation-connector.ts`)

- **Auth/config:** lê `process.env.RDSTATION_CRM_TOKEN`. `isConfigured()` = token presente e
  não-vazio. **Nunca logar o token** (nem em erro).
- **Base/endpoint:** `https://crm.rdstation.com/api/v1/contacts?token=<TOKEN>&page=<N>&limit=200`
  (RD Station CRM API v1; auth por query param `token`). Paginação: incrementa `page` a partir
  de 1 até uma página vazia (ou `MAX_PAGES = 50` como salvaguarda anti-runaway).
- **`fetchLeads({ branchName, httpGet = defaultHttpGet })`:**
  - Para cada página: `const res = await httpGet(url);` se `!res.ok` (não-2xx) → push
    `ParseIssue { row: -1, message: "RD Station retornou HTTP " + res.status }` e **para** (retorna
    o que já coletou — parcial). `const body = await res.json();` extrair o array de contatos
    (`Array.isArray(body) ? body : (body as { contacts?: unknown[] }).contacts ?? []` — tolerante
    à forma; a forma exata do envelope é confirmada na implementação contra a doc/uma resposta
    real). Página vazia → para.
  - Para cada contato → `RawLeadRecord`:
    - `externalCrmId` = `String(c.id ?? c._id)` (se ausente → issue+skip: sem id não há dedupe).
    - `fullName` = `String(c.name ?? "").trim()`; vazio → `ParseIssue { row: index, message: "Contato sem nome" }` + skip.
    - `personType` = `"pf"` (contatos são pessoas).
    - `documentNumber`/`city`/`state` = extraídos de campos do contato se presentes, senão `null`
      (nomes exatos confirmados na implementação; ausência → null, não quebra).
    - `branchName` = `branchName` (a praça-alvo).
    - `productName` = `null`.
    - `funnelStage` = `"lead_generated"`, `leadStatus` = `"new"`, `temperature` = `"warm"` (defaults,
      iguais aos do csvConnector).
    - `nextAction`/`nextActionDate` = `null`.
    - `origin` = valor de fonte do contato se houver, senão `"RD Station"`; `channel` = `null`.
  - Retorna `{ records, issues }`.
- **Export:** `export const rdStationConnector: RemoteLeadConnector = { key: "rdstation", label: "RD Station CRM", isConfigured, fetchLeads };`
- **Registro:** `lib/integrations/remote-registry.ts` com `REMOTE_CONNECTORS: RemoteLeadConnector[] = [rdStationConnector]` e `getRemoteConnector(key)` — preparado para os próximos vendors.

### 3. Serviço de sync + ação + UI

- **`lib/data/sync-connector.ts`:**
  `syncRemoteConnector(input: { connector: RemoteLeadConnector; branchName: string; db: Sql; actorId: string | null }): Promise<ImportResult>`
  → `const { records, issues } = await input.connector.fetchLeads({ branchName: input.branchName });`
  → `return importLeads(input.db, { records, issues, source: input.connector.key, actorId: input.actorId });`.
  Orquestrador fino, testável com um connector fake. `ImportResult` é o do M6
  (`{ runId, total, created, updated, skipped, errors }`).
- **Ação `syncRdStationAction(prev, formData)`** em `app/(dashboard)/integracoes/actions.ts`:
  - `requireRole(["admin","direction"])` ANTES de `getDb()` (privilegiado; getDb bypassa RLS).
    `UNAUTHORIZED` → `{ error: "Sem permissão." }`.
  - `branchId` = `String(formData.get("branchId") ?? "")`; validar UUID; resolver o `name` da praça
    via `getDb()`/supabase — se inválida/ausente → `{ error: "Escolha uma praça de destino." }`.
  - `if (!rdStationConnector.isConfigured()) return { error: "Conector RD Station não configurado (defina RDSTATION_CRM_TOKEN)." };`
  - try `const result = await syncRemoteConnector({ connector: rdStationConnector, branchName, db: getDb(), actorId });`
    catch → `console.error` (sem vazar token) + `{ error: "Falha ao sincronizar com o RD Station." }`.
  - `revalidatePath("/integracoes")`; retornar `{ ok: true, result }` (`SyncActionState = { ok?: true; error?: string; result?: ImportResult }`).
- **UI:** em `app/(dashboard)/integracoes/page.tsx`, novo `Panel "RD Station CRM"` (admin/diretoria)
  com: um `<select name="branchId">` das praças (carregadas via RLS) + botão "Sincronizar"
  (client `useActionState`/`useFormStatus`). Ao `ok`, mostrar `${result.created} criados ·
  ${result.updated} atualizados · ${result.skipped} ignorados` e as primeiras ~10 mensagens de
  `result.errors` (`text-[12px] text-[var(--danger)]`), igual ao form de import CSV (`upload-form.tsx`).
  `state.error` em `--danger`. Se não for admin/diretoria, o painel não aparece (mesmo gate do CSV).
  LEI VISUAL (só `var(--...)`, pt-BR, radius 0). O histórico de sincronizações (M6) já lista
  `source='rdstation'` automaticamente.

## Dados & segurança

- Leituras de praças via `createServerSupabase` (RLS). Ingestão via `importLeads(getDb(), ...)`
  (privilegiado, após `requireRole`) — mesma trilha do CSV import do M6.
- `integration_runs` grava `source='rdstation'`, `kind='lead_import'`, contagens + `errors` +
  `user_id` (via `importLeads`, sem mudança).
- **Token do RD Station nunca logado** nem exposto em mensagem de erro ao usuário.
- Dedupe idempotente: re-sync casa por `(source='rdstation', external_crm_id)` → UPDATE (preserva
  praça/atribuições), como no M6.

## Tratamento de erros

- `isConfigured()` falso → "Conector RD Station não configurado (defina RDSTATION_CRM_TOKEN)."
- HTTP não-2xx do RD Station → `ParseIssue` + para a paginação (import parcial do que veio); a
  tela mostra os ignorados/erros.
- Exceção de rede/parse → `console.error` (sem token) + "Falha ao sincronizar com o RD Station."
- Praça de destino inválida → "Escolha uma praça de destino."
- Contato sem nome/id → `ParseIssue` + skip (contabilizado em `skipped`).

## Testes

- **Conector RD Station** (`tests/integrations/rdstation-connector.test.ts`, `httpGet` fake — sem
  rede): mapeia contatos de 1 página para `RawLeadRecord` (externalCrmId/fullName/branchName/defaults);
  paginação para em página vazia e respeita `MAX_PAGES`; contato sem nome → issue+skip; HTTP não-2xx
  → issue + para; `isConfigured()` (sem env → false; com env → true — salvar/restaurar
  `RDSTATION_CRM_TOKEN` por caso, como `resend.test.ts`).
- **`syncRemoteConnector`** (`tests/data/sync-connector.test.ts`, DB + connector fake): connector
  fake devolve `records`/`issues` → `importLeads` cria leads com `source='rdstation'`; `integration_runs`
  gravado com `source='rdstation'` e contagens corretas; re-sync do mesmo `external_crm_id` →
  `updated` (idempotente). Seed praça + admin actor; limpar no `afterAll`.
- **Sem rede em nenhum teste.** Suíte com `fileParallelism:false` (já configurado).

## Fora de escopo (M7)

- HubSpot / Pipedrive / Salesforce → marcos futuros (M7.2+), cada um um `RemoteLeadConnector`.
- OAuth / tabela `integration_connections` (só necessária p/ vendors OAuth) → futuro.
- Sync agendado (Vercel Cron) → futuro; o `syncRemoteConnector` já é reaproveitável por um cron.
- Deals/organizations/tasks do RD Station — só contatos→leads neste marco.
- Mapeamento de campos configurável (praça é escolhida no sync; campos usam defaults do M6).

## Critérios de aceite

- [ ] Fundação `RemoteLeadConnector` + `HttpGet`/`defaultHttpGet` + registro, sem quebrar o
      `csvConnector` do M6.
- [ ] `rdStationConnector` busca contatos (paginado), mapeia p/ `RawLeadRecord` com a praça-alvo,
      gated por `RDSTATION_CRM_TOKEN`, token nunca logado; testado com `httpGet` fake.
- [ ] `syncRemoteConnector` reusa `importLeads` (source='rdstation'); dedupe idempotente; grava
      `integration_runs`.
- [ ] `/integracoes`: painel RD Station com select de praça + "Sincronizar" (admin/diretoria),
      resultado criados/atualizados/ignorados + erros; gate "não configurado"; histórico lista
      `source='rdstation'`. LEI VISUAL.
- [ ] `.error`/`Number()`/datas-por-string respeitados; ingestão após `requireRole`.
- [ ] Suíte/typecheck/build verdes; E2E browser real (com `httpGet`/token fake em dev ou credencial
      real do Kaio); **sem migration remota**; smoke de produção. Documentar `RDSTATION_CRM_TOKEN`
      no `.env.local`/Vercel para ativar.
