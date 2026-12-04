drop policy if exists "Users update their own reactions" on public.post_reactions;
create policy "Users update their own reactions"
  on public.post_reactions for update to authenticated
  using (
    user_id = (select auth.uid())
    and exists (select 1 from public.posts where id = post_id)
  )
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.posts where id = post_id)
  );

drop policy if exists "Users create their own reports" on public.reports;
create policy "Users create their own reports"
  on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (
      (post_id is not null and exists (select 1 from public.posts where id = post_id))
      or (comment_id is not null and exists (select 1 from public.comments where id = comment_id))
      or (reported_user_id is not null and exists (select 1 from public.profiles where id = reported_user_id))
    )
  );

revoke update on public.post_reactions from authenticated;
grant update (reaction_type) on public.post_reactions to authenticated;

revoke update on public.comments from authenticated;
grant update (content) on public.comments to authenticated;

revoke update on public.notifications from authenticated;
grant update (is_read) on public.notifications to authenticated;

drop trigger if exists comments_set_updated_at on public.comments;
create trigger comments_set_updated_at
  before update on public.comments
  for each row execute function public.set_updated_at();
