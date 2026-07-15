-- M6 — Fundação de ingestão de CRM externo. Aditivo. Reusa public.is_direction_or_admin().

alter table public.leads add column if not exists source text;
alter table public.leads add column if not exists last_synced_at timestamptz;

-- Dedupe: o mesmo registro externo (por sistema de origem) é único.
create unique index if not exists leads_source_external_uidx
  on public.leads (source, external_crm_id)
  where source is not null and external_crm_id is not null;

create table if not exists public.integration_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  kind text not null default 'lead_import',
  status text not null check (status in ('success', 'partial', 'failed')),
  rows_total int not null default 0,
  rows_created int not null default 0,
  rows_updated int not null default 0,
  rows_skipped int not null default 0,
  errors jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists integration_runs_source_started_idx
  on public.integration_runs (source, started_at desc);

grant select, insert, update, delete on public.integration_runs to authenticated;

alter table public.integration_runs enable row level security;

-- Integração é área de liderança: admin + diretoria leem e escrevem; executivo não acessa.
create policy integration_runs_direction_all on public.integration_runs
  for all to authenticated
  using (public.is_direction_or_admin())
  with check (public.is_direction_or_admin());
