-- Grants de tabela para o papel authenticated (RLS filtra as LINHAS; grants liberam a TABELA)
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Helpers (security definer: leem tabelas ignorando RLS do chamador)
create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select r.name from public.profiles p
  join public.roles r on r.id = p.role_id
  where p.id = auth.uid();
$$;

create or replace function public.current_executive_branch_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select e.branch_id from public.executives e where e.user_id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_role_name() = 'admin';
$$;
create or replace function public.is_direction_or_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_role_name() in ('admin','direction');
$$;

-- Least privilege: funções security definer não devem ser executáveis por anon/public
-- (o Supabase concede execute a anon via default privileges; por isso revogamos de anon também)
revoke execute on function
  public.current_role_name(),
  public.current_executive_branch_ids(),
  public.is_admin(),
  public.is_direction_or_admin()
from public, anon;
grant execute on function
  public.current_role_name(),
  public.current_executive_branch_ids(),
  public.is_admin(),
  public.is_direction_or_admin()
to authenticated;

-- Habilitar RLS
alter table public.profiles     enable row level security;
alter table public.roles        enable row level security;
alter table public.permissions  enable row level security;
alter table public.products     enable row level security;
alter table public.branches     enable row level security;
alter table public.executives   enable row level security;
alter table public.advisors     enable row level security;
alter table public.goals        enable row level security;
alter table public.audit_logs   enable row level security;

-- roles/permissions/products: leitura para qualquer autenticado; escrita só admin
create policy roles_read on public.roles for select to authenticated using (true);
create policy roles_admin on public.roles for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy perms_read on public.permissions for select to authenticated using (true);
create policy perms_admin on public.permissions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy products_read on public.products for select to authenticated using (true);
create policy products_admin on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- profiles: cada um lê o próprio; direção lê todos; admin lê/gere todos
create policy profiles_self on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy profiles_direction_read on public.profiles for select to authenticated using (public.is_direction_or_admin());
create policy profiles_admin on public.profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- branches: admin all; direction read all; executive read só as suas
create policy branches_admin on public.branches for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy branches_read on public.branches for select to authenticated
  using (public.is_direction_or_admin() or id in (select public.current_executive_branch_ids()));

-- executives/advisors/goals: mesmo padrão via branch_id
create policy executives_admin on public.executives for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy executives_read on public.executives for select to authenticated
  using (public.is_direction_or_admin() or branch_id in (select public.current_executive_branch_ids()));

create policy advisors_admin on public.advisors for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy advisors_rw_exec on public.advisors for all to authenticated
  using (branch_id in (select public.current_executive_branch_ids()))
  with check (branch_id in (select public.current_executive_branch_ids()));
create policy advisors_read on public.advisors for select to authenticated
  using (public.is_direction_or_admin() or branch_id in (select public.current_executive_branch_ids()));

create policy goals_admin on public.goals for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy goals_read on public.goals for select to authenticated
  using (public.is_direction_or_admin() or branch_id in (select public.current_executive_branch_ids()));
create policy goals_update_direction on public.goals for update to authenticated
  using (public.is_direction_or_admin()) with check (public.is_direction_or_admin());

-- audit_logs: direção e admin leem; inserção liberada para autenticados (gravada pela app)
create policy audit_admin_read on public.audit_logs for select to authenticated using (public.is_direction_or_admin());
create policy audit_insert on public.audit_logs for insert to authenticated with check (user_id = auth.uid());
