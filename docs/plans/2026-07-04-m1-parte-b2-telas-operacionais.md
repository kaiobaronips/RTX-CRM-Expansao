# M1 · Parte B2 — Telas Operacionais (Cidades, Praça, Executivos, Assessores, Configurações) · Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Implementers: sonnet; reviewers: opus (diretiva do Kaio). Steps use `- [ ]`.

**Goal:** Completar o M1: cadastro e gestão de Praças (com 24 metas mensais + preenchimento em lote), página operacional da praça, cadastros de Executivos e Assessores, e Configurações (provisionamento de usuários pelo Admin, tema, auditoria) — tudo no visual aprovado do B1.

**Architecture:** Server Components + Server Actions. Caminho de dados padrão = `createServerSupabase()` (RLS decide o acesso). Exceção única: transação de criação de praça usa `lib/db.ts` (postgres direto, **bypassa RLS**) e por isso é **obrigatoriamente** precedida de `requireRole(["admin"])` e grava `actorId` na auditoria. Provisionamento de usuários usa a Admin API do Supabase (service role, server-only).

**Tech Stack:** Next 16, React 19 (useActionState), Supabase local, postgres (tx), Vitest, Playwright MCP (verificação do controlador).

## Global Constraints

- **LEI VISUAL** `docs/design/ui-direcao-visual.md` (aprovada): radius 0, sem sombra, vars semânticas apenas, sem hex cru, sem emoji, pt-BR, focus via outline. Primitivos existentes em `components/ui/` (Button, Field/Input, Panel, StatRow, EmptyState, Chip) — reusar, não recriar.
- **Metas**: opção 1 do Kaio — 24 metas mensais por praça; atalho de lote ("aplicar valor a todos"); acumulados derivados (`accumulatedTarget`). `createBranchWithGoals(db, input)` já existe e exige `monthlyTargets.length === 24` + `actorId`.
- **Papéis**: Admin cria/edita praças, executivos, assessores, usuários e metas. Diretoria lê tudo + edita metas (M1: leitura). Executivo lê a própria praça e gere assessores dela (RLS já cobre via supabase client).
- **Auditoria**: toda mutação grava `audit_logs` com o `user_id` do ator.
- **KPI regra do Kaio**: executivo ativo = só `active` (não mexer).
- **Segurança**: `SUPABASE_SERVICE_ROLE_KEY` (local) entra no `.env.local` (gitignored) — nunca no git/report; Admin API só em código server-only (`import "server-only"` onde couber).
- Gate por task: `pnpm test && pnpm typecheck && pnpm build`. Commits pt-BR convencionais.

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `lib/db.ts` | Singleton postgres server-only (SUPABASE_DB_URL) p/ transações. |
| `lib/data/audit.ts` | `logAudit(supabase, {resource, resourceId, action, oldValue?, newValue?})` (user_id = auth.uid() via RLS). |
| `lib/formulas/branch-goals.ts` + test | Helpers puros: `monthLabels(startDate)` (24 rótulos "jan/2027"), `goalsProgress(goals)` (meta acum., realizado acum., %). |
| `app/(dashboard)/branches/page.tsx` | Lista de praças (tabela densa) + botão `[+ Nova Praça]`. |
| `app/(dashboard)/branches/new-branch-dialog.tsx` | Dialog client: dados da praça + grid 24 metas + lote. |
| `app/(dashboard)/branches/actions.ts` | `createBranch` (requireRole admin → tx via lib/db → audit), `updateBranch`. |
| `app/(dashboard)/branches/[id]/page.tsx` | Página da praça: resumo (StatRow), metas×realizado (24 linhas), equipe, placeholders. |
| `app/(dashboard)/executives/page.tsx` + `executive-dialog.tsx` + `actions.ts` | Tabela + criar/editar executivo (supabase client, RLS; requireRole admin nas actions). |
| `app/(dashboard)/advisors/page.tsx` + `advisor-dialog.tsx` + `actions.ts` | Idem assessores (executivo pode criar da própria praça — RLS `advisors_rw_exec`). |
| `app/(dashboard)/settings/page.tsx` + `user-dialog.tsx` + `actions.ts` | Usuários (admin: Admin API + profile), Tema (applyTheme), Auditoria (últimos 50). |
| `lib/supabase/admin.ts` | Client Admin API server-only (service role). |
| `components/ui/data-table.tsx` | Tabela densa reutilizável (header 34px `--bg-app`, linhas 34px, borda subtil). |
| `components/dashboard/nav-items.ts` | Habilitar: Cidades, Executivos, Assessores, Configurações. |

---

## Task 1: Cidades — lista, Nova Praça (24 metas + lote), actions

**Files:** `lib/db.ts`, `lib/data/audit.ts`, `lib/formulas/branch-goals.ts`, `tests/formulas/branch-goals.test.ts`, `components/ui/data-table.tsx`, `app/(dashboard)/branches/{page.tsx,new-branch-dialog.tsx,actions.ts}`, modificar `components/dashboard/nav-items.ts` (Cidades → enabled).

**Interfaces:**
- Produces `lib/db.ts`: `getDb(): Sql` — singleton `postgres(process.env.SUPABASE_DB_URL!, { max: 1, prepare: false })`, módulo com `import "server-only"` (adicionar dep `server-only`? NÃO — usar guard `if (typeof window !== "undefined") throw` para não adicionar dependência).
- Produces `monthLabels(startDate: string): string[]` — 24 rótulos pt-BR "jul/2026" derivados de `buildMonthlyGoalRows`.
- Produces `goalsProgress(goals: {targetAmount:number; realizedAmount:number}[]): { totalTarget:number; totalRealized:number; pct:number|null }`.
- Produces server action `createBranch(prev, formData)`: `requireRole(["admin"])` → parse (nome, estado UF, tier, status, startDate, executiveId?, metas[24] números ≥0) → `createBranchWithGoals(getDb(), {..., actorId: profile.id})` → `revalidatePath("/branches")` → `{ ok: true }` | `{ error }`.

**TDD:** teste de `monthLabels` (24 itens; primeiro = mês do startDate; vira o ano corretamente) e `goalsProgress` (soma e pct; pct null quando target 0) — RED→GREEN.

**Dialog Nova Praça (client):**
- Campos: Nome*, Estado (UF, select 27), Classe (A/B/C)*, Status (planning/deployment/active → rótulos pt-BR Planejamento/Implantação/Ativa)*, Executivo responsável (select dos executivos sem praça ou "— depois —"), Data de início* (input date).
- Metas: input "Meta mensal padrão (R$)" + `Button` "Aplicar aos 24 meses" → preenche grid; grid 4×6 de inputs numéricos rotulados via `monthLabels` (recalcula ao mudar a data); validação: 24 valores ≥ 0.
- Submit via `useActionState(createBranch)`; sucesso fecha dialog (estado `ok`) e a lista revalida.
- Dialog: usar `@radix-ui/react-dialog` **já previsto na stack** — instalar `pnpm add @radix-ui/react-dialog` (única dep nova autorizada; overlay `rgba(0,0,0,.5)`, painel flat 720px, sem radius/sombra).

**Lista (`/branches`):** DataTable colunas Nome · Estado · Tier (Chip neutral) · Status (Chip: Ativa=success, Implantação=warning, Planejamento=neutral) · Executivo · Início · Meta 24m (BRL, `accumulatedTarget`) ; vazia → EmptyState "Nenhuma praça cadastrada" + botão no header do Panel. Nome → link `/branches/[id]`.

**Gate + commit:** `feat(ui): módulo Cidades com Nova Praça (24 metas + lote)`

---

## Task 2: Página da Praça (`/branches/[id]`)

**Files:** `app/(dashboard)/branches/[id]/page.tsx` (+ componentes locais se necessário).

- Fetch via supabase (RLS): branch, goals (24, `period_type='month'`, ordenadas), executives/advisors da praça.
- Header: nome da praça 24px/700 + Chips (Tier, Status) + "Início: dd/mm/aaaa"; botão "Voltar" (link /branches).
- StatRow: Meta do mês (BRL) · AUM (R$ 0 até M2) · Captação acumulada (soma `realized_amount`, hoje 0) · Ticket médio (0) · Concentração no executivo ("—" até M2) · Assessores ativos (count).
- Panel "Metas × Realizado": DataTable 24 linhas — Mês (`monthLabels`) · Meta (BRL) · Realizado (BRL) · % (realizado/meta ou "—"); rodapé com acumulados 6/12/18/24m (`accumulatedTarget`).
- Panel "Equipe local": executivo responsável + lista de assessores (nome, status Chip); vazio → EmptyState.
- Panels placeholder: Pipeline (M3), Cotistas (M2), Alertas (M3), Governança (M5), Pendências (M5).
- `notFound()` se branch inexistente/fora do escopo RLS.

**Gate + commit:** `feat(ui): página operacional da praça (resumo, metas × realizado, equipe)`

---

## Task 3: Executivos e Assessores (CRUD)

**Files:** `app/(dashboard)/executives/{page.tsx,executive-dialog.tsx,actions.ts}`, `app/(dashboard)/advisors/{page.tsx,advisor-dialog.tsx,actions.ts}`, nav-items (habilitar ambos).

- **Executivos** — lista DataTable: Nome · Praça · Status (Chip: active=success, hiring/attention=warning, replacement/dismissed=neutral/danger) · Início · Performance (Chip green/yellow/red → success/warning/danger). Dialog criar/editar: Nome*, Praça (select), Status, Data início, taxas opcionais (fee %, comissão %). Actions `createExecutive`/`updateExecutive`: `requireRole(["admin"])`, insert/update via supabase client, `logAudit`, revalidate. Vincular `branches.executive_id` quando praça selecionada e sem executivo.
- **Assessores** — idem: Nome*, Praça*, Executivo responsável (select filtrado pela praça), Status, Data entrada, Comissão (0,65%/0,80% select). Actions: **sem** requireRole admin rígido — deixar RLS decidir (admin tudo; executivo só a própria praça via `advisors_rw_exec`); em erro RLS → mensagem "Sem permissão para esta praça.". `logAudit` em sucesso.
- Rótulos de status em pt-BR na UI (mapa), valores em inglês no banco.

**Gate + commit:** `feat(ui): cadastros de executivos e assessores com auditoria`

---

## Task 4: Configurações (usuários, tema, auditoria)

**Files:** `lib/supabase/admin.ts`, `app/(dashboard)/settings/{page.tsx,user-dialog.tsx,actions.ts}`, nav-items (habilitar), `.env.local` (adicionar `SUPABASE_SERVICE_ROLE_KEY` local — NUNCA commitar).

- `lib/supabase/admin.ts`: `createAdminSupabase()` com `SUPABASE_SERVICE_ROLE_KEY` + guard anti-browser; usado SÓ em actions.
- Página (server): `requireRole(["admin"])` → senão redirect `/dashboard`.
  - **Seção Usuários:** DataTable (Nome · E-mail · Papel pt-BR · Status) + `[+ Novo Usuário]` dialog: Nome*, E-mail*, Senha temporária*, Papel (Administrador Geral/Diretoria/Executivo). Action `createUser`: requireRole admin → Admin API `createUser({email, password, email_confirm:true})` → insert `profiles` (role escolhido) → `logAudit` → revalidate. Duplicado → "E-mail já cadastrado.". Action `toggleUserStatus` (active/inactive) com audit.
  - **Seção Tema:** os 3 botões (labels do B1) com ✓ no ativo — client component reutilizando a lógica `applyTheme` (extrair para `lib/apply-theme.ts` client-safe e reusar no theme-menu para não duplicar).
  - **Seção Auditoria:** DataTable últimos 50 `audit_logs` (Data · Usuário (nome via join profiles) · Recurso · Ação) — visível na página (admin).
- **Gate + commit:** `feat(ui): configurações com provisionamento de usuários, tema e auditoria`

---

## Task 5: Gate final do M1 — verificação, screenshots, review de branch, merge

- [ ] `supabase db reset` (ambiente limpo) + re-seed admin (`scripts/seed-admin.mjs` c/ ADMIN_PASSWORD conhecido) + `pnpm test && pnpm typecheck && pnpm build`.
- [ ] Verificação no browser (controlador, Playwright): login → criar praça "Curitiba" (Tier A, metas em lote R$ 100.000) → conferir lista, página da praça (24 metas, acumulados), dashboard atualizado (meta consolidada ≠ 0, praças ativas) → criar executivo e assessor → conferir vínculos → Configurações: criar usuário diretoria, trocar tema, ver auditoria com os registros das ações acima. Screenshots das 5 telas novas em `docs/design/previews/` (branches.png, branch-detail.png, executives.png, advisors.png, settings.png).
- [ ] **Final whole-branch review (opus)** com `review-package $(git merge-base main HEAD) HEAD` + lista de Minors acumulados do ledger → 1 fixer p/ Critical/Important.
- [ ] Merge ff na `main` + push. Atualizar memória. **FIM DO M1.**

## Critérios de aceite (fecham o M1)

- [ ] Praças: criar (popup, 24 metas + lote), listar, página operacional completa (README §7).
- [ ] Executivos/Assessores cadastráveis e vinculados; RLS respeitada (executivo só a própria praça).
- [ ] Admin cria usuários com papel; login funciona para o novo usuário.
- [ ] Tema também em Configurações; auditoria visível com ator.
- [ ] Dashboard reflete os dados criados (contagens/meta consolidada).
- [ ] Suíte + typecheck + build verdes; review final aplicado; main pushed.

## Riscos

- `@radix-ui/react-dialog` versão compatível React 19 (usar latest). Trava global de radius/sombra pode exigir overrides no conteúdo do dialog (ok — é o desejado).
- Admin API local: service_role key via `supabase status -o json`.
- `revalidatePath` + dialog fechado via estado `ok` do useActionState — testar no browser (T5).
