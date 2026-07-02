# Design — M1 Fundação · Dashboard Operacional de Expansão (Grupo RTX)

- **Data:** 2026-07-02
- **Autor:** Kaio Pirolo (Gerente de Expansão) + Claude
- **Status:** Aprovado para especificação de implementação
- **Marco:** M1 — Fundação (primeiro de 6 marcos)
- **Fonte de verdade do produto:** `README.md`
- **Fonte de verdade visual:** `docs/design-system.md` + `docs/dashboard-spec.md` + `src/styles/tokens.css` (design system **Close CRM SaaS**). O `_archive/design-system.attio.DEPRECATED.md` está **obsoleto** e não deve ser usado.

---

## 1. Objetivo do M1

Entregar a **fundação** de um sistema operacional real (não protótipo com dados mockados) sobre a qual os demais marcos serão construídos sem refatoração estrutural. Ao fim do M1, deve ser possível:

1. Fazer login (auth real).
2. Navegar pelo shell corporativo (sidebar escura + topbar + page header) seguindo o design system Close CRM.
3. Criar e gerenciar **praças** (cidades) a partir de uma tela que começa vazia, só com `[+ Nova Praça]`.
4. Cadastrar **executivos** e **assessores** vinculados às praças.
5. Definir **metas mensais granulares** por praça (até 24 meses).
6. Ver a **Visão Executiva** consolidada, com a estrutura completa de KPIs — os indicadores de contagem já reais, os financeiros zerados até M2+.
7. Ter controle de **papéis/permissões** (Admin Geral, Diretoria, Executivo) imposto no nível do banco (RLS) e **auditoria** das alterações.

### Não-objetivos do M1 (ficam para marcos seguintes)

- CRM de leads, funil e kanban (M2).
- Oportunidades, pipeline ponderado, forecast, semáforo (M3).
- Painéis de performance/comissões de executivos e assessores (M4).
- Relatórios, exportações (PDF/Excel/CSV), one-pager e automações (M5).
- Conectores com CRM externo — HubSpot/Pipedrive/RD Station/Salesforce (M6).

O schema e a arquitetura do M1 já preveem esses módulos, mas **não os implementam**.

---

## 2. Stack e decisões de arquitetura

| Camada | Escolha | Motivo |
|---|---|---|
| Framework | **Next.js 16 (App Router) + React 19 + TypeScript 5** | Ditado pelos docs de design; ecossistema Vercel. |
| Estilo | **Tailwind CSS 4** + `src/styles/tokens.css` (Close CRM) | Fonte de verdade visual já implementada em tokens. |
| Primitivos de UI | **Radix UI** (Dialog, Select, Separator, Tabs, Tooltip) | Acessibilidade; já previsto nos docs. |
| Backend/DB | **Supabase (Postgres gerenciado)** | Schema relacional do README §22 encaixa 1:1. |
| Auth | **Supabase Auth** (e-mail/senha) | Sem cadastro público; Admin provisiona usuários. |
| Autorização | **Row-Level Security (RLS)** no Postgres | Papéis impostos no banco, não só no frontend. |
| Arquivos | **Supabase Storage** | Preparado para PDFs/exports (usado em M5). |
| Deploy | **Vercel** | Fluxo padrão do time. |
| Idioma | **UI em pt-BR**, **banco em inglês/snake_case** | README §29. |

### Decisões que melhoram/ajustam o README (com justificativa)

1. **Sem coluna de senha na tabela de usuários.** O README §22.1 previa `password_hash`; com Supabase Auth as senhas ficam em `auth.users`. Usamos uma tabela **`profiles`** (1:1 com `auth.users`) para os dados de aplicação. *Motivo: não duplicar/segurança.*
2. **Metas moram na tabela `goals`, não em colunas na `branches`.** O README §22.4 previa `monthly_goal`, `goal_6m`, `goal_12m`, `goal_18m`, `goal_24m` na `branches`. Como a decisão foi **meta mensal granular (opção 1)**, a fonte de verdade é a tabela `goals` (uma linha por mês). Os acumulados de 6/12/18/24 meses são **derivados por soma**, não digitados. *Motivo: evitar dupla fonte de verdade e cálculos inconsistentes.*
3. **Migrations incrementais e aditivas.** O ERD completo é desenhado agora (seção 4.1), mas cada marco cria só as tabelas que usa. Adicionar tabelas depois é aditivo em Postgres, sem refatorar. *Motivo: YAGNI sem perder a visão do todo.*

---

## 3. Estrutura de pastas

```txt
RTX-CRM-Expansao/
├─ app/
│  ├─ globals.css                 # @import tailwindcss + tokens.css
│  ├─ layout.tsx                  # root layout, fonte Inter
│  ├─ login/page.tsx              # tela de login
│  └─ (dashboard)/
│     ├─ layout.tsx               # DashboardShell (sidebar + topbar)
│     ├─ dashboard/page.tsx       # Visão Executiva
│     ├─ branches/page.tsx        # Cidades (lista + Nova Praça)
│     ├─ branches/[id]/page.tsx   # Página operacional da praça
│     ├─ executives/page.tsx      # Cadastro de executivos
│     ├─ advisors/page.tsx        # Cadastro de assessores
│     └─ settings/page.tsx        # Config (usuários, papéis) — Admin
├─ components/
│  ├─ ui/                         # ds-card, action-button, ds-badge, etc.
│  └─ dashboard/                  # sidebar, top-search-bar, page-header, metric-tile...
├─ lib/
│  ├─ supabase/                   # clients (server/browser), types
│  ├─ auth/                       # helpers de sessão/papéis
│  └─ formulas/                   # cálculos centralizados (KPIs, acumulados)
├─ supabase/
│  ├─ migrations/                 # SQL versionado (M1 core)
│  └─ seed.sql                    # roles, permissions, products, admin
├─ src/styles/tokens.css          # (já existe) Close CRM
└─ docs/                          # README, design-system, dashboard-spec, specs/
```

> Observação: o `dashboard-spec.md` sugere caminhos ligeiramente diferentes (ex.: `/components` na raiz). Vamos padronizar em App Router com `app/` + `components/` na raiz, mantendo `src/styles/tokens.css` onde já está. O import em `app/globals.css` será ajustado ao caminho real.

---

## 4. Modelo de dados

### 4.1 ERD completo (visão do todo — nem tudo é criado no M1)

```
profiles ──< executives >── branches ──< advisors
   │             │             │            │
   │             │             │            └─< (M2) leads, opportunities
   │             │             └─< goals (metas mensais)
   │             │             └─< (M2+) investors, capital_contributions
   │             └─< (M2) leads, opportunities
   └─ role ── roles ──< permissions
audit_logs (transversal)

Tabelas M1 (criadas agora):  roles, permissions, profiles, products,
                             branches, executives, advisors, goals, audit_logs
Tabelas futuras (aditivas):  leads, opportunities, investors, activities, meetings,
                             proposals, capital_contributions, commissions, weekly_reports
```

### 4.2 Tabelas do M1 (campos)

**roles**
`id` · `name` (admin | direction | executive) · `description` · `created_at` · `updated_at`

**permissions**
`id` · `role_id → roles.id` · `resource` · `action` (read|create|update|delete) · `allowed` (bool) · timestamps

**profiles** (1:1 com `auth.users`)
`id` (= auth uid) · `name` · `email` · `role_id → roles.id` · `status` (active|inactive) · timestamps

**products** (semeado com os 5 planos)
`id` · `name` · `code` · `term_days` (null p/ D+2) · `term_label` · `min_investment` · `monthly_return_min` · `monthly_return_max` · `active` · timestamps

**branches** (praças)
`id` · `name` · `state` · `tier` (A|B|C) · `status` (planning|deployment|active) · `start_date` · `executive_id → executives.id` (nullable) · timestamps
*(sem colunas de meta — ver `goals`)*

**executives**
`id` · `user_id → profiles.id` (nullable) · `branch_id → branches.id` · `name` · `status` (hiring|active|attention|replacement|dismissed) · `start_date` · `management_fee_rate` · `commission_rate` · `performance_status` (green|yellow|red) · timestamps
*(campos derivados — own_book, concentration_percentage — calculados, não persistidos no M1)*

**advisors**
`id` · `user_id → profiles.id` (nullable) · `branch_id → branches.id` · `executive_id → executives.id` · `name` · `status` (active|attention|dismissed) · `onboarding_start_date` · `commission_rate` · `performance_status` · timestamps

**goals** (metas mensais granulares — decisão opção 1)
`id` · `branch_id → branches.id` · `executive_id` (nullable) · `advisor_id` (nullable) · `period_type` (month|quarter|semester|year|custom) · `period_start` (date) · `period_end` (date) · `target_amount` (numeric) · `realized_amount` (numeric, default 0) · `status` · timestamps

**audit_logs**
`id` · `user_id → profiles.id` · `resource` · `resource_id` · `action` · `old_value` (jsonb) · `new_value` (jsonb) · `ip_address` · `created_at`

### 4.3 Metas (opção 1 — mensal granular)

- Ao criar uma praça, o sistema gera **24 linhas em `goals`** (`period_type = 'month'`), uma para cada mês a partir de `start_date`.
- O usuário preenche o `target_amount` de cada mês. **Atalho de preenchimento em lote**: "aplicar valor X a todos", "aplicar aos meses 1–N" e "crescimento de Y% ao mês" para gerar rapidamente.
- **Acumulados de 6/12/18/24 meses** = `SUM(target_amount)` dos respectivos intervalos — calculados em `lib/formulas`, nunca digitados.
- `realized_amount` começa em 0 e será alimentado por integralizações/aportes a partir de M2.

### 4.4 Semeadura (seed)

- **roles**: `admin`, `direction`, `executive`.
- **permissions**: matriz inicial por papel (Admin = tudo; Direction = leitura global + update de metas; Executive = leitura da própria praça).
- **products**: EVOLVE (60d, 1–1,5%, R$5k) · PRIVATE (120d, 1–1,9%, R$10k) · PRO (12m, 1–2,8%, R$10k) · SELECT (18m, 1–3,5%, R$50k) · D+2 (sem prazo, 1–1,4%, R$200k).
- **admin inicial**: perfil do Kaio como Admin Geral (via Supabase Auth + `profiles`).

---

## 5. Autenticação e autorização

- **Login** por e-mail/senha (Supabase Auth). **Sem signup público** — Admin cria usuários em `/settings`.
- **Sessão** via Supabase SSR (cookies) nos Server Components; middleware protege as rotas `(dashboard)`.
- **Papéis e RLS** (imposto no Postgres):

| Papel | branches | executives / advisors / goals | profiles | audit_logs |
|---|---|---|---|---|
| **Admin Geral** | CRUD total | CRUD total | CRUD total | leitura |
| **Diretoria** | leitura (todas) + update de metas | leitura (todas) | leitura | leitura |
| **Executivo** | leitura só da sua praça | leitura/gestão só da sua praça | leitura do próprio | — |

- Toda alteração relevante (create/update/delete em branches, executives, advisors, goals, metas, permissions) grava em **`audit_logs`**.

---

## 6. Módulo Praças (Cidades) — coração do M1

### 6.1 Tela Cidades (`/branches`)
- Começa **vazia** (nenhuma cidade pré-carregada), exibindo apenas o botão `[+ Nova Praça]` e um empty state (padrão Close CRM).
- Após criação, lista as praças (tabela densa: Nome, Estado, Tier, Status, Executivo, Data de início).

### 6.2 Popup "Nova Praça" (Radix Dialog)
Campos (README §7):
- **Nome da praça** (texto)
- **Classe** (Tier A | Tier B | Tier C — select)
- **Status operacional** (Planejamento | Implantação | Ativa — select)
- **Executivo responsável** (select entre executivos cadastrados; opcional na criação)
- **Data de início** (date picker)
- **Metas mensais** (bloco de até 24 meses, com atalho de preenchimento em lote — seção 4.3)

Ao salvar: cria `branches` + as 24 linhas de `goals`, e a praça passa a refletir em todo o sistema.

### 6.3 Página operacional da praça (`/branches/[id]`)
Estrutura padrão **pronta** (mesmo que alguns blocos fiquem vazios até marcos futuros):
- Resumo executivo (Nome, Tier, Status, Executivo, Data de início).
- Cards/KPIs da praça (§7): Meta do mês, AUM atual, Captação acumulada, Ticket médio, Concentração no executivo, Alertas. *(financeiros = 0 até M2+.)*
- Metas × realizado (tabela mensal a partir de `goals`).
- Equipe local (executivo + assessores).
- Placeholders estruturais para: Pipeline, Cotistas, Alertas, Governança, Pendências (preenchidos em M2–M5).

---

## 7. Visão Executiva (Dashboard `/dashboard`)

Tela inicial pós-login. Estrutura completa do README §6:
- **KPI cards** (topo): AUM consolidado · Captação do mês · Meta mensal + % · Cotistas integralizados · Ticket médio · Nº executivos ativos · Nº assessores ativos.
  - No M1: **nº praças/executivos/assessores** e **meta consolidada** já reais; **AUM/captação/cotistas/ticket = 0** até M2+.
- **Gráficos**: evolução mensal do AUM; captação por praça (estrutura pronta, dados conforme disponíveis).
- **Rankings**: praças por atingimento de meta; executivos e assessores por captação (vazios até haver dados).
- **Tabela de alertas críticos** (estrutura pronta; regras de semáforo entram em M3).
- **Regra de consolidação (§6)**: nenhum número da visão geral é digitado — tudo é calculado a partir das bases (`lib/formulas`).

---

## 8. UI/UX e portão de checkpoint

- **Regra inegociável**: seguir Close CRM (`docs/design-system.md`, `docs/dashboard-spec.md`, `tokens.css`). **Não inventar** cor, fonte, espaçamento, borda, radius, sombra ou token (README §23).
- Sidebar escura `#191919`, fundo `#F9F9F9`, azul `#3780B7`, densidade compacta, sem gradientes/sombras fortes/emojis.
- **Navegação (sidebar)**: usar as telas do **README §24** em pt-BR (Visão Geral, Cidades, CRM, Pipeline, Leads, Executivos, Assessores, Relatórios, Configurações) — **não** os itens do exemplo Close CRM (Inbox/Opportunities/Contacts/Workflows), que são só referência visual. No M1, ficam **ativos**: Visão Geral, Cidades, Executivos, Assessores, Configurações. Os demais (CRM, Pipeline, Leads, Relatórios) aparecem **desabilitados / "em breve"** até seus marcos.
- **⛔ PORTÃO OBRIGATÓRIO:** antes de construir qualquer layout/tela, **parar e alinhar com o Kaio** — ele fornecerá instruções e modelos de referência. Nenhuma UI é desenhada antes desse alinhamento. Este portão é uma etapa explícita do plano de implementação.

---

## 9. Critérios de aceite do M1

- [ ] Login real funcionando; rotas do dashboard protegidas.
- [ ] 3 papéis com RLS efetiva (Executivo não enxerga praça alheia).
- [ ] Admin cria usuários em `/settings`.
- [ ] Tela Cidades inicia vazia, com `[+ Nova Praça]`.
- [ ] Criar praça grava `branches` + 24 metas mensais; reflete na lista e na página da praça.
- [ ] Cadastro de executivos e assessores vinculados a praças.
- [ ] Metas mensais com preenchimento em lote; acumulados 6/12/18/24m calculados.
- [ ] Visão Executiva com estrutura completa; KPIs de contagem reais.
- [ ] `audit_logs` registrando alterações.
- [ ] Visual 100% derivado do Close CRM + tokens (validado no checkpoint com o Kaio).
- [ ] 5 planos semeados em `products`.

## 10. Riscos e questões em aberto

- **Supabase**: será necessário criar o projeto Supabase e configurar as env vars (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). Definir no início da implementação.
- **Divergência de cidades** entre RTF (§6) e README (§2): irrelevante para o build — as praças começam vazias e são criadas pelo usuário.
- **Checkpoint de UI**: a construção do shell/telas depende do alinhamento visual com o Kaio; o plano deve sequenciar o trabalho para bater nesse portão antes de codar layout.
