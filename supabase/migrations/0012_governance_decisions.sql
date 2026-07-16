-- M5.3 — Registro de decisões de governança semanal. Aditivo.
create table if not exists public.governance_decisions (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  branch_id uuid references public.branches(id) on delete cascade,
  decision text not null,
  responsible_user_id uuid references public.profiles(id) on delete set null,
  next_step text,
  due_date date,
  status text not null default 'open' check (status in ('open', 'done', 'canceled')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists governance_decisions_week_idx on public.governance_decisions (week_start desc);
create index if not exists governance_decisions_branch_idx on public.governance_decisions (branch_id);

grant select, insert, update, delete on public.governance_decisions to authenticated;
alter table public.governance_decisions enable row level security;

create policy governance_decisions_read on public.governance_decisions
  for select to authenticated
  using (
    public.is_direction_or_admin()
    or branch_id is null
    or branch_id in (select public.current_executive_branch_ids())
  );

create policy governance_decisions_write on public.governance_decisions
  for all to authenticated
  using (public.is_direction_or_admin())
  with check (public.is_direction_or_admin());
