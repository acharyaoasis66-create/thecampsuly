create or replace function public.can_reply_to_social_comment(
  p_post_id uuid,
  p_parent_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.comments as parent_comment
    join public.posts as target_post on target_post.id = parent_comment.post_id
    where parent_comment.id = p_parent_id
      and parent_comment.post_id = p_post_id
      and public.can_view_post(target_post.author_id, target_post.audience)
      and (
        target_post.community_id is null
        or public.can_view_community(target_post.community_id)
      )
  );
$$;

revoke all on function public.can_reply_to_social_comment(uuid, uuid) from public, anon;
grant execute on function public.can_reply_to_social_comment(uuid, uuid) to authenticated;

drop policy if exists "Users comment on visible posts" on public.comments;
create policy "Users comment on visible posts"
  on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.posts where id = post_id)
    and (
      parent_id is null
      or (select public.can_reply_to_social_comment(post_id, parent_id))
    )
  );

grant select, insert, delete on public.post_reactions to authenticated;
revoke update on public.post_reactions from authenticated;
grant update (reaction_type) on public.post_reactions to authenticated;
