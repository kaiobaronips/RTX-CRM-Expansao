# M5.3 — Governança: Decisões + Envio do Digest por Email (Design/Spec)

**Data:** 2026-07-16
**Projeto:** RTX CRM Expansão
**Marco:** M5.3 (fatiado do M5.2). Depende de M1–M5.2 (em produção).

## Objetivo

Completar a Governança Semanal iniciada no M5.2 com os dois itens diferidos:
**(A)** um registro estruturado de **decisões de governança** (decisão, responsável,
próximo passo, prazo, status) por semana — README §5/§24 ("Toda reunião semanal deve
gerar one-pager, decisões, responsáveis e próximos passos") — e **(B)** o **envio real
do digest semanal por email** para a diretoria, via Resend. As decisões entram no digest
(tela `/governanca`, view de impressão e email).

## Escopo (decisão, 2026-07-16 — Kaio ausente na pergunta; defaults recomendados)

- **Envio por email:** construído **por completo, ativado por env**. A integração Resend +
  os testes (com sender injetado/fake) são entregues agora; o envio fica **gated** por
  `RESEND_API_KEY` + `RESEND_FROM`. Sem essas vars, a ação "Enviar digest" responde
  "Email não configurado". Quando o Kaio setar a chave e verificar o domínio
  (grupo-rtxholding.com) no Vercel, passa a enviar de verdade — sem mudança de código.
- **Destinatários:** perfis com papel **admin ou diretoria** e status **ativo** (lidos do
  banco; sem lista fixa). Entram/saem automaticamente conforme provisionamento.
- **Decisões:** registro **completo** — decisão, responsável (usuário do sistema), próximo
  passo, prazo e status (aberta/concluída/cancelada), vinculado à semana e opcionalmente a
  uma praça (`branch_id` nulo = decisão consolidada).

## Arquitetura

### Parte A — Decisões

#### Dados — migration 0012 (`governance_decisions`)

```sql
create table public.governance_decisions (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  branch_id uuid references public.branches(id) on delete cascade, -- nulo = consolidada
  decision text not null,
  responsible_user_id uuid references public.profiles(id) on delete set null,
  next_step text,
  due_date date,
  status text not null default 'open' check (status in ('open', 'done', 'canceled')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index governance_decisions_week_idx on public.governance_decisions (week_start desc);
create index governance_decisions_branch_idx on public.governance_decisions (branch_id);
grant select, insert, update, delete on public.governance_decisions to authenticated;
alter table public.governance_decisions enable row level security;

-- Leitura: liderança tudo; executivo vê as da sua praça + as consolidadas (branch_id nulo).
create policy governance_decisions_read on public.governance_decisions
  for select to authenticated
  using (
    public.is_direction_or_admin()
    or branch_id is null
    or branch_id in (select public.current_executive_branch_ids())
  );
-- Escrita só admin/diretoria.
create policy governance_decisions_write on public.governance_decisions
  for all to authenticated
  using (public.is_direction_or_admin())
  with check (public.is_direction_or_admin());
```

Aditiva; reusa `is_direction_or_admin()` / `current_executive_branch_ids()`.

#### Data layer (`lib/data/governance-decisions.ts`)

Escrita **RLS-delegada** (recebe `createServerSupabase()`, NÃO `getDb()`) — a policy
`governance_decisions_write` decide; validação de forma acontece antes; permissão real é o
RLS (zero linhas = negado), mesmo padrão de `updateStageProbabilities`.

- `createDecision(supabase, input): Promise<{ ok: true; id: string } | { error: string }>`
  — `input = { weekStart: string; branchId: string | null; decision: string;
  responsibleUserId: string | null; nextStep: string | null; dueDate: string | null }`.
  Valida `weekStart`/`dueDate` = `^\d{4}-\d{2}-\d{2}$` (dueDate opcional), `decision` não
  vazio. `insert(...).select("id")`; `error || rows.length===0 → { error: "Sem permissão." }`;
  `logAudit(supabase, { resource:"governance_decisions", resourceId:id, action:"create", newValue })`.
- `updateDecision(supabase, input): Promise<{ ok: true } | { error: string }>` — `input =
  { id: string; decision?; branchId?; responsibleUserId?; nextStep?; dueDate?; status? }`.
  Valida `status ∈ {open,done,canceled}` se enviado; `update(...).eq("id",id).select("id")`;
  zero linhas → "Sem permissão."; `logAudit(action:"update")`.
- Datas por string/regex; nunca `new Date(string)`.

#### UI — painel "Decisões da semana" em `/governanca`

- Server: carregar `governance_decisions` da semana selecionada com join
  `branches(name)` e `responsible:profiles!governance_decisions_responsible_user_id_fkey(name)`
  via `createServerSupabase` (RLS aplica). `.error` → `EmptyState "Erro ao carregar dados"`.
- `DataTable`: Decisão, Praça (nome ou "Consolidada"), Responsável (nome ou "—"), Próximo
  passo, Prazo (`formatDateBR`), Status (`Chip` — open→neutral "Aberta", done→success
  "Concluída", canceled→warning "Cancelada"). Para admin/diretoria, cada linha tem "Editar";
  há botão "Nova decisão".
- Diálogo (client, `useActionState`): campos decisão (textarea), praça (select das praças +
  "Consolidada"=null), responsável (select de perfis admin/diretoria/exec), próximo passo,
  prazo (date), status (no editar). Submete via `createDecisionAction`/`updateDecisionAction`
  em `app/(dashboard)/governanca/actions.ts` (requireRole apenas como UX; RLS decide).
  `revalidatePath("/governanca")`.
- Executivo: vê a tabela (RLS filtra), **sem** botões de criar/editar (`canManage =
  admin|direction`). LEI VISUAL.

### Parte B — Envio do Digest por Email

#### Sender Resend (`lib/email/resend.ts`)

- Dep nova: `resend`. Env (ambas opcionais): `RESEND_API_KEY`, `RESEND_FROM`
  (ex.: `"Grupo RTX <governanca@grupo-rtxholding.com>"`).
- `export type EmailSender = { send(msg: { to: string[]; subject: string; html: string }):
  Promise<{ ok: true } | { error: string }> };`
- `export function getEmailSender(): EmailSender | null` — se faltar `RESEND_API_KEY` ou
  `RESEND_FROM`, retorna `null` (feature desligada). Caso contrário, um sender que instancia
  `new Resend(apiKey)` e chama `resend.emails.send({ from, to, subject, html })`, mapeando
  erro para `{ error }` e sucesso para `{ ok: true }`. Este é o **único** módulo que toca a
  SDK da Resend.

#### Render do email (`lib/email/weekly-digest-html.ts`)

- `renderWeeklyDigestEmail(input: { week: string; weekEnd: string; rows: DigestRow[];
  decisions: DigestDecision[] }): { subject: string; html: string }` — **função pura**.
- `DigestRow = { branchName: string; weeklyTarget: number; realizedAmount: number;
  achievementPercentage: number | null; openPipeline: number; trafficLightStatus:
  "green"|"yellow"|"red" }`. `DigestDecision = { decision: string; branchName: string | null;
  responsibleName: string | null; nextStep: string | null; dueDate: string | null; status:
  string }`.
- `subject = "Resumo Semanal — Grupo RTX (semana de {DD/MM/AAAA})"`.
- HTML **table-based com estilos inline**. ⚠️ **Exceção documentada à LEI VISUAL:** clientes
  de email não suportam CSS custom properties (`var(--...)`) nem folhas externas — este é o
  ÚNICO lugar do projeto com **hex literal inline**, mantendo a paleta institucional
  (`#1b1b1b` texto, `#3780B7` acento, `#e5e5e5` bordas, `#f7f7f7` faixa de cabeçalho).
  Semáforo como texto colorido (verde `#2e7d32`/amarelo `#b8860b`/vermelho `#c0392b`) —
  imagens/badges externos não renderizam em email. pt-BR; valores em BRL via
  `Intl.NumberFormat`; percent 2 casas (null → "—"). Inclui a tabela por praça + a seção
  "Decisões da semana". Datas via `formatDateBR` (string, sem `new Date(string)`).

#### Serviço de envio (`lib/data/weekly-digest.ts`)

`sendWeeklyDigest(input: { supabase: SupabaseClient<Database>; sender: EmailSender;
week: string; weekEnd: string; actorId: string | null }): Promise<{ ok: true; recipients:
number } | { error: string }>`:
- Carrega `weekly_reports` da semana (`.select(... branches(name))`); vazio → `{ error:
  "Sem one-pager para esta semana. Gere primeiro." }`. `.error` → `{ error: "Falha ao
  carregar o one-pager." }`.
- Carrega `governance_decisions` da semana (join praça/responsável) — pode ser vazio.
- Carrega **destinatários**: perfis com papel `admin`/`direction` e `status='active'`
  (`profiles` join `roles`); dedup de emails; vazio → `{ error: "Nenhum destinatário
  (admin/diretoria) ativo." }`.
- `renderWeeklyDigestEmail(...)` → `{ subject, html }`; `sender.send({ to: recipients,
  subject, html })`; se `{ error }` → repassa `{ error: "Falha ao enviar: ..." }`.
- `logAudit(supabase, { resource:"weekly_digest", resourceId:null, action:"email",
  newValue:{ week, recipients: recipients.length } })`.
- Retorna `{ ok: true, recipients: recipients.length }`.
- **Testável** com `sender` fake (registra a chamada) — sem rede. `Number()` nos numéricos;
  datas por string.

#### Ação + UI

- `sendDigestAction(prev, formData)` em `app/(dashboard)/governanca/actions.ts`:
  `requireRole(["admin","direction"])` (UX; RLS já protege as leituras). Valida `week` =
  segunda-feira (via `isoWeekRange`). `const sender = getEmailSender(); if (!sender) return
  { error: "Email não configurado (defina RESEND_API_KEY e RESEND_FROM)." };`. Chama
  `sendWeeklyDigest({ supabase: await createServerSupabase(), sender, week, weekEnd,
  actorId })`. `revalidatePath`. Retorna `{ ok, recipients }` ou `{ error }`.
- Botão "Enviar digest à diretoria" no header do painel do one-pager (`/governanca`), ao
  lado de "Imprimir digest" — client `useActionState`/`useFormStatus`, só admin/diretoria.
  Mostra "Enviado para N destinatários" ou o erro (incl. "Email não configurado").

### Print digest (M5.2) — incluir decisões

- `app/(dashboard)/governanca/print/page.tsx` ganha, após a tabela de números, a seção
  "Decisões da semana" (mesma leitura de `governance_decisions` da semana). Mantém o guard
  de vazio/erro sem `PrintTrigger`. LEI VISUAL (var(--...)) — o print é HTML do app, não
  email.

## Dados & datas

- Datas derivadas de string/constructor numérico; comparação `YYYY-MM-DD`. Nunca
  `new Date(stringDeData)`.
- `Number()` em toda coluna numérica; `.error` checado em toda leitura.
- Leituras via `createServerSupabase` (RLS). Escritas de decisões RLS-delegadas; envio de
  email após `requireRole`.

## Tratamento de erros

- Query `.error` → `EmptyState "Erro ao carregar dados"` (telas) / `{ error }` (ações).
- Envio: sender null → "Email não configurado…"; sem one-pager → "Gere o one-pager
  primeiro"; sem destinatários → mensagem; falha da Resend → "Falha ao enviar: …"
  (`console.error` sem vazar chave).
- Decisão inválida (texto vazio, data fora do formato, status inválido) → `{ error }`.

## Testes

- **RLS `governance_decisions`** (`tests/db/schema-governance-decisions.test.ts`): colunas;
  CHECK status; RLS — admin/diretoria escrevem+leem; executivo lê decisão da sua praça e as
  consolidadas (`branch_id null`), **não** as de outra praça; executivo não escreve. Harness
  `asUser`.
- **Data layer** (`tests/data/governance-decisions.test.ts`): `createDecision`/`updateDecision`
  como admin (SupabaseClient autenticado, harness de `stage-probabilities.test.ts`) gravam e
  auditam; como executivo → "Sem permissão" (zero linhas RLS).
- **Render de email** (`tests/email/weekly-digest-html.test.ts`, puro): subject com a data;
  html contém nomes de praça, valores BRL, rótulos de semáforo e a seção de decisões; sem
  dados de decisão ainda renderiza a tabela de números.
- **`sendWeeklyDigest`** (`tests/data/weekly-digest.test.ts`, com DB + sender fake): monta
  destinatários (admin/diretoria ativos), chama `sender.send` com `to`/`subject`/`html`
  corretos, grava audit; retorna `recipients`; sem one-pager → erro; sem destinatários →
  erro. Sender fake registra a mensagem (sem rede).
- **getEmailSender** (`tests/email/resend.test.ts`): sem env → `null`; com env → objeto com
  `send` (não chama a rede no teste — só verifica o gating e a forma).
- Suíte com `fileParallelism:false` (já configurado).

## Fora de escopo (M5.3)

- Cron/agendamento do envio (continua manual, por botão) → troca futura.
- Templates de email configuráveis / múltiplos idiomas.
- Anexo de PDF real no email (o corpo HTML é o digest; o PDF continua via
  `/governanca/print` → "Salvar como PDF").
- `/tasks`, `/risks`, `/financial` (outros módulos do README) — não fazem parte da governança
  semanal.

## Critérios de aceite

- [ ] `governance_decisions` com RLS por praça/consolidada; CRUD (admin/diretoria) em
      `/governanca`; executivo lê (suas praças + consolidadas), sem criar/editar.
- [ ] Decisões aparecem no one-pager (tela), no print e no email.
- [ ] Envio do digest por email construído e testado (sender fake); **gated por
      `RESEND_API_KEY`/`RESEND_FROM`** — sem elas, ação responde "Email não configurado".
- [ ] Destinatários = admins + diretoria ativos (data-driven); envio auditado.
- [ ] Render de email com estilos inline (exceção documentada à LEI VISUAL); telas/print
      seguem LEI VISUAL (var(--...)).
- [ ] `.error`/`Number()`/datas-por-string; escrita de decisões RLS-delegada; envio após
      `requireRole`.
- [ ] Suíte/typecheck/build verdes; E2E browser real; **migration 0012 no remoto** via
      pooler; smoke de produção. Documentar no README/`.env.local` as vars
      `RESEND_API_KEY`/`RESEND_FROM` a setar no Vercel para ativar o envio.
