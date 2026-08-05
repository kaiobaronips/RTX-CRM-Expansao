# M9 — Automação da Governança Semanal (Vercel Cron) (Design/Spec)

**Data:** 2026-08-05
**Projeto:** RTX CRM Expansão
**Marco:** M9 (fino). Depende de M5.2 (`generateWeeklyReports`) e M5.3 (`sendWeeklyDigest`), ambos em produção.

## Objetivo

O README pede geração automática do one-pager semanal e envio automático do digest. Hoje as duas
coisas existem e funcionam, mas **só por botão manual** em `/governanca`. Este marco adiciona o
gatilho automático semanal, sem reescrever nenhuma das duas operações.

## Escopo

- Route handler `GET /api/cron/weekly-governance`, protegido por `CRON_SECRET`.
- `vercel.json` com um cron semanal apontando para ele.
- Reuso **sem alteração** de `generateWeeklyReports` e `sendWeeklyDigest`.
- **Sem migration.** Nenhuma mudança de schema.

**Fora de escopo:** UI nova, configuração de horário pela interface, digest por praça,
notificação de falha (o resultado fica no log da execução do Vercel e na auditoria).

## Decisões

| Questão | Decisão |
|---|---|
| Semana processada | A **semana que acabou** (`isoWeekRange` sobre "agora menos 7 dias"), porque o cron roda na segunda de manhã e o one-pager útil é o da semana encerrada. |
| Horário | Segunda-feira, **11:00 UTC = 08:00 BRT** (`0 11 * * 1`). |
| Autenticação | Header `Authorization: Bearer <CRON_SECRET>`, que o Vercel envia automaticamente quando a env `CRON_SECRET` existe. Sem match → **401**, sem executar nada. |
| Envio de email | Reusa o gate existente: `getEmailSender()` nulo → gera o one-pager, **pula o envio** e devolve 200 informando que o email não está configurado. O cron nunca falha só por falta da chave. |
| Ator | `null` (sistema). O JSON de auditoria marca `trigger: "cron"` para distinguir do botão manual. |

## Achado de desenho que este marco corrige

`sendWeeklyDigest` audita via `logAudit(supabase, …)`, que chama `supabase.auth.getUser()` e
**retorna cedo quando não há usuário autenticado**. Num cron não existe sessão, então o envio
automático gravaria o email sem nenhuma linha de auditoria — violando a regra "logAudit em toda
mutação".

**Correção:** o orquestrador do cron grava sua própria linha de auditoria (`resource:
'weekly_governance'`, `action: 'cron'`) com `user_id = null`, usando o caminho privilegiado
(`getDb()`), que não depende de sessão. A auditoria do cron passa a existir e fica distinguível
da manual. `sendWeeklyDigest` **não é alterado** — seu `logAudit` continua sendo o registro do
envio manual.

## Arquitetura

### 1. Orquestrador — `lib/data/weekly-governance-run.ts`

Toda a lógica vive aqui, fora do route handler, para ser testável sem HTTP:

```ts
export type GovernanceRunDeps = {
  db: Sql;                                  // privilegiado (getDb)
  supabase: SupabaseClient<Database>;       // admin (service-role), p/ o digest ler sem sessão
  sender: EmailSender | null;               // null = email não configurado
  now: Date;                                // injetável p/ testar sem depender do relógio
};

export type GovernanceRunResult = {
  weekStart: string;
  weekEnd: string;
  generated: number;
  digest: "sent" | "skipped_no_email" | "failed";
  recipients: number;
  error?: string;
};

export async function runWeeklyGovernance(deps: GovernanceRunDeps): Promise<GovernanceRunResult>
```

Passos: deriva a semana encerrada (`isoWeekRange` sobre `now - 7 dias`, via constructor numérico
— nunca `new Date(string)`) → `generateWeeklyReports(db, {weekStart, weekEnd, actorId: null})` →
se `sender` for nulo, `digest: "skipped_no_email"`; senão `sendWeeklyDigest({supabase, sender,
week: weekStart, weekEnd, actorId: null})` → grava auditoria própria em `audit_logs` via `db`
com `{trigger: "cron", week_start, generated, digest, recipients}`.

Falha do envio **não** derruba a execução: o one-pager já foi gerado, então o resultado volta
`digest: "failed"` com a mensagem, e a auditoria registra isso.

### 2. Route handler — `app/api/cron/weekly-governance/route.ts`

```ts
export async function GET(request: Request): Promise<Response>
```

- Lê `CRON_SECRET`. **Ausente → 503** (`{error: "Cron não configurado"}`), nunca executa sem
  proteção.
- Compara com `Authorization: Bearer …` em **tempo constante** (`timingSafeEqual` sobre buffers
  de mesmo tamanho). Divergência → **401**.
- Monta as dependências (`getDb()`, `createAdminSupabase()`, `getEmailSender()`, `new Date()`) e
  chama `runWeeklyGovernance`.
- Sucesso → **200** com o `GovernanceRunResult` em JSON. Exceção → **500** com mensagem genérica,
  logando `err.message` (nunca o objeto cru, nunca o segredo).
- `export const dynamic = "force-dynamic"` — a rota nunca pode ser cacheada.

Este handler tem guard próprio: rotas em `app/api/` não são cobertas pelo layout-guard de
`(dashboard)` nem pelo matcher do middleware (lacuna já documentada no M5).

### 3. `vercel.json`

```json
{
  "crons": [
    { "path": "/api/cron/weekly-governance", "schedule": "0 11 * * 1" }
  ]
}
```

Primeiro `vercel.json` do projeto — só a chave `crons`, sem sobrescrever nada que o Vercel já
infere do Next.js.

## Segurança

- Segredo comparado em tempo constante; **nunca logado**.
- Sem `CRON_SECRET` a rota se recusa a executar (503) em vez de rodar aberta.
- `getDb()` e o client admin só são construídos **depois** da checagem do segredo — mesmo
  princípio do `requireRole` antes de `getDb()` nas server actions.
- Auditoria com `trigger: "cron"` em toda execução que muta algo.

## Testes

`tests/data/weekly-governance-run.test.ts` (DB real + fakes):
- gera o one-pager da semana encerrada e devolve `generated > 0`
- `sender` nulo → `digest: "skipped_no_email"`, one-pager gerado assim mesmo
- `sender` fake que envia → `digest: "sent"` com a contagem de destinatários
- `sender` fake que falha → `digest: "failed"`, execução não lança e o one-pager permanece
- auditoria gravada com `trigger: "cron"` em todos os casos
- reexecução da mesma semana é idempotente (herda o UPSERT de `generateWeeklyReports`)

## Critérios de aceitação

1. `GET /api/cron/weekly-governance` sem header → 401; com o segredo correto → 200 e JSON do
   resultado.
2. Sem `RESEND_API_KEY`, o cron gera o one-pager e devolve `digest: "skipped_no_email"` (200).
3. Auditoria mostra `weekly_governance` / `cron` após cada execução.
4. `vercel.json` registra o cron; ele aparece na aba Cron Jobs do projeto após o deploy.
5. Suíte completa verde, typecheck e build limpos.
6. Smoke de produção: rota sem segredo → 401.
