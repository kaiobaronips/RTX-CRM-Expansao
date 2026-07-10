# M4 — Gestão de Executivos/Assessores + Comissões · Design (Spec)

> Marco 4 do RTX CRM Expansão. Fonte de verdade do produto: `README.md` (§12 Módulo G — Gestão de Executivos/Assessores + regras de performance/comissão; §22.18 `commissions`). Fonte de verdade visual: `docs/design/ui-direcao-visual.md` (LEI VISUAL — flat, radius 0, sem sombra, Eerie Black `#1b1b1b`, accent único `#3780B7`, sem emoji/gradiente, pt-BR). Aprovado por Kaio em 2026-07-10 (itens A e B confirmados; checkpoint de UI incluído).

## Objetivo

Aprofundar a gestão do time comercial: detalhes de Executivo e Assessor (carteira, concentração, captação, metas, performance), o cálculo e o fechamento mensal de **Comissões** (persistidas, com ciclo de pagamento), e os alertas de performance point-in-time.

## Decisões de produto (Kaio, 2026-07-10)

1. **Comissões:** fechamento mensal **persistido** — tabela `commissions` com snapshot de base × alíquota × valor e status `pending → paid`. É dinheiro; snapshot dá histórico, imutabilidade e controle de pagamento.
2. **Alertas de performance:** apenas os **point-in-time** computáveis hoje (concentração atual > 60%, assessor abaixo da meta do mês, assessor sem integralização no mês). Diferem-se os temporais ("60% por 2 meses consecutivos", "vermelho por ciclos recorrentes") — exigem histórico mensal de snapshots (fora do M4).
3. **Alíquotas fixas no código** (regras do README §12): executivo fee 0,2% / 0,1%; assessor 0,80% / 0,65%; limiar de concentração 60%. Editáveis viram item posterior.
4. **Base do fee do executivo = AUM da praça** (Σ `investors.current_balance` da praça), confirmado por Kaio (item A). Base da comissão do assessor = captação do mês do assessor.
5. **Três telas** (item B): `/comissoes`, `executives/[id]` (detalhe), `advisors/[id]` (detalhe).

## Arquitetura

Mesmo padrão do M1–M3: Server Components + Server Actions; leitura/escrita comum via `createServerSupabase()` (RLS decide); a geração/baixa de comissões é o caminho privilegiado novo (via `lib/db.ts` + `requireRole(["admin"])` + auditoria com ator). Migration aditiva **0009** cria `commissions` com RLS/grants próprios. Fórmulas puras testadas. Branch `feat/m4-gestao`. UI pt-BR, banco inglês/snake_case. Reaproveita M3: atribuição de aporte (`capital_contributions.executive_id/advisor_id`), metas por dimensão (`goals`), `computeSemaforo`, `realizedAccumulated`/`expectedAccumulated`/`attainmentPct`, AUM/captação.

Padrões de segurança inegociáveis (do M1–M3): caminho privilegiado só com `requireRole(["admin"])` antes de qualquer `getDb()` + `actorId` na auditoria; escrita RLS-delegada com `.select("id")` + checagem de zero-linhas; `logAudit` em toda mutação; migration nova com `grant ... to authenticated` explícito por tabela + RLS habilitada + policies por papel; transação de dinheiro com `db.begin()` e incrementos SQL-side; datas derivadas da string `YYYY-MM-DD` (nunca `new Date(string)`); `Number()` nas colunas numéricas do Supabase.

## 1. Migration 0009 — `commissions`

`supabase/migrations/0009_commissions.sql`:
- `create table public.commissions (id uuid pk default gen_random_uuid(), user_id uuid references public.profiles(id) on delete set null, branch_id uuid not null references public.branches(id) on delete cascade, advisor_id uuid references public.advisors(id) on delete set null, executive_id uuid references public.executives(id) on delete set null, base_amount numeric(14,2) not null, commission_rate numeric(6,5) not null, commission_amount numeric(14,2) not null, period_start date not null, period_end date not null, status text not null default 'pending' check (status in ('pending','paid','canceled')), created_at timestamptz not null default now(), updated_at timestamptz not null default now())`.
- CHECK de coerência: exatamente um beneficiário — `check (num_nonnulls(advisor_id, executive_id) = 1)`.
- Índices: `(branch_id, period_start)`, `(advisor_id)`, `(executive_id)`, `(status)`.
- Grants explícitos `to authenticated` + `enable row level security`.
- RLS: `commissions_admin` (`for all using (public.is_admin()) with check (public.is_admin())`) · `commissions_direction_read` (`for select using (public.current_role_name() = 'direction')`) · `commissions_exec_read` (`for select using (branch_id in (select public.current_executive_branch_ids()))`). Escrita só admin (geração/baixa é privilegiada).
- Regenerar `lib/supabase/types.ts`.

## 2. Fórmulas de comissão e performance (TDD puro)

`lib/formulas/commissions.ts`:
- `advisorCommissionRate(attainmentPct: number | null): number` — `>= 1.0` → `0.008`, senão `0.0065` (attainment null trata como abaixo → `0.0065`).
- `executiveFeeRate(attainmentPct: number | null): number` — `>= 1.0` → `0.002`, senão `0.001`.
- `commissionAmount(base: number, rate: number): number` — `Math.round(base * rate * 100) / 100` (centavos).
- Testes: bordas exatas (attainment 1.0 vira alíquota cheia; 0.99 vira reduzida; null → reduzida), arredondamento a centavos.

`lib/formulas/performance.ts`:
- `concentration(execOwnCaptation: number, branchTotalCaptation: number): number` — `branchTotalCaptation === 0 ? 0 : execOwnCaptation / branchTotalCaptation`.
- `CONCENTRATION_THRESHOLD = 0.60`.
- `executiveAlerts(input: { concentration: number }): string[]` — inclui `"Concentração acima de 60% — recrutar assessor"` se `concentration > CONCENTRATION_THRESHOLD`.
- `advisorAlerts(input: { attainmentPct: number | null; integralizationsThisMonth: number }): string[]` — `"Abaixo da meta do mês"` se `attainmentPct !== null && attainmentPct < 1`; `"Sem integralização no mês"` se `integralizationsThisMonth === 0`.
- Testes: cada gatilho ligado/desligado nas bordas (60% exato não dispara; 60,01% dispara).

## 3. Geração/baixa de comissões (privilegiado — `lib/data/commissions.ts`)

- `generateMonthlyCommissions(db, { periodStart, actorId })` — transacional, **admin-gated** (chamador usa `requireRole(["admin"])` antes). Para o mês (`periodStart` = `YYYY-MM-01`, `periodEnd` = último dia): apaga as comissões `pending` daquele período (nunca as `paid`/`canceled`); para cada **assessor** com captação no mês → base = captação do mês, rate = `advisorCommissionRate(atingimento do assessor no mês)`, insere linha; para cada **executivo** de praça ativa → base = AUM da praça, rate = `executiveFeeRate(atingimento do executivo no mês)`, insere linha. Auditoria (`resource: 'commissions'`, `action: 'generate'`, `resourceId: null`, `newValue` com contagem/período) com ator. Retorna `{ generated: number }`.
- `markCommissionPaid(supabase, id, actorId)` — RLS-delegada (cliente `createServerSupabase()`): `update commissions set status='paid' where id=$ and status='pending'` com `.select("id")`; zero-linhas → `{ error: "Sem permissão ou comissão já processada." }`; `logAudit` (`action: 'pay'`). Idempotência: só transiciona `pending → paid`.
- Server actions em `app/(dashboard)/comissoes/actions.ts`: `generateCommissionsAction` (`requireRole(["admin"])` → `getDb()` → `generateMonthlyCommissions` → revalidate) e `markPaidAction` (`requireRole(["admin"])` → `markCommissionPaid`).
- Testes de integração (`tests/data/commissions.test.ts`): geração cria linhas de assessor+executivo com base/rate corretos; regenerar substitui `pending` e preserva `paid`; `markCommissionPaid` só afeta `pending`.

## 4. UI

- **`/comissoes`** (nav novo, habilitar): seletor de mês (querystring), botão **"Gerar comissões do mês"** (admin), `DataTable` (Beneficiário · Tipo `Executivo`/`Assessor` (Chip) · Praça · Base · Alíquota (%) · Valor · Status (Chip pending=warning/paid=success/canceled=neutral) · ação **Baixar** para `pending`) + `StatRow` de totais (pendente, pago, total). Fetches `.error`-checados. Se não-admin: botões escondidos/mensagem.
- **`executives/[id]`** (detalhe, espelha `branches/[id]`): header com nome + status + `SemaforoChip`; `StatRow` (Carteira/AUM da praça · Captação própria · **Concentração %** · Nº assessores · Meta do mês · Realizado · Fee aplicável · Comissão do mês); painel Metas×Realizado (dimensão executivo, do M3); painel Assessores vinculados (`DataTable`); painel **Alertas** (de `executiveAlerts`). `.error`-checado; `Number()` nas leituras.
- **`advisors/[id]`** (detalhe): header nome + status + `SemaforoChip`; `StatRow` (Carteira · Captação do mês · Captação acumulada · Meta do mês · % atingimento · **Comissão aplicável** · Integralizações (nº cotistas) · Ticket médio); painel Metas×Realizado (dimensão assessor); painel **Alertas** (de `advisorAlerts`).
- Links das listas `executives`/`advisors` para os respectivos `[id]`.
- **Definições (sem ambiguidade):** captação própria do executivo = Σ `amount` de `capital_contributions` com `executive_id = X` **e** `advisor_id is null` (aporte feito direto pelo executivo, sem assessor); concentração = captação própria ÷ captação total da praça (Σ aportes da praça); integralizações do assessor no mês = **nº de linhas** de `capital_contributions` com `advisor_id = X` no mês; ticket médio = captação do mês ÷ integralizações (0 se não houver).

## Fora de escopo (não-M4)

Alertas temporais multi-mês (concentração 2 meses consecutivos, vermelho recorrente — exigem histórico/snapshot mensal); bônus e "comissão sobre carteira" automáticos (permanecem campos de cadastro manuais); relatórios/exportações (M5); integração CRM externo (M6); edição das alíquotas.

## Testes & Gate

- Fórmulas (commissions/performance) TDD puro com bordas.
- Integração da 0009: RLS (executivo lê só as da própria praça e NÃO escreve; admin gera/baixa; diretoria lê tudo) + `generateMonthlyCommissions`/`markCommissionPaid`.
- Gate por task: `pnpm test && pnpm typecheck && pnpm build`. Gate final: `db reset` + suíte + E2E browser (gerar comissões do mês → conferir linhas assessor/executivo com base/rate corretos → baixar uma → detalhes de executivo (concentração/alerta) e assessor (comissão/alertas) → auditoria) + screenshots + review final opus + merge + aplicar 0009 no remoto + smoke de produção. Commits pt-BR.

## Critérios de aceite (M4)

- [ ] `commissions` criada com RLS (admin escreve, diretoria/executivo-da-praça leem); provado por teste.
- [ ] Geração mensal transacional e idempotente (substitui `pending`, preserva `paid`), auditada com ator; baixa `pending → paid`.
- [ ] Alíquotas corretas (0,2/0,1 exec por atingimento; 0,80/0,65 assessor por atingimento); base exec = AUM da praça, base assessor = captação do mês.
- [ ] `/comissoes` opera geração + baixa + totais; `executives/[id]` e `advisors/[id]` com carteira/concentração/comissão/alertas.
- [ ] Alertas point-in-time (concentração>60%, abaixo da meta, sem integralização) exibidos.
- [ ] Suíte/typecheck/build verdes; produção atualizada com 0009.
