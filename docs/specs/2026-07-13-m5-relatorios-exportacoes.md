# M5 — Relatórios & Exportações (Design/Spec)

**Data:** 2026-07-13
**Projeto:** RTX CRM Expansão
**Marco:** M5 (fatiado — ver Escopo). Depende de M1–M4 (em produção).

## Objetivo

Entregar o **Módulo N — Relatórios e Exportações** (README §19): uma tela `/reports`
com os 8 relatórios obrigatórios, filtros (período, praça, executivo, assessor,
status) e exportação em **CSV, Excel (.xlsx) e PDF**. Cada relatório tem uma única
fonte de verdade consumida igualmente pela tela, pelo export e pela impressão.

## Escopo (decisão do Kaio, 2026-07-13)

**M5 = Relatórios + Exportações apenas.** O one-pager semanal (`weekly_reports`),
o critério de semáforo "2 ciclos consecutivos abaixo da meta" (diferido no M3) e o
envio de resumo semanal por email para a diretoria ficam para um marco próprio
(**M5.2 — Governança Semanal**), por serem um subsistema distinto que exige tabela
nova, lógica de geração e infra de email/agendamento.

## Decisão de motor de exportação (default recomendado; Kaio ausente na pergunta)

- **CSV:** nativo, sem dependência (montagem de string com escaping RFC 4180).
- **Excel (.xlsx):** biblioteca `exceljs` (server-only, dentro do route handler —
  não entra no bundle do cliente).
- **PDF:** view **print-friendly** (`/reports/print`) estilizada com CSS de impressão
  no design system → `window.print()` → "Salvar como PDF". Fidelidade visual total,
  sem infra pesada no serverless. (Se no futuro quiser PDF server-side real, troca-se
  só o motor — a fonte de dados do relatório não muda.)

## Arquitetura

### Fonte única por relatório (`lib/reports/`)

Um **registry** de relatórios. Cada relatório implementa a interface:

```ts
export type ReportFilters = {
  periodStart?: string; // 'YYYY-MM-01' (mês inicial, inclusivo)
  periodEnd?: string;   // 'YYYY-MM-01' (mês final, inclusivo)
  branchId?: string;    // uuid
  executiveId?: string; // uuid
  advisorId?: string;   // uuid
  status?: string;      // depende do relatório (ex.: status de cotista/comissão/oportunidade)
};

export type ReportColumn = {
  key: string;
  header: string;               // rótulo pt-BR
  align?: "left" | "right";
  format?: "text" | "currency" | "percent" | "date" | "number";
};

export type ReportResult = {
  columns: ReportColumn[];
  rows: Record<string, string | number | null>[];
  meta?: { title: string; subtitle?: string; totals?: Record<string, number> };
};

export type ReportDefinition = {
  key: string;                  // slug estável (ex.: 'executivo-consolidado')
  label: string;                // rótulo pt-BR no seletor
  supportedFilters: (keyof ReportFilters)[]; // filtros que este relatório respeita
  statusOptions?: { value: string; label: string }[]; // se suporta 'status'
  run: (supabase: SupabaseClient<Database>, filters: ReportFilters) => Promise<ReportResult>;
};
```

**Regras invioláveis de cada `run`:**
- Consulta via `createServerSupabase()` (client de sessão) → **RLS aplica**: executivo
  só enxerga suas praças; diretoria/admin enxergam tudo. Nenhum relatório usa `getDb()`.
- `.error` checado em toda query; em falha retorna `ReportResult` vazio com meta de erro
  (a tela e o export tratam como "sem dados / erro").
- `Number(...)` em toda coluna numérica do Postgres antes de agregar.
- Mês derivado de string `YYYY-MM` via `.slice`/`.split` ou constructor numérico do
  `Date` — **nunca** `new Date(stringDeData)`.
- Reutiliza as fórmulas já existentes (`lib/formulas/crm.ts`, `metas.ts`, `forecast.ts`,
  `semaforo.ts`, `commissions.ts`, `performance.ts`, `lib/data/semaforo-status.ts`) —
  os relatórios **não** reimplementam matemática; agregam o que já existe.

### Os 8 relatórios (README §19)

Colunas exatas e filtros por relatório (todas as colunas monetárias em BRL, percentuais
com 2 casas):

1. **executivo-consolidado** — uma linha por praça + linha de total. Colunas: Praça,
   AUM, Captação (mês/período), Meta do período, Atingimento %, Cotistas, Ticket médio,
   Semáforo. Filtros: `periodStart`, `periodEnd`, `branchId`.
2. **por-praca** — por praça: Praça, Tier, Status, AUM, Captação, Meta, Realizado,
   Atingimento %, Cobertura, Semáforo. Filtros: `periodStart`, `periodEnd`, `branchId`.
3. **pipeline** — oportunidades abertas: Praça, Etapa, Qtde, Valor potencial, Valor
   ponderado. Mais agregado por etapa. Filtros: `branchId`, `executiveId`, `advisorId`.
4. **captacao** — aportes no período: Data, Praça, Executivo, Assessor, Cotista, Produto,
   Valor. Total no rodapé. Filtros: `periodStart`, `periodEnd`, `branchId`, `executiveId`,
   `advisorId`.
5. **cotistas** — investors: Nome, Praça, Produto, Saldo atual, Status. Filtros:
   `branchId`, `status` (active/redeemed/inactive).
6. **comissoes** — commissions do período: Beneficiário, Tipo (Executivo/Assessor),
   Praça, Base, Alíquota, Valor, Status. Totais por status. Filtros: `periodStart`,
   `periodEnd`, `branchId`, `status` (pending/paid/canceled).
7. **performance-executivos** — por executivo: Executivo, Praça, AUM da praça, Captação,
   Concentração %, Atingimento %, Comissão, Semáforo. Filtros: `periodStart`, `periodEnd`,
   `branchId`, `executiveId`.
8. **performance-assessores** — por assessor: Assessor, Praça, Executivo, Captação do mês,
   Meta, Atingimento %, Integralizações, Ticket médio, Comissão. Filtros: `periodStart`,
   `periodEnd`, `branchId`, `executiveId`, `advisorId`.

> Consistência com M4: números de comissão/atingimento point-in-time seguem a mesma
> convenção já usada nas telas de detalhe (esperado-até-hoje para o mês corrente). Os
> relatórios de período fechado usam o mês/intervalo do filtro.

### Motor de exportação (`lib/export/`)

- `csv.ts`: `toCsv(result: ReportResult): string` — cabeçalho a partir de `columns`,
  valores formatados como texto plano (moeda/percent renderizados em pt-BR ou crus?
  **Decisão:** valores crus numéricos no CSV/Excel (melhor para reprocessar em planilha);
  a tela e o PDF aplicam a formatação visual). Escaping RFC 4180 (aspas, vírgula,
  quebra de linha).
- `xlsx.ts`: `toXlsx(result: ReportResult): Promise<Buffer>` — via `exceljs`, uma
  planilha, cabeçalho em negrito, colunas numéricas com tipo numérico, largura auto.

### Entrega dos arquivos

- **Route handler** `app/(dashboard)/reports/export/route.ts` (GET): lê `?report=<key>&format=<csv|xlsx>&<filtros>`, valida `report` contra o registry e `format`,
  roda `definition.run(await createServerSupabase(), filters)`, serializa e responde com
  `Content-Disposition: attachment; filename="<key>-<periodo>.<ext>"` e o content-type
  correto. RLS preservada (client de sessão). Auth garantida pelo layout `(dashboard)`.
- **Print/PDF**: rota `app/(dashboard)/reports/print/page.tsx` — renderiza o relatório
  selecionado com um layout de impressão (cabeçalho RTX + filtros aplicados + tabela),
  CSS `@media print`, e dispara `window.print()` ao carregar (via um client component
  pequeno). O botão "Imprimir (PDF)" na `/reports` abre essa rota com os mesmos params.

### Tela `/reports` (`app/(dashboard)/reports/page.tsx`)

- Server component. `searchParams`: `report` (default: primeiro do registry), + filtros.
- Barra: `<select>` de relatório (8 opções) + inputs de filtro condicionais aos
  `supportedFilters` do relatório escolhido (mês inicial/final, praça, executivo, assessor,
  status) + botão "Aplicar" (form GET) — mesmo padrão do seletor de mês de `/comissoes`.
- Painel com `DataTable` renderizando `columns`/`rows` (formatação por `column.format`),
  totais no rodapé se `meta.totals`.
- Ações no header do Panel: links `CSV`, `Excel`, `Imprimir (PDF)` que carregam os mesmos
  `searchParams` para a rota de export/print.
- `EmptyState` quando sem linhas ou erro.
- Habilita o item de nav "Relatórios" (`enabled: true`).
- **LEI VISUAL:** pt-BR, radius 0, sem sombras, sem hex literal (só `var(--...)`), sem
  emoji/gradiente/badge colorido fora de Chip/SemaforoChip. Coerente com as telas atuais.

## Dados & Filtros

- **Praça/Executivo/Assessor** nos selects de filtro: carregados via `createServerSupabase`
  (RLS → executivo só vê os seus). UUID validado por regex antes de usar; inválido é
  ignorado (sem filtro).
- **Período**: dois seletores de mês (`YYYY-MM`), inicial ≤ final; default = mês corrente
  em ambos. Derivação de datas segura por timezone.
- **Status**: `statusOptions` do relatório (só aparece se o relatório suporta).

## Tratamento de erros

- Query com `.error` → relatório retorna vazio + a tela mostra `EmptyState "Erro ao
  carregar dados"`. Export com erro → responde 200 com arquivo contendo só cabeçalho, ou
  400 se `report`/`format` inválidos. Print com erro → EmptyState (não dispara window.print).
- Nenhum dado sensível em log além do `console.error` padrão já usado no projeto.

## Testes

- **Funções de relatório** (`tests/reports/*.test.ts`): para cada relatório, semear dados
  numa praça de teste e afirmar colunas/linhas/totais corretos e que os filtros restringem
  como esperado. Pelo menos um teste de **isolamento por RLS** (executivo de outra praça
  não vê linhas alheias) reusando o harness `asUser` já existente.
- **Serializadores** (`tests/export/*.test.ts`): `toCsv` (escaping de vírgula/aspas/quebra),
  `toXlsx` (gera buffer não-vazio, cabeçalho correto — leitura de volta via exceljs).
- **Registry**: todo `key` é único; todo relatório declara `supportedFilters` coerentes.
- Suíte roda com `fileParallelism: false` (já configurado; relatórios varrem dados globais).

## Fora de escopo (M5)

- One-pager semanal / `weekly_reports` / semáforo de 2 ciclos / email digest → **M5.2**.
- Integração com CRM externo (HubSpot/Pipedrive/RD/Salesforce) → **M6**.
- Agendamento/cron, geração assíncrona de relatórios pesados, cache de relatórios.
- PDF server-side real (fica como possível troca futura de motor).

## Critérios de aceite

- [ ] `/reports` lista os 8 relatórios; seletor + filtros condicionais funcionam.
- [ ] Cada relatório retorna dados corretos (agregações reusando fórmulas), respeitando
      filtros e **RLS** (provado por teste, incl. isolamento por praça).
- [ ] Export **CSV** e **Excel** baixam o mesmo conteúdo exibido, com filtros aplicados;
      **PDF** via view de impressão fiel ao design.
- [ ] A tela, o export e o print consomem a mesma função de relatório (sem divergência).
- [ ] LEI VISUAL respeitada; nav "Relatórios" habilitada.
- [ ] Suíte/typecheck/build verdes; E2E browser real; produção atualizada (sem migration
      nova — M5 não altera schema).
