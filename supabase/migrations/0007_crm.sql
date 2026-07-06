-- M2: tabelas do funil CRM (leads, oportunidades, atividades, reuniões,
-- propostas, cotistas e aportes). Grants e RLS NÃO são herdados da 0005
-- (aquele grant "on all tables" rodou antes destas tabelas existirem) —
-- por isso repetimos grants explícitos por tabela aqui.

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  external_crm_id text,
  full_name text not null,
  person_type text not null default 'pf' check (person_type in ('pf','pj')),
  document_number text,
  city text,
  state text,
  branch_id uuid not null references public.branches(id) on delete cascade,
  origin text,
  channel text,
  profile text,
  estimated_capacity text,
  potential_ticket numeric(14,2),
  declared_interest text,
  product_id uuid references public.products(id) on delete set null,
  advisor_id uuid references public.advisors(id) on delete set null,
  executive_id uuid references public.executives(id) on delete set null,
  funnel_stage text not null default 'lead_generated'
    check (funnel_stage in ('lead_generated','qualified','meeting_done','proposal_sent','closed_won','closed_lost')),
  lead_status text not null default 'new'
    check (lead_status in ('new','qualifying','qualified','meeting_scheduled','meeting_done','proposal_sent','negotiating','contract_sent','contract_signed','integralized','active','lost','inactive','redeemed')),
  temperature text not null default 'cold' check (temperature in ('cold','warm','hot')),
  next_action text,
  next_action_date date,
  commercial_notes text,
  compliance_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.leads (branch_id);
create index on public.leads (branch_id, lead_status);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  executive_id uuid references public.executives(id) on delete set null,
  advisor_id uuid references public.advisors(id) on delete set null,
  stage text not null default 'lead_generated'
    check (stage in ('lead_generated','qualified','meeting_done','proposal_sent','closed_won','closed_lost')),
  potential_value numeric(14,2) not null default 0,
  probability numeric(5,4) not null default 0.05,
  expected_close_date date,
  status text not null default 'open' check (status in ('open','won','lost')),
  lost_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.opportunities (branch_id, stage);
create index on public.opportunities (branch_id, status);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  activity_type text not null,
  description text,
  due_date date,
  completed_at timestamptz,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.activities (lead_id);

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  scheduled_at timestamptz,
  completed_at timestamptz,
  status text not null default 'scheduled',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.meetings (lead_id);

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  proposed_amount numeric(14,2),
  status text not null default 'sent',
  sent_at timestamptz,
  accepted_at timestamptz,
  rejected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.proposals (opportunity_id);

create table public.investors (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete set null,
  branch_id uuid not null references public.branches(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  full_name text not null,
  document_number text,
  entry_date date,
  invested_amount numeric(14,2) not null default 0,
  current_balance numeric(14,2) not null default 0,
  status text not null default 'active' check (status in ('active','redeemed','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.investors (branch_id);

create table public.capital_contributions (
  id uuid primary key default gen_random_uuid(),
  investor_id uuid not null references public.investors(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  amount numeric(14,2) not null check (amount > 0),
  contribution_date date not null,
  status text not null default 'confirmed',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.capital_contributions (branch_id, contribution_date);
create index on public.capital_contributions (investor_id);

-- Grants explícitos por tabela (RLS filtra linhas; grants liberam a tabela)
grant select, insert, update, delete on public.leads to authenticated;
grant select, insert, update, delete on public.opportunities to authenticated;
grant select, insert, update, delete on public.activities to authenticated;
grant select, insert, update, delete on public.meetings to authenticated;
grant select, insert, update, delete on public.proposals to authenticated;
grant select, insert, update, delete on public.investors to authenticated;
grant select, insert, update, delete on public.capital_contributions to authenticated;

alter table public.leads                 enable row level security;
alter table public.opportunities         enable row level security;
alter table public.activities            enable row level security;
alter table public.meetings              enable row level security;
alter table public.proposals             enable row level security;
alter table public.investors             enable row level security;
alter table public.capital_contributions enable row level security;

-- leads: admin all; direction read-all; executivo lê/escreve só a própria praça
create policy leads_admin on public.leads for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy leads_read on public.leads for select to authenticated
  using (public.is_direction_or_admin() or branch_id in (select public.current_executive_branch_ids()));
create policy leads_rw_exec on public.leads for all to authenticated
  using (branch_id in (select public.current_executive_branch_ids()))
  with check (branch_id in (select public.current_executive_branch_ids()));

-- opportunities: mesmo padrão via branch_id
create policy opportunities_admin on public.opportunities for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy opportunities_read on public.opportunities for select to authenticated
  using (public.is_direction_or_admin() or branch_id in (select public.current_executive_branch_ids()));
create policy opportunities_rw_exec on public.opportunities for all to authenticated
  using (branch_id in (select public.current_executive_branch_ids()))
  with check (branch_id in (select public.current_executive_branch_ids()));

-- activities: sem branch_id próprio — deriva do lead ou da oportunidade pai
create policy activities_admin on public.activities for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy activities_read on public.activities for select to authenticated
  using (
    public.is_direction_or_admin()
    or exists (select 1 from public.leads l where l.id = activities.lead_id and l.branch_id in (select public.current_executive_branch_ids()))
    or exists (select 1 from public.opportunities o where o.id = activities.opportunity_id and o.branch_id in (select public.current_executive_branch_ids()))
  );
create policy activities_rw_exec on public.activities for all to authenticated
  using (
    exists (select 1 from public.leads l where l.id = activities.lead_id and l.branch_id in (select public.current_executive_branch_ids()))
    or exists (select 1 from public.opportunities o where o.id = activities.opportunity_id and o.branch_id in (select public.current_executive_branch_ids()))
  )
  with check (
    exists (select 1 from public.leads l where l.id = activities.lead_id and l.branch_id in (select public.current_executive_branch_ids()))
    or exists (select 1 from public.opportunities o where o.id = activities.opportunity_id and o.branch_id in (select public.current_executive_branch_ids()))
  );

-- meetings: mesmo padrão de derivação via lead/opportunity pai
create policy meetings_admin on public.meetings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy meetings_read on public.meetings for select to authenticated
  using (
    public.is_direction_or_admin()
    or exists (select 1 from public.leads l where l.id = meetings.lead_id and l.branch_id in (select public.current_executive_branch_ids()))
    or exists (select 1 from public.opportunities o where o.id = meetings.opportunity_id and o.branch_id in (select public.current_executive_branch_ids()))
  );
create policy meetings_rw_exec on public.meetings for all to authenticated
  using (
    exists (select 1 from public.leads l where l.id = meetings.lead_id and l.branch_id in (select public.current_executive_branch_ids()))
    or exists (select 1 from public.opportunities o where o.id = meetings.opportunity_id and o.branch_id in (select public.current_executive_branch_ids()))
  )
  with check (
    exists (select 1 from public.leads l where l.id = meetings.lead_id and l.branch_id in (select public.current_executive_branch_ids()))
    or exists (select 1 from public.opportunities o where o.id = meetings.opportunity_id and o.branch_id in (select public.current_executive_branch_ids()))
  );

-- proposals: mesmo padrão de derivação via lead/opportunity pai
create policy proposals_admin on public.proposals for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy proposals_read on public.proposals for select to authenticated
  using (
    public.is_direction_or_admin()
    or exists (select 1 from public.leads l where l.id = proposals.lead_id and l.branch_id in (select public.current_executive_branch_ids()))
    or exists (select 1 from public.opportunities o where o.id = proposals.opportunity_id and o.branch_id in (select public.current_executive_branch_ids()))
  );
create policy proposals_rw_exec on public.proposals for all to authenticated
  using (
    exists (select 1 from public.leads l where l.id = proposals.lead_id and l.branch_id in (select public.current_executive_branch_ids()))
    or exists (select 1 from public.opportunities o where o.id = proposals.opportunity_id and o.branch_id in (select public.current_executive_branch_ids()))
  )
  with check (
    exists (select 1 from public.leads l where l.id = proposals.lead_id and l.branch_id in (select public.current_executive_branch_ids()))
    or exists (select 1 from public.opportunities o where o.id = proposals.opportunity_id and o.branch_id in (select public.current_executive_branch_ids()))
  );

-- investors/capital_contributions: aportes são privilegiados — só admin escreve.
-- direção e executivo da praça só leem.
create policy investors_admin on public.investors for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy investors_read on public.investors for select to authenticated
  using (public.is_direction_or_admin() or branch_id in (select public.current_executive_branch_ids()));

create policy capital_contributions_admin on public.capital_contributions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy capital_contributions_read on public.capital_contributions for select to authenticated
  using (public.is_direction_or_admin() or branch_id in (select public.current_executive_branch_ids()));
