-- M8 — Lançamento de rentabilidade por cotista por competência. Aditivo.
create table if not exists public.investor_returns (
  id uuid primary key default gen_random_uuid(),
  investor_id uuid not null references public.investors(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  competence date not null,
  amount numeric(14,2) not null default 0 check (amount >= 0),
  disposition text not null check (disposition in ('paid','reinvested')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1 lançamento por cotista por mês: é o que torna a geração idempotente no banco.
create unique index if not exists investor_returns_investor_competence_uidx
  on public.investor_returns (investor_id, competence);
create index if not exists investor_returns_branch_competence_idx
  on public.investor_returns (branch_id, competence);
create index if not exists investor_returns_competence_idx
  on public.investor_returns (competence desc);

grant select, insert, update, delete on public.investor_returns to authenticated;
alter table public.investor_returns enable row level security;

-- Módulo financeiro é restrito à liderança: executivo não lê nem escreve.
create policy investor_returns_direction_all on public.investor_returns
  for all to authenticated
  using (public.is_direction_or_admin())
  with check (public.is_direction_or_admin());
