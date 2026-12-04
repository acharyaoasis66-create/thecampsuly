create index if not exists student_verifications_institution_id_idx
  on public.student_verifications(institution_id);

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.app_roles
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

drop policy if exists "Admins manage institutions" on public.institutions;
drop policy if exists "Admins create institutions" on public.institutions;
drop policy if exists "Admins update institutions" on public.institutions;
drop policy if exists "Admins delete institutions" on public.institutions;

create policy "Admins create institutions"
  on public.institutions for insert to authenticated
  with check ((select public.is_platform_admin()));

create policy "Admins update institutions"
  on public.institutions for update to authenticated
  using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));

create policy "Admins delete institutions"
  on public.institutions for delete to authenticated
  using ((select public.is_platform_admin()));

drop policy if exists "Admins read platform roles" on public.app_roles;
drop policy if exists "Users read their own platform roles" on public.app_roles;

create policy "Users read their own platform roles"
  on public.app_roles for select to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.institutions to authenticated;
