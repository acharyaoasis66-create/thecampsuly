create or replace function public.is_profile_public(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles profile
    where profile.id = p_profile_id
      and profile.is_public
  );
$$;

revoke all on function public.is_profile_public(uuid) from public, anon;
grant execute on function public.is_profile_public(uuid) to authenticated;

drop policy if exists "Users follow from their own account" on public.follows;
create policy "Users follow from their own account"
  on public.follows for insert to authenticated
  with check (
    follower_id = (select auth.uid())
    and followed_id <> (select auth.uid())
    and status = case
      when (select public.is_profile_public(followed_id)) then 'active'
      else 'pending'
    end
  );
