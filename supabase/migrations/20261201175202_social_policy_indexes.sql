drop policy if exists "Post authors manage their polls" on public.polls;
create policy "Post authors create their polls"
  on public.polls for insert to authenticated
  with check (exists (
    select 1 from public.posts where id = post_id and author_id = (select auth.uid())
  ));
create policy "Post authors update their polls"
  on public.polls for update to authenticated
  using (exists (
    select 1 from public.posts where id = post_id and author_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.posts where id = post_id and author_id = (select auth.uid())
  ));
create policy "Post authors delete their polls"
  on public.polls for delete to authenticated
  using (exists (
    select 1 from public.posts where id = post_id and author_id = (select auth.uid())
  ));

drop policy if exists "Post authors manage poll options" on public.poll_options;
create policy "Post authors create poll options"
  on public.poll_options for insert to authenticated
  with check (exists (
    select 1 from public.posts where id = poll_id and author_id = (select auth.uid())
  ));
create policy "Post authors update poll options"
  on public.poll_options for update to authenticated
  using (exists (
    select 1 from public.posts where id = poll_id and author_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.posts where id = poll_id and author_id = (select auth.uid())
  ));
create policy "Post authors delete poll options"
  on public.poll_options for delete to authenticated
  using (exists (
    select 1 from public.posts where id = poll_id and author_id = (select auth.uid())
  ));

create index if not exists comment_mentions_mentioned_by_idx on public.comment_mentions (mentioned_by);
create index if not exists comment_mentions_mentioned_user_idx on public.comment_mentions (mentioned_user_id);
create index if not exists comments_author_idx on public.comments (author_id);
create index if not exists comments_post_parent_idx on public.comments (post_id, parent_id);
create index if not exists notifications_actor_idx on public.notifications (actor_id);
create index if not exists notifications_comment_idx on public.notifications (comment_id);
create index if not exists notifications_post_idx on public.notifications (post_id);
create index if not exists poll_votes_user_idx on public.poll_votes (user_id);
create index if not exists post_media_author_idx on public.post_media (author_id);
create index if not exists post_mentions_mentioned_by_idx on public.post_mentions (mentioned_by);
create index if not exists post_mentions_mentioned_user_idx on public.post_mentions (mentioned_user_id);
create index if not exists reports_comment_idx on public.reports (comment_id);
create index if not exists reports_post_idx on public.reports (post_id);
create index if not exists reports_reported_user_idx on public.reports (reported_user_id);
