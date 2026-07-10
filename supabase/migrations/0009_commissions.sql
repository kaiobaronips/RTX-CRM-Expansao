-- M4: fechamento mensal de comissões (executivo/assessor).
-- Aditivo — reusa helpers RLS existentes (public.is_admin(), public.is_direction_or_admin(),
-- public.current_role_name(), public.current_executive_branch_ids()), não redefine nada.

create table public.commissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  branch_id uuid not null references public.branches(id) on delete cascade,
  advisor_id uuid references public.advisors(id) on delete set null,
  executive_id uuid references public.executives(id) on delete set null,
  base_amount numeric(14,2) not null,
  commission_rate numeric(6,5) not null,
  commission_amount numeric(14,2) not null,
  period_start date not null,
  period_end date not null,
  status text not null default 'pending' check (status in ('pending','paid','canceled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commissions_one_beneficiary check (num_nonnulls(advisor_id, executive_id) = 1)
);

create index on public.commissions (branch_id, period_start);
create index on public.commissions (advisor_id);
create index on public.commissions (executive_id);
create index on public.commissions (status);

grant select, insert, update, delete on public.commissions to authenticated;

alter table public.commissions enable row level security;

-- escrita (geração/baixa) é caminho privilegiado: só admin
create policy commissions_admin on public.commissions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- diretoria lê tudo
create policy commissions_direction_read on public.commissions
  for select to authenticated using (public.current_role_name() = 'direction');

-- executivo lê só as comissões da própria praça
create policy commissions_exec_read on public.commissions
  for select to authenticated using (branch_id in (select public.current_executive_branch_ids()));
