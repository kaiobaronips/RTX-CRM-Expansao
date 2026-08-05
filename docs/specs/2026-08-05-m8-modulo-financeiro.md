# M8 — Módulo Financeiro (Design/Spec)

**Data:** 2026-08-05
**Projeto:** RTX CRM Expansão
**Marco:** M8 (novo módulo). Depende de M1–M7.2 (em produção, `main = cd08a9a`).

## Objetivo

Entregar a **visão financeira consolidada para a diretoria**: capital captado × AUM atual ×
rentabilidade paga aos cotistas × comissões da equipe — hoje espalhados entre aportes, cotistas,
metas e comissões, e em parte **inexistentes como dado**.

O módulo tem duas metades:

1. **Consolidado** (`/financial`) — lê e agrega o que já existe + a rentabilidade nova, com
   evolução de 12 meses.
2. **Origem do dado** (`/financial/rentabilidade`) — lançamento da rentabilidade **por cotista
   por competência**, que hoje não existe em lugar nenhum do sistema.

## Contexto que motivou o desenho (achados no código)

1. **`products` está vazia.** A tabela existe desde `0001` com `monthly_return_min/max`, mas
   nenhuma migration faz seed e nenhuma tela cadastra produto. A "rentabilidade contratada" não
   existe como dado.
2. **`current_balance` nunca rende.** Em `lib/data/contributions.ts:91-92` o saldo só é
   incrementado pelo valor do aporte. Consequência: hoje **AUM ≡ capital captado**, sempre. A
   diferença entre os dois *é* a rentabilidade acumulada, e ela nunca foi lançada.

Portanto "capital captado × AUM × rentabilidade" **não** são três leituras de bases existentes.
São uma base + uma entrada de dado nova. O módulo cria essa origem.

## Decisões do Kaio (brainstorming 2026-08-05)

| Decisão | Escolha |
|---|---|
| Natureza do módulo | **Capital + custo do capital**. Sem receita da RTX, sem margem, sem DRE. |
| Origem da rentabilidade | **Valor por cotista por competência** (varia mês a mês por cliente). |
| Destino da rentabilidade | **Por linha: paga ou reinvestida.** Só reinvestida capitaliza o saldo. |
| Geração em lote | **Taxa base no diálogo** → pré-preenche `saldo × taxa`; diretoria edita exceções. |
| Import CSV | **Fora de escopo.** Só geração + edição na tela. |
| Acesso | **Somente liderança** (admin + diretoria). Executivo → "Acesso restrito". |
| Dimensão temporal | **Mês corrente + série de 12 meses com gráfico** (SVG inline). |

### Fora de escopo (explícito)

- Receita da RTX, taxa de gestão/spread, margem, DRE. Se virar marco depois, se apoia na tabela
  criada aqui sem migration adicional de rentabilidade.
- Import CSV de rentabilidade.
- Cadastro/seed de `products` — a tabela continua vazia e sem uso.
- Relatório novo em `/reports` (os 8 existentes ficam inalterados).

## Arquitetura

### 1. Migration `0013_investor_returns.sql`

```sql
create table if not exists public.investor_returns (
  id uuid primary key default gen_random_uuid(),
  investor_id uuid not null references public.investors(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  competence date not null,                      -- sempre o dia 1 do mês (YYYY-MM-01)
  amount numeric(14,2) not null default 0 check (amount >= 0),
  disposition text not null check (disposition in ('paid','reinvested')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index investor_returns_investor_competence_uidx
  on public.investor_returns (investor_id, competence);
create index investor_returns_branch_competence_idx
  on public.investor_returns (branch_id, competence);
create index investor_returns_competence_idx on public.investor_returns (competence);
```

- `branch_id` **denormalizado** (vem do cotista no momento do lançamento): permite RLS e
  agregação por praça sem join, e preserva o histórico financeiro na praça em que o valor foi
  pago. Risco aceito: cotista que troque de praça mantém lançamentos antigos na praça antiga —
  **intencional**.
- `competence` é `date` normalizada no dia 1. Validação por **regex de string** (`DATE_RE` do
  padrão do projeto) — nunca `new Date(string)`.
- `unique (investor_id, competence)` = 1 lançamento por cotista por mês. É o que torna a geração
  idempotente no nível do banco.

**RLS** (`is_direction_or_admin()`, helper existente em `0005_rls.sql:22`, mesmo padrão de
`integration_runs`):

```sql
alter table public.investor_returns enable row level security;
grant select, insert, update on public.investor_returns to authenticated;

create policy investor_returns_direction_all on public.investor_returns
  for all to authenticated
  using (public.is_direction_or_admin())
  with check (public.is_direction_or_admin());
```

Executivo não lê nem escreve — a restrição fica no banco, não só na tela (defense-in-depth, igual
`/integracoes`).

**Nenhuma coluna nova em `investors`.**

### 2. Mudança de significado de `current_balance`

`investors.current_balance` passa a ser **saldo com rentabilidade reinvestida**, mantido por
recomputação:

```
current_balance = invested_amount + Σ(investor_returns.amount where disposition = 'reinvested')
```

**Por que recomputar em vez de incrementar:** incremento (`saldo += rentabilidade`) duplica se a
competência for regerada ou uma linha editada — exatamente o defeito encontrado no gate do M4
(fechamento de comissões duplicava beneficiário já pago). A recomputação é **idempotente por
construção**: não é um delta, é uma reconciliação a partir da verdade. Ela também permite
**reverter** corretamente uma edição de `reinvested` → `paid`.

**Compatibilidade com `registerContribution`:** o serviço existente incrementa `invested_amount` e
`current_balance` no mesmo valor, então o invariante acima é preservado sem alterar aquele código.

**Alcance sistêmico:** `current_balance` é lido em 10 pontos (`dashboard`, `branches/[id]`,
`executives/[id]`, `lib/data/commissions.ts`, e os relatórios `cotistas`, `por-praca`,
`executivo-consolidado`, `performance-executivos`). Todos passam a refletir a rentabilidade
reinvestida automaticamente — o AUM do `/dashboard` e o do `/financial` nunca divergem. Esse é o
motivo de recomputar em vez de derivar só dentro do módulo: duas definições de AUM no mesmo
sistema seria pior que a complexidade da recomputação. **É o ponto de maior alcance do marco** e
vai explicitamente no E2E do gate.

### 3. Fórmulas puras — `lib/formulas/financial.ts`

TDD, zero I/O, zero acesso a `Date` a partir de string.

| Função | Contrato |
|---|---|
| `capitalRaised(investors)` | Σ `investedAmount` dos cotistas `status === 'active'` |
| `returnsCost(rows)` | Σ `amount` das linhas da competência |
| `commissionsCost(rows)` | Σ `amount` das comissões da competência |
| `totalCapitalCost(returnsCost, commissionsCost)` | soma |
| `costOverAum(cost, aum)` | `aum > 0 ? cost / aum : null` (null quando não há base) |
| `suggestedReturn(balance, ratePct)` | `Math.round(balance * ratePct / 100 * 100) / 100` — mesmo arredondamento de `commissionAmount` |
| `monthlySeries(contributions, returns, ref, months = 12)` | 12 pontos `{ monthKey, aumEnd, captation, cost }` |

`monthlySeries` deriva `aumEnd` de cada mês como
`Σ(aportes com data ≤ fim do mês) + Σ(rentabilidades reinvestidas com competência ≤ o mês)` —
**sem tabela de snapshot**. Chaves de mês por manipulação de string (`YYYY-MM`), seguindo
`monthKeyFromDateString` de `lib/formulas/crm.ts`. Meses sem dado retornam ponto com zero (a série
tem sempre 12 pontos, para o gráfico não ter buracos).

**Base de aportes:** as leituras de `capital_contributions` deste módulo filtram
`status = 'confirmed'` — resolve o MINOR de backlog do M3 ("status='confirmed' filter") dentro do
código novo, sem tocar nas telas existentes. Divergência conhecida e aceita: `capitalRaised`
considera só cotistas `active`, enquanto a série mensal soma os aportes confirmados
independentemente do status atual do cotista (a série é histórica; o card é posição corrente).

Reusa sem alterar: `aumTotal`, `monthCaptation`, `avgTicket` (`lib/formulas/crm.ts`).

### 4. Data layer — `lib/data/investor-returns.ts`

Caminho **privilegiado transacional** (`getDb()` + `db.begin`), no mesmo padrão de
`registerContribution` e `generateMonthlyCommissions`. As ações chamam
`requireRole(["admin","direction"])` **antes** de `getDb()`.

- **`generateCompetenceReturns(db, { competence, branchId?, baseRatePct, actorId })`**
  - valida `competence` (regex, dia 1) e `baseRatePct` (número finito ≥ 0)
  - seleciona cotistas `status = 'active'` (opcionalmente filtrados por praça) **que ainda não
    têm linha naquela competência**
  - insere `amount = suggestedReturn(current_balance, baseRatePct)`, `disposition = 'paid'`
  - **NÃO sobrescreve linha existente** — preserva o que a diretoria já editou (lição do M4)
  - `recomputeInvestorBalances` dos cotistas afetados
  - `logAudit` com ator, dentro da tx
  - retorna `{ created, skipped }`
- **`updateInvestorReturn(db, { id, amount, disposition, actorId })`**
  - atualiza a linha, recomputa o saldo do cotista dono, audita — tudo na mesma tx
- **`recomputeInvestorBalances(tx, investorIds)`** — interno:
  ```sql
  update public.investors i
     set current_balance = i.invested_amount + coalesce(r.total, 0),
         updated_at = now()
    from (select investor_id, sum(amount) as total
            from public.investor_returns
           where disposition = 'reinvested' and investor_id = any(...)
           group by investor_id) r
   where ...
  ```
  (com `left join`/`coalesce` para zerar quem não tem reinvestida)

Leituras do consolidado usam `createServerSupabase` (RLS aplica), nunca `getDb` — padrão do M5.
Todo `.error` de leitura é checado; toda coluna numérica passa por `Number()`.

### 5. Telas

#### `/financial` — consolidado

Guard: `getCurrentProfile` → papel ∈ {admin, direction}; senão renderiza "Acesso restrito"
(mesmo padrão de `/integracoes`).

- Seletor de **competência** (mês) via query string, validado por regex
- `StatRow`: **Capital captado** (acumulado) · **AUM atual** · **Captação do mês** · **Cotistas
  ativos**
- Painel **Custo do capital — {mês}**: rentabilidade lançada · comissões da competência · custo
  total · custo sobre AUM (%)
- **Gráfico de evolução do AUM — 12 meses**: SVG inline, barras verticais, dependency-free
  (`package.json` não ganha dependência), cores por `var(--...)`, radius 0, sem sombra, sem
  gradiente. Atende o `README §5` ("gráfico de evolução mensal do AUM"). Rótulos de mês em pt-BR;
  eixo com valor máximo formatado. Acessível: `role="img"` + `aria-label` descrevendo a série.
- Tabela **por praça**: praça · captado · AUM · rentabilidade do mês · comissões · custo total ·
  custo %
- Estados vazios via `EmptyState`; erro de leitura → `EmptyState` (nunca tela quebrada)

#### `/financial/rentabilidade` — lançamento da competência

- Seletor de competência (mesma convenção da tela anterior)
- `DataTable`: cotista · praça · saldo · valor · destino (`Chip` "Paga" / "Reinvestida")
- Botão **Gerar competência** → diálogo Radix (padrão `decision-dialog.tsx` do M5.3) com campo de
  **taxa base (%)** e select opcional de praça → `useActionState`/`useFormStatus`, resultado
  "N criados · M já existentes"
- **Editar** linha → diálogo com valor + destino
- Botões de gestão só para liderança (a rota inteira já é gated; a RLS é a segunda barreira)

Duas rotas em vez de uma porque são duas responsabilidades (ler consolidado × lançar dado) e a
página única acumularia 4 painéis + gráfico + tabela de 47+ linhas.

**Nav:** item **"Financeiro"** em `components/dashboard/nav-items.ts`, logo após "Comissões".

**LEI VISUAL:** pt-BR, radius 0, sem sombra/gradiente/emoji, exclusivamente `var(--...)` (nenhum
hex literal — o gráfico SVG inclusive), nenhum badge colorido fora de `Chip`/`SemaforoChip`.

### 6. Segurança

- `requireRole(["admin","direction"])` **antes** de `getDb()` em toda ação
- RLS `investor_returns_direction_all` bloqueia executivo no banco
- `logAudit` com ator em **toda** mutação (geração e edição), dentro da transação
- Nenhum segredo logado
- Sem route handler novo → sem a lacuna de guard herdada do M5

### 7. Testes

| Arquivo | Cobertura |
|---|---|
| `tests/financial.test.ts` | fórmulas puras: custo, custo/AUM com AUM 0 → null, `suggestedReturn` (arredondamento), `monthlySeries` com virada de ano, mês sem dado → ponto zero, série sempre com 12 pontos |
| `tests/schema-investor-returns.test.ts` | RLS: admin lê/escreve, diretoria lê/escreve, **executivo bloqueado na leitura e na escrita**; CHECK de `disposition`; unique `(investor_id, competence)` |
| `tests/investor-returns.test.ts` | **regerar competência não duplica nem sobrescreve editado**; `reinvested` capitaliza o saldo; `paid` não altera saldo; editar `reinvested → paid` **reverte** o saldo; audit gravado com ator |

O teste de reversão é a prova de que a recomputação é reconciliação e não delta — é o teste que
protege contra o defeito do M4.

### 8. Riscos assumidos

1. `branch_id` denormalizado congela o histórico na praça do lançamento (intencional).
2. A mudança de significado de `current_balance` altera números exibidos em 6 telas já em
   produção. Desejado, mas é o maior alcance do marco → E2E obrigatório no gate.
3. Sem `products`, a taxa base é digitada a cada geração; não há taxa contratada persistida.

## Critérios de aceitação

1. Migration `0013` aplicada local e no remoto (via pooler), com RLS conferida.
2. `/financial` mostra capital captado, AUM, captação do mês, cotistas, custo do capital e custo
   sobre AUM, com números batendo com `/dashboard` e `/comissoes`.
3. Gráfico de 12 meses renderiza sem dependência nova e respeita a LEI VISUAL.
4. `/financial/rentabilidade` gera a competência com taxa base, permite editar valor e destino.
5. Lançamento `reinvested` faz o AUM subir acima do capital captado — visível também em
   `/dashboard` e na página da praça.
6. Regerar a competência não duplica linha nem sobrescreve valor editado.
7. Editar `reinvested → paid` reverte o saldo ao valor anterior.
8. Executivo: `/financial` e `/financial/rentabilidade` → "Acesso restrito"; leitura direta da
   tabela bloqueada por RLS.
9. Suíte completa verde, typecheck e build limpos.
10. Review final opus INLINE aprovado; merge ff em `main`; smoke de produção OK.
