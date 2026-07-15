-- M5.2 — Governança Semanal: one-pager semanal por praça. Aditivo.
create table if not exists public.weekly_reports (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  executive_id uuid references public.executives(id) on delete set null,
  week_start date not null,
  week_end date not null,
  monthly_goal numeric not null default 0,
  weekly_target numeric not null default 0,
  realized_amount numeric not null default 0,
  achievement_percentage numeric,
  open_pipeline numeric not null default 0,
  weighted_pipeline numeric not null default 0,
  pipeline_coverage numeric,
  qualified_leads int not null default 0,
  meetings_done int not null default 0,
  contributions_done int not null default 0,
  below_weekly_meta boolean not null default false,
  traffic_light_status text not null check (traffic_light_status in ('green','yellow','red')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists weekly_reports_branch_week_uidx
  on public.weekly_reports (branch_id, week_start);
create index if not exists weekly_reports_week_idx
  on public.weekly_reports (week_start desc);

grant select, insert, update, delete on public.weekly_reports to authenticated;
alter table public.weekly_reports enable row level security;

create policy weekly_reports_read on public.weekly_reports
  for select to authenticated
  using (public.is_direction_or_admin() or branch_id in (select public.current_executive_branch_ids()));

create policy weekly_reports_write on public.weekly_reports
  for all to authenticated
  using (public.is_direction_or_admin())
  with check (public.is_direction_or_admin());
