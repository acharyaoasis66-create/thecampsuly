alter table public.post_reactions
  drop constraint if exists post_reactions_reaction_type_check;

alter table public.post_reactions
  add constraint post_reactions_reaction_type_check
  check (reaction_type in (
    'like', 'love', 'haha', 'wow', 'sad', 'insightful', 'celebrate', 'support'
  ));

create table if not exists public.comment_reactions (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create index if not exists comment_reactions_user_id_idx
  on public.comment_reactions(user_id, created_at desc);

alter table public.comment_reactions enable row level security;

drop policy if exists "Users read reactions on visible comments" on public.comment_reactions;
drop policy if exists "Users read their own comment reactions" on public.comment_reactions;
create policy "Users read their own comment reactions"
  on public.comment_reactions for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users react to visible comments" on public.comment_reactions;
create policy "Users react to visible comments"
  on public.comment_reactions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.comments as target_comment
      join public.posts as target_post on target_post.id = target_comment.post_id
      where target_comment.id = comment_reactions.comment_id
        and public.can_view_post(target_post.author_id, target_post.audience)
    )
  );

drop policy if exists "Users remove their own comment reactions" on public.comment_reactions;
create policy "Users remove their own comment reactions"
  on public.comment_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, delete on public.comment_reactions to authenticated;

create or replace function public.prevent_nested_social_replies()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.parent_id is not null and not exists (
    select 1
    from public.comments as parent
    where parent.id = new.parent_id
      and parent.post_id = new.post_id
      and parent.parent_id is null
  ) then
    raise exception 'Replies must be attached to a top-level comment';
  end if;
  return new;
end;
$$;

drop trigger if exists comments_prevent_nested_replies on public.comments;
create trigger comments_prevent_nested_replies
  before insert or update of parent_id, post_id on public.comments
  for each row execute function public.prevent_nested_social_replies();

create or replace function public.get_post_reaction_summary(p_post_ids uuid[])
returns table (
  post_id uuid,
  reaction_type text,
  reaction_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select reaction.post_id, reaction.reaction_type, count(*)::bigint
  from public.post_reactions as reaction
  join public.posts as target_post on target_post.id = reaction.post_id
  where auth.uid() is not null
    and reaction.post_id = any(coalesce(p_post_ids, '{}'::uuid[]))
    and public.can_view_post(target_post.author_id, target_post.audience)
  group by reaction.post_id, reaction.reaction_type;
$$;

create or replace function public.get_post_comment_reaction_summary(p_post_id uuid)
returns table (
  comment_id uuid,
  reaction_count bigint,
  viewer_reacted boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select target_comment.id,
    count(reaction.user_id)::bigint,
    coalesce(bool_or(reaction.user_id = auth.uid()), false)
  from public.comments as target_comment
  join public.posts as target_post on target_post.id = target_comment.post_id
  left join public.comment_reactions as reaction on reaction.comment_id = target_comment.id
  where auth.uid() is not null
    and target_comment.post_id = p_post_id
    and public.can_view_post(target_post.author_id, target_post.audience)
  group by target_comment.id;
$$;

revoke all on function public.get_post_reaction_summary(uuid[]) from public, anon;
grant execute on function public.get_post_reaction_summary(uuid[]) to authenticated;
revoke all on function public.get_post_comment_reaction_summary(uuid) from public, anon;
grant execute on function public.get_post_comment_reaction_summary(uuid) to authenticated;
revoke all on function public.prevent_nested_social_replies() from public, anon, authenticated;
