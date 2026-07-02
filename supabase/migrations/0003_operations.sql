create table public.branches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  state text,
  tier text not null check (tier in ('A','B','C')),
  status text not null default 'planning' check (status in ('planning','deployment','active')),
  start_date date,
  executive_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.executives (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  branch_id uuid not null references public.branches(id) on delete cascade,
  name text not null,
  status text not null default 'active' check (status in ('hiring','active','attention','replacement','dismissed')),
  start_date date,
  management_fee_rate numeric(5,4),
  commission_rate numeric(5,4),
  performance_status text not null default 'green' check (performance_status in ('green','yellow','red')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.branches
  add constraint branches_executive_fk
  foreign key (executive_id) references public.executives(id) on delete set null;

create table public.advisors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  branch_id uuid not null references public.branches(id) on delete cascade,
  executive_id uuid references public.executives(id) on delete set null,
  name text not null,
  status text not null default 'active' check (status in ('active','attention','dismissed')),
  onboarding_start_date date,
  commission_rate numeric(5,4),
  performance_status text not null default 'green' check (performance_status in ('green','yellow','red')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  executive_id uuid references public.executives(id) on delete set null,
  advisor_id uuid references public.advisors(id) on delete set null,
  period_type text not null check (period_type in ('month','quarter','semester','year','custom')),
  period_start date not null,
  period_end date not null,
  target_amount numeric(14,2) not null default 0,
  realized_amount numeric(14,2) not null default 0,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.executives (branch_id);
create index on public.advisors (branch_id);
create index on public.goals (branch_id, period_type, period_start);
