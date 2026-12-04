create or replace function public.user_owns_post_media_object(p_storage_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from storage.objects as stored_object
    where stored_object.bucket_id = 'thebook-post-media'
      and stored_object.name = p_storage_path
      and (storage.foldername(stored_object.name))[1] = (select auth.uid())::text
  );
$$;

revoke all on function public.user_owns_post_media_object(text) from public, anon;
grant execute on function public.user_owns_post_media_object(text) to authenticated;

drop policy if exists "Users attach media to their own posts" on public.post_media;
create policy "Users attach media to their own posts"
  on public.post_media for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1
      from public.posts
      where id = post_id
        and author_id = (select auth.uid())
    )
    and (select public.user_owns_post_media_object(storage_path))
  );
