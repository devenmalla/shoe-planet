-- Part 1: membership check that doesn't need two-factor (used by the login screens)
create function public.is_admin_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
$$;
revoke execute on function public.is_admin_member() from public;
grant execute on function public.is_admin_member() to authenticated;

-- Part 2: admin rights now require a session that passed the two-factor code
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
     and coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
$$;