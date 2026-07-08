-- M3: atribuição de aporte (executivo/assessor) + probabilidades editáveis
-- por etapa do funil (stage_probabilities). Aditivo — não recria
-- capital_contributions nem suas policies (0007); as colunas novas
-- herdam as policies existentes da tabela.

alter table public.capital_contributions
  add column executive_id uuid references public.executives(id) on delete set null,
  add column advisor_id uuid references public.advisors(id) on delete set null;

create index on public.capital_contributions (executive_id);
create index on public.capital_contributions (advisor_id);

create table public.stage_probabilities (
  stage text primary key,
  probability numeric(5,4) not null check (probability >= 0 and probability <= 1),
  updated_at timestamptz not null default now()
);

insert into public.stage_probabilities (stage, probability) values
  ('lead_generated', 0.05),
  ('qualified', 0.15),
  ('meeting_done', 0.30),
  ('proposal_sent', 0.60),
  ('closed_won', 1.0)
on conflict (stage) do nothing;

grant select, insert, update, delete on public.stage_probabilities to authenticated;

alter table public.stage_probabilities enable row level security;

-- leitura liberada a qualquer autenticado; escrita só Admin/Diretoria
create policy stage_prob_read on public.stage_probabilities for select
  using (true);
create policy stage_prob_write on public.stage_probabilities for all
  using (public.is_direction_or_admin())
  with check (public.is_direction_or_admin());
