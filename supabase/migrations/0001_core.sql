create table public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name in ('admin','direction','executive')),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references public.roles(id) on delete cascade,
  resource text not null,
  action text not null check (action in ('read','create','update','delete')),
  allowed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (role_id, resource, action)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  term_days integer,
  term_label text not null,
  min_investment numeric(14,2) not null,
  monthly_return_min numeric(5,4) not null,
  monthly_return_max numeric(5,4) not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
