-- Broken access control (security review 2026-07-06): inativar um usuário
-- (profiles.status = 'inactive') não revogava nada — a sessão continuava
-- válida e as policies de RLS só olhavam o papel. A partir daqui, o helper
-- que alimenta TODAS as policies só devolve papel para perfis ATIVOS:
-- um usuário inativo passa a não ter papel => nenhuma policy o autoriza.

create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select r.name from public.profiles p
  join public.roles r on r.id = p.role_id
  where p.id = auth.uid()
    and p.status = 'active';
$$;

-- Mesmo princípio para o escopo de praças do executivo.
create or replace function public.current_executive_branch_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select e.branch_id from public.executives e
  join public.profiles p on p.id = e.user_id
  where e.user_id = auth.uid()
    and p.status = 'active';
$$;
