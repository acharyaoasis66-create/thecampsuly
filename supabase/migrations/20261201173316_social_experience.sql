create extension if not exists pgcrypto;

alter table public.profiles
  add column if not exists interests text[] not null default '{}',
  add column if not exists skills text[] not null default '{}',
  add column if not exists followers_count integer not null default 0,
  add column if not exists following_count integer not null default 0,
  add column if not exists search_document tsvector generated always as (
    to_tsvector('simple', coalesce(username, '') || ' ' || coalesce(full_name, ''))
  ) stored;

alter table public.profiles
  add constraint profiles_interests_limit check (cardinality(interests) <= 12),
  add constraint profiles_skills_limit check (cardinality(skills) <= 12),
  add constraint profiles_followers_count_nonnegative check (followers_count >= 0),
  add constraint profiles_following_count_nonnegative check (following_count >= 0);

create index if not exists profiles_search_document_idx
  on public.profiles using gin(search_document);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  post_type text not null check (post_type in ('text', 'image', 'link', 'poll', 'question', 'achievement', 'project')),
  content text not null default '' check (char_length(content) <= 3000),
  audience text not null default 'public' check (audience in ('public', 'followers')),
  link_url text,
  reaction_count integer not null default 0 check (reaction_count >= 0),
  comment_count integer not null default 0 check (comment_count >= 0),
  repost_count integer not null default 0 check (repost_count >= 0),
  search_document tsvector generated always as (
    to_tsvector('simple', coalesce(content, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((post_type = 'link') = (link_url is not null)),
  check (link_url is null or (link_url ~* '^https?://' and char_length(link_url) <= 2048))
);

create index if not exists posts_author_created_idx on public.posts(author_id, created_at desc);
create index if not exists posts_created_idx on public.posts(created_at desc);
create index if not exists posts_search_document_idx on public.posts using gin(search_document);

create table if not exists public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null unique,
  alt_text text check (alt_text is null or char_length(alt_text) <= 240),
  sort_order smallint not null default 0 check (sort_order between 0 and 4),
  created_at timestamptz not null default now(),
  unique (post_id, sort_order)
);

create index if not exists post_media_post_id_idx on public.post_media(post_id, sort_order);

create table if not exists public.post_reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction_type text not null check (reaction_type in ('like', 'insightful', 'celebrate', 'support')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists post_reactions_user_id_idx on public.post_reactions(user_id, created_at desc);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid,
  content text not null check (char_length(content) between 1 and 1200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (post_id, id),
  foreign key (post_id, parent_id) references public.comments(post_id, id) on delete cascade
);

create index if not exists comments_post_created_idx on public.comments(post_id, created_at);
create index if not exists comments_parent_id_idx on public.comments(parent_id, created_at);

create table if not exists public.bookmarks (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists bookmarks_user_created_idx on public.bookmarks(user_id, created_at desc);

create table if not exists public.reposts (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists reposts_user_created_idx on public.reposts(user_id, created_at desc);

create table if not exists public.polls (
  post_id uuid primary key references public.posts(id) on delete cascade,
  closes_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(post_id) on delete cascade,
  option_text text not null check (char_length(option_text) between 1 and 100),
  position smallint not null check (position between 0 and 5),
  vote_count integer not null default 0 check (vote_count >= 0),
  unique (poll_id, position),
  unique (poll_id, option_text)
);

create table if not exists public.poll_votes (
  poll_id uuid not null references public.polls(post_id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);

create index if not exists poll_votes_option_id_idx on public.poll_votes(option_id);

create table if not exists public.post_topics (
  post_id uuid not null references public.posts(id) on delete cascade,
  topic text not null check (topic ~ '^[a-z0-9_]{1,40}$'),
  created_at timestamptz not null default now(),
  primary key (post_id, topic)
);

create index if not exists post_topics_topic_created_idx on public.post_topics(topic, created_at desc);

create table if not exists public.post_mentions (
  post_id uuid not null references public.posts(id) on delete cascade,
  mentioned_user_id uuid not null references public.profiles(id) on delete cascade,
  mentioned_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, mentioned_user_id)
);

create table if not exists public.comment_mentions (
  comment_id uuid not null references public.comments(id) on delete cascade,
  mentioned_user_id uuid not null references public.profiles(id) on delete cascade,
  mentioned_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, mentioned_user_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  notification_type text not null check (notification_type in ('follow', 'like', 'comment', 'reply', 'repost', 'mention')),
  post_id uuid references public.posts(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  check (recipient_id <> actor_id)
);

create index if not exists notifications_recipient_created_idx
  on public.notifications(recipient_id, created_at desc);
create index if not exists notifications_unread_recipient_idx
  on public.notifications(recipient_id, created_at desc) where not is_read;
create unique index if not exists notifications_follow_unique
  on public.notifications(recipient_id, actor_id, notification_type)
  where notification_type = 'follow';
create unique index if not exists notifications_post_event_unique
  on public.notifications(recipient_id, actor_id, notification_type, post_id)
  where post_id is not null and notification_type in ('like', 'repost', 'mention');
create unique index if not exists notifications_comment_event_unique
  on public.notifications(recipient_id, actor_id, notification_type, comment_id)
  where comment_id is not null and notification_type in ('comment', 'reply', 'mention');

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid references public.posts(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  reported_user_id uuid references public.profiles(id) on delete cascade,
  reason text not null check (reason in ('spam', 'harassment', 'unsafe', 'misinformation', 'copyright', 'other')),
  details text check (details is null or char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, comment_id, reported_user_id) = 1)
);

create unique index if not exists reports_post_unique
  on public.reports(reporter_id, post_id) where post_id is not null;
create unique index if not exists reports_comment_unique
  on public.reports(reporter_id, comment_id) where comment_id is not null;
create unique index if not exists reports_user_unique
  on public.reports(reporter_id, reported_user_id) where reported_user_id is not null;
create index if not exists reports_status_created_idx on public.reports(status, created_at desc);

update public.profiles as profile
set followers_count = (
      select count(*) from public.follows as relation
      where relation.followed_id = profile.id and relation.status = 'active'
    ),
    following_count = (
      select count(*) from public.follows as relation
      where relation.follower_id = profile.id and relation.status = 'active'
    );

create or replace function public.can_view_post(p_author_id uuid, p_audience text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select p_author_id = (select auth.uid())
    or (
      exists (
        select 1
        from public.profiles as author
        where author.id = p_author_id
          and (
            author.is_public
            or exists (
              select 1
              from public.follows as accepted
              where accepted.follower_id = (select auth.uid())
                and accepted.followed_id = p_author_id
                and accepted.status = 'active'
            )
          )
      )
      and (
        p_audience = 'public'
        or exists (
          select 1
          from public.follows as accepted
          where accepted.follower_id = (select auth.uid())
            and accepted.followed_id = p_author_id
            and accepted.status = 'active'
        )
      )
    );
$$;

create or replace function public.adjust_post_counts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_post_id uuid;
begin
  target_post_id := case when tg_op = 'DELETE' then old.post_id else new.post_id end;

  if tg_table_name = 'post_reactions' then
    update public.posts
    set reaction_count = greatest(0, reaction_count + case when tg_op = 'INSERT' then 1 else -1 end)
    where id = target_post_id;
  elsif tg_table_name = 'comments' then
    update public.posts
    set comment_count = greatest(0, comment_count + case when tg_op = 'INSERT' then 1 else -1 end)
    where id = target_post_id;
  elsif tg_table_name = 'reposts' then
    update public.posts
    set repost_count = greatest(0, repost_count + case when tg_op = 'INSERT' then 1 else -1 end)
    where id = target_post_id;
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create or replace function public.adjust_follow_counts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.status = 'active' then
    update public.profiles set followers_count = followers_count + 1 where id = new.followed_id;
    update public.profiles set following_count = following_count + 1 where id = new.follower_id;
  elsif tg_op = 'DELETE' and old.status = 'active' then
    update public.profiles set followers_count = greatest(0, followers_count - 1) where id = old.followed_id;
    update public.profiles set following_count = greatest(0, following_count - 1) where id = old.follower_id;
  elsif tg_op = 'UPDATE' and old.status <> new.status then
    if new.status = 'active' then
      update public.profiles set followers_count = followers_count + 1 where id = new.followed_id;
      update public.profiles set following_count = following_count + 1 where id = new.follower_id;
    else
      update public.profiles set followers_count = greatest(0, followers_count - 1) where id = new.followed_id;
      update public.profiles set following_count = greatest(0, following_count - 1) where id = new.follower_id;
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create or replace function public.adjust_poll_vote_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_option_id uuid;
begin
  target_option_id := case when tg_op = 'DELETE' then old.option_id else new.option_id end;
  update public.poll_options
  set vote_count = greatest(0, vote_count + case when tg_op = 'INSERT' then 1 else -1 end)
  where id = target_option_id;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create or replace function public.notify_social_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_author_id uuid;
  target_recipient_id uuid;
  target_post_id uuid;
  target_comment_id uuid;
  target_actor_id uuid;
  target_type text;
begin
  if tg_table_name = 'follows' then
    if tg_op = 'DELETE' or new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then
      return case when tg_op = 'DELETE' then old else new end;
    end if;
    target_recipient_id := new.followed_id;
    target_actor_id := new.follower_id;
    target_type := 'follow';
  elsif tg_table_name = 'post_reactions' then
    target_post_id := case when tg_op = 'DELETE' then old.post_id else new.post_id end;
    target_actor_id := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
    select author_id into target_recipient_id from public.posts where id = target_post_id;
    target_type := 'like';
    if tg_op = 'DELETE' then
      delete from public.notifications
      where recipient_id = target_recipient_id and actor_id = target_actor_id
        and notification_type = target_type and post_id = target_post_id;
      return old;
    end if;
  elsif tg_table_name = 'reposts' then
    target_post_id := case when tg_op = 'DELETE' then old.post_id else new.post_id end;
    target_actor_id := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
    select author_id into target_recipient_id from public.posts where id = target_post_id;
    target_type := 'repost';
    if tg_op = 'DELETE' then
      delete from public.notifications
      where recipient_id = target_recipient_id and actor_id = target_actor_id
        and notification_type = target_type and post_id = target_post_id;
      return old;
    end if;
  elsif tg_table_name = 'comments' then
    if tg_op = 'DELETE' then return old; end if;
    target_post_id := new.post_id;
    target_comment_id := new.id;
    target_actor_id := new.author_id;
    target_type := case when new.parent_id is null then 'comment' else 'reply' end;
    if new.parent_id is null then
      select author_id into target_recipient_id from public.posts where id = target_post_id;
    else
      select author_id into target_recipient_id from public.comments where id = new.parent_id;
    end if;
  elsif tg_table_name = 'post_mentions' then
    if tg_op = 'DELETE' then return old; end if;
    target_post_id := new.post_id;
    target_actor_id := new.mentioned_by;
    target_recipient_id := new.mentioned_user_id;
    target_type := 'mention';
  elsif tg_table_name = 'comment_mentions' then
    if tg_op = 'DELETE' then return old; end if;
    target_comment_id := new.comment_id;
    target_actor_id := new.mentioned_by;
    target_recipient_id := new.mentioned_user_id;
    target_type := 'mention';
  else
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if target_recipient_id is not null and target_recipient_id <> target_actor_id then
    insert into public.notifications (recipient_id, actor_id, notification_type, post_id, comment_id)
    values (target_recipient_id, target_actor_id, target_type, target_post_id, target_comment_id)
    on conflict do nothing;
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists post_reactions_adjust_count on public.post_reactions;
create trigger post_reactions_adjust_count
  after insert or delete on public.post_reactions
  for each row execute function public.adjust_post_counts();
drop trigger if exists comments_adjust_count on public.comments;
create trigger comments_adjust_count
  after insert or delete on public.comments
  for each row execute function public.adjust_post_counts();
drop trigger if exists reposts_adjust_count on public.reposts;
create trigger reposts_adjust_count
  after insert or delete on public.reposts
  for each row execute function public.adjust_post_counts();
drop trigger if exists follows_adjust_counts on public.follows;
create trigger follows_adjust_counts
  after insert or update of status or delete on public.follows
  for each row execute function public.adjust_follow_counts();
drop trigger if exists poll_votes_adjust_count on public.poll_votes;
create trigger poll_votes_adjust_count
  after insert or delete on public.poll_votes
  for each row execute function public.adjust_poll_vote_count();
drop trigger if exists follows_notify_activity on public.follows;
create trigger follows_notify_activity
  after insert or update of status on public.follows
  for each row execute function public.notify_social_activity();
drop trigger if exists reactions_notify_activity on public.post_reactions;
create trigger reactions_notify_activity
  after insert or delete on public.post_reactions
  for each row execute function public.notify_social_activity();
drop trigger if exists reposts_notify_activity on public.reposts;
create trigger reposts_notify_activity
  after insert or delete on public.reposts
  for each row execute function public.notify_social_activity();
drop trigger if exists comments_notify_activity on public.comments;
create trigger comments_notify_activity
  after insert on public.comments
  for each row execute function public.notify_social_activity();
drop trigger if exists post_mentions_notify_activity on public.post_mentions;
create trigger post_mentions_notify_activity
  after insert on public.post_mentions
  for each row execute function public.notify_social_activity();
drop trigger if exists comment_mentions_notify_activity on public.comment_mentions;
create trigger comment_mentions_notify_activity
  after insert on public.comment_mentions
  for each row execute function public.notify_social_activity();

create or replace function public.create_social_post(
  p_post_type text,
  p_content text,
  p_audience text default 'public',
  p_link_url text default null,
  p_media_paths text[] default '{}',
  p_poll_options text[] default '{}',
  p_mentions text[] default '{}',
  p_topics text[] default '{}'
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_post_id uuid;
  normalized_option text;
  option_position integer := 0;
  normalized_topic text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_post_type not in ('text', 'image', 'link', 'poll', 'question', 'achievement', 'project')
    or p_audience not in ('public', 'followers')
    or char_length(coalesce(p_content, '')) > 3000 then
    raise exception 'Invalid post data';
  end if;
  if char_length(trim(coalesce(p_content, ''))) = 0 and cardinality(coalesce(p_media_paths, '{}')) = 0
    and p_post_type <> 'poll' then
    raise exception 'A post needs text or an image';
  end if;
  if (p_post_type = 'link') <> (p_link_url is not null)
    or (p_link_url is not null and (p_link_url !~* '^https?://' or char_length(p_link_url) > 2048)) then
    raise exception 'Invalid link';
  end if;
  if cardinality(coalesce(p_media_paths, '{}')) > 5
    or cardinality(coalesce(p_mentions, '{}')) > 30
    or cardinality(coalesce(p_topics, '{}')) > 20 then
    raise exception 'Too many post attachments or tags';
  end if;
  if p_post_type = 'poll' and (cardinality(coalesce(p_poll_options, '{}')) < 2 or cardinality(p_poll_options) > 6) then
    raise exception 'A poll needs between two and six choices';
  end if;
  if p_post_type <> 'poll' and cardinality(coalesce(p_poll_options, '{}')) > 0 then
    raise exception 'Poll choices require a poll post';
  end if;
  if p_post_type = 'image' and cardinality(coalesce(p_media_paths, '{}')) = 0 then
    raise exception 'An image post needs at least one image';
  end if;

  insert into public.posts (author_id, post_type, content, audience, link_url)
  values (auth.uid(), p_post_type, coalesce(p_content, ''), p_audience, p_link_url)
  returning id into created_post_id;

  insert into public.post_media (post_id, author_id, storage_path, sort_order)
  select created_post_id, auth.uid(), media_path, media_index - 1
  from unnest(coalesce(p_media_paths, '{}')) with ordinality as media(media_path, media_index);

  if p_post_type = 'poll' then
    insert into public.polls (post_id) values (created_post_id);
    foreach normalized_option in array p_poll_options loop
      normalized_option := trim(normalized_option);
      if char_length(normalized_option) not between 1 and 100 then
        raise exception 'Poll choices must be between 1 and 100 characters';
      end if;
      insert into public.poll_options (poll_id, option_text, position)
      values (created_post_id, normalized_option, option_position);
      option_position := option_position + 1;
    end loop;
  end if;

  insert into public.post_mentions (post_id, mentioned_user_id, mentioned_by)
  select created_post_id, mentioned.id, auth.uid()
  from public.profiles as mentioned
  where lower(mentioned.username) = any(coalesce(p_mentions, '{}'))
    and mentioned.id <> auth.uid()
  on conflict do nothing;

  foreach normalized_topic in array coalesce(p_topics, '{}') loop
    normalized_topic := lower(trim(normalized_topic));
    if normalized_topic ~ '^[a-z0-9_]{1,40}$' then
      insert into public.post_topics (post_id, topic)
      values (created_post_id, normalized_topic)
      on conflict do nothing;
    end if;
  end loop;

  return created_post_id;
end;
$$;

create or replace function public.get_feed_posts(
  p_mode text default 'for_you',
  p_offset integer default 0,
  p_limit integer default 20,
  p_author_id uuid default null
)
returns table (
  id uuid,
  author_id uuid,
  post_type text,
  content text,
  audience text,
  link_url text,
  created_at timestamptz,
  updated_at timestamptz,
  reaction_count integer,
  comment_count integer,
  repost_count integer,
  author_username text,
  author_full_name text,
  author_avatar_url text,
  author_institution_name text,
  my_reaction text,
  is_bookmarked boolean,
  is_reposted boolean,
  relevance numeric,
  media jsonb,
  topics text[],
  poll jsonb
)
language sql
stable
security invoker
set search_path = ''
as $$
  with viewer as (
    select own.id, own.institution_name, own.interests
    from public.profiles as own
    where own.id = (select auth.uid())
  ),
  scored as (
    select
      post.*,
      author.username as author_username,
      author.full_name as author_full_name,
      author.avatar_url as author_avatar_url,
      author.institution_name as author_institution_name,
      (
        select reaction.reaction_type
        from public.post_reactions as reaction
        where reaction.post_id = post.id and reaction.user_id = (select auth.uid())
      ) as my_reaction,
      exists (
        select 1 from public.bookmarks as bookmark
        where bookmark.post_id = post.id and bookmark.user_id = (select auth.uid())
      ) as is_bookmarked,
      exists (
        select 1 from public.reposts as repost
        where repost.post_id = post.id and repost.user_id = (select auth.uid())
      ) as is_reposted,
      (
        case when exists (
          select 1 from public.follows as follow
          where follow.follower_id = (select auth.uid())
            and follow.followed_id = post.author_id and follow.status = 'active'
        ) then 4 else 0 end
        + (
          select count(*) * 3
          from public.post_topics as post_topic
          cross join viewer
          where post_topic.post_id = post.id
            and exists (
              select 1
              from unnest(viewer.interests) as interest_value(value)
              where lower(post_topic.topic) = lower(interest_value.value)
            )
        )
        + (
          select count(*) * 2
          from public.post_topics as candidate_topic
          where candidate_topic.post_id = post.id
            and exists (
              select 1
              from public.post_topics as prior_topic
              join public.post_reactions as prior_reaction on prior_reaction.post_id = prior_topic.post_id
              where prior_reaction.user_id = (select auth.uid())
                and prior_topic.topic = candidate_topic.topic
            )
        )
        + least(post.reaction_count, 20) * 0.1
        + least(post.comment_count, 10) * 0.2
        + greatest(0.05, 1 - extract(epoch from (now() - post.created_at)) / 604800)
      )::numeric as relevance,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', media_item.id,
          'storage_path', media_item.storage_path,
          'alt_text', media_item.alt_text,
          'sort_order', media_item.sort_order
        ) order by media_item.sort_order)
        from public.post_media as media_item
        where media_item.post_id = post.id
      ), '[]'::jsonb) as media,
      coalesce((
        select array_agg(post_topic.topic order by post_topic.topic)
        from public.post_topics as post_topic
        where post_topic.post_id = post.id
      ), '{}'::text[]) as topics,
      (
        select jsonb_build_object(
          'closes_at', poll.closes_at,
          'options', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', option.id,
              'option_text', option.option_text,
              'position', option.position,
              'vote_count', option.vote_count,
              'voted', exists (
                select 1 from public.poll_votes as vote
                where vote.poll_id = option.poll_id
                  and vote.option_id = option.id
                  and vote.user_id = (select auth.uid())
              )
            ) order by option.position)
            from public.poll_options as option
            where option.poll_id = poll.post_id
          ), '[]'::jsonb)
        )
        from public.polls as poll
        where poll.post_id = post.id
      ) as poll
    from public.posts as post
    join public.profiles as author on author.id = post.author_id
    where public.can_view_post(post.author_id, post.audience)
      and (
        (p_mode = 'profile' and post.author_id = p_author_id)
        or (p_mode = 'following' and post.author_id <> (select auth.uid()) and exists (
          select 1 from public.follows as follow
          where follow.follower_id = (select auth.uid())
            and follow.followed_id = post.author_id and follow.status = 'active'
        ))
        or (p_mode = 'campus' and exists (
          select 1 from viewer
          where viewer.institution_name is not null
            and lower(viewer.institution_name) = lower(author.institution_name)
        ))
        or (p_mode = 'for_you' and post.author_id <> (select auth.uid()))
      )
  )
  select
    scored.id, scored.author_id, scored.post_type, scored.content, scored.audience,
    scored.link_url, scored.created_at, scored.updated_at, scored.reaction_count,
    scored.comment_count, scored.repost_count, scored.author_username,
    scored.author_full_name, scored.author_avatar_url, scored.author_institution_name,
    scored.my_reaction, scored.is_bookmarked, scored.is_reposted, scored.relevance,
    scored.media, scored.topics, scored.poll
  from scored
  order by
    case when p_mode = 'for_you' then scored.relevance end desc nulls last,
    scored.created_at desc,
    scored.id
  offset greatest(coalesce(p_offset, 0), 0)
  limit least(greatest(coalesce(p_limit, 20), 1), 30);
$$;

create or replace function public.get_profile_connections(
  p_profile_id uuid,
  p_direction text,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  username text,
  full_name text,
  avatar_url text,
  institution_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select connection.id, connection.username, connection.full_name, connection.avatar_url, connection.institution_name
  from public.follows as relation
  join public.profiles as target on target.id = p_profile_id
  join public.profiles as connection
    on connection.id = case when p_direction = 'followers' then relation.follower_id else relation.followed_id end
  where auth.uid() is not null
    and p_direction in ('followers', 'following')
    and relation.status = 'active'
    and (
      (p_direction = 'followers' and relation.followed_id = p_profile_id)
      or (p_direction = 'following' and relation.follower_id = p_profile_id)
    )
    and (
      p_profile_id = auth.uid()
      or target.is_public
      or exists (
        select 1 from public.follows as viewer_relation
        where viewer_relation.follower_id = auth.uid()
          and viewer_relation.followed_id = p_profile_id
          and viewer_relation.status = 'active'
      )
    )
    and (
      connection.is_public
      or connection.id = auth.uid()
      or exists (
        select 1 from public.follows as connection_relation
        where connection_relation.follower_id = auth.uid()
          and connection_relation.followed_id = connection.id
          and connection_relation.status = 'active'
      )
    )
  order by relation.created_at desc, connection.id
  offset greatest(coalesce(p_offset, 0), 0)
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

create or replace function public.get_trending_topics(p_limit integer default 10)
returns table (topic text, posts_count bigint, latest_post_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select post_topic.topic, count(*) as posts_count, max(post.created_at) as latest_post_at
  from public.post_topics as post_topic
  join public.posts as post on post.id = post_topic.post_id
  where post.created_at >= now() - interval '7 days'
    and public.can_view_post(post.author_id, post.audience)
  group by post_topic.topic
  order by count(*) desc, max(post.created_at) desc, post_topic.topic
  limit least(greatest(coalesce(p_limit, 10), 1), 30);
$$;

create or replace function public.create_social_comment(
  p_post_id uuid,
  p_content text,
  p_parent_id uuid default null,
  p_mentions text[] default '{}'
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_comment_id uuid;
begin
  if auth.uid() is null or char_length(trim(coalesce(p_content, ''))) not between 1 and 1200
    or cardinality(coalesce(p_mentions, '{}')) > 30 then
    raise exception 'Invalid comment';
  end if;

  insert into public.comments (post_id, author_id, parent_id, content)
  values (p_post_id, auth.uid(), p_parent_id, trim(p_content))
  returning id into created_comment_id;

  insert into public.comment_mentions (comment_id, mentioned_user_id, mentioned_by)
  select created_comment_id, mentioned.id, auth.uid()
  from public.profiles as mentioned
  where lower(mentioned.username) = any(coalesce(p_mentions, '{}'))
    and mentioned.id <> auth.uid()
  on conflict do nothing;

  return created_comment_id;
end;
$$;

create or replace function public.get_post_comments(p_post_id uuid)
returns table (
  id uuid,
  post_id uuid,
  author_id uuid,
  parent_id uuid,
  content text,
  created_at timestamptz,
  author_username text,
  author_full_name text,
  author_avatar_url text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select comment.id, comment.post_id, comment.author_id, comment.parent_id,
    comment.content, comment.created_at, author.username, author.full_name, author.avatar_url
  from public.comments as comment
  join public.profiles as author on author.id = comment.author_id
  where comment.post_id = p_post_id
  order by comment.created_at asc
  limit 300;
$$;

create or replace function public.vote_in_poll(p_poll_id uuid, p_option_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1
    from public.polls as poll
    join public.posts as post on post.id = poll.post_id
    where poll.post_id = p_poll_id
      and (poll.closes_at is null or poll.closes_at > now())
      and public.can_view_post(post.author_id, post.audience)
  ) or not exists (
    select 1 from public.poll_options
    where id = p_option_id and poll_id = p_poll_id
  ) then
    raise exception 'This poll is unavailable';
  end if;
  insert into public.poll_votes (poll_id, option_id, user_id)
  values (p_poll_id, p_option_id, auth.uid());
end;
$$;

create or replace function public.mark_notifications_read(p_notification_ids uuid[])
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  updated_count integer;
begin
  update public.notifications
  set is_read = true
  where recipient_id = auth.uid()
    and id = any(coalesce(p_notification_ids, '{}'))
    and not is_read;
  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;

create or replace function public.remove_social_post(p_post_id uuid)
returns text[]
language plpgsql
security invoker
set search_path = ''
as $$
declare
  media_paths text[];
begin
  select coalesce(array_agg(storage_path), '{}')
  into media_paths
  from public.post_media
  where post_id = p_post_id and author_id = auth.uid();

  delete from public.posts
  where id = p_post_id and author_id = auth.uid();

  if not found then
    raise exception 'Post not found or not yours';
  end if;

  return media_paths;
end;
$$;

alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.post_reactions enable row level security;
alter table public.comments enable row level security;
alter table public.bookmarks enable row level security;
alter table public.reposts enable row level security;
alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
alter table public.post_topics enable row level security;
alter table public.post_mentions enable row level security;
alter table public.comment_mentions enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;

drop policy if exists "Users read visible posts" on public.posts;
create policy "Users read visible posts"
  on public.posts for select to authenticated
  using (public.can_view_post(author_id, audience));
drop policy if exists "Users create their own posts" on public.posts;
create policy "Users create their own posts"
  on public.posts for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      audience = 'followers'
      or exists (select 1 from public.profiles where id = author_id and is_public)
    )
  );
drop policy if exists "Users edit their own posts" on public.posts;
create policy "Users edit their own posts"
  on public.posts for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));
drop policy if exists "Users delete their own posts" on public.posts;
create policy "Users delete their own posts"
  on public.posts for delete to authenticated
  using (author_id = (select auth.uid()));

drop policy if exists "Users read visible post media" on public.post_media;
create policy "Users read visible post media"
  on public.post_media for select to authenticated
  using (exists (select 1 from public.posts where id = post_id));
drop policy if exists "Users attach media to their own posts" on public.post_media;
create policy "Users attach media to their own posts"
  on public.post_media for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.posts where id = post_id and author_id = (select auth.uid()))
    and exists (
      select 1 from storage.objects
      where bucket_id = 'thebook-post-media'
        and name = storage_path
        and (storage.foldername(name))[1] = (select auth.uid())::text
    )
  );
drop policy if exists "Users remove their own post media" on public.post_media;
create policy "Users remove their own post media"
  on public.post_media for delete to authenticated
  using (author_id = (select auth.uid()));

drop policy if exists "Users read their own reactions" on public.post_reactions;
create policy "Users read their own reactions"
  on public.post_reactions for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Users react to visible posts" on public.post_reactions;
create policy "Users react to visible posts"
  on public.post_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.posts where id = post_id));
drop policy if exists "Users remove their own reactions" on public.post_reactions;
create policy "Users remove their own reactions"
  on public.post_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users read comments on visible posts" on public.comments;
create policy "Users read comments on visible posts"
  on public.comments for select to authenticated
  using (exists (select 1 from public.posts where id = post_id));
drop policy if exists "Users comment on visible posts" on public.comments;
create policy "Users comment on visible posts"
  on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.posts where id = post_id)
    and (parent_id is null or exists (select 1 from public.comments where id = parent_id and post_id = comments.post_id))
  );
drop policy if exists "Users edit their own comments" on public.comments;
create policy "Users edit their own comments"
  on public.comments for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));
drop policy if exists "Users delete their own comments" on public.comments;
create policy "Users delete their own comments"
  on public.comments for delete to authenticated
  using (author_id = (select auth.uid()));

drop policy if exists "Users read their own bookmarks" on public.bookmarks;
create policy "Users read their own bookmarks"
  on public.bookmarks for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Users bookmark visible posts" on public.bookmarks;
create policy "Users bookmark visible posts"
  on public.bookmarks for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.posts where id = post_id));
drop policy if exists "Users remove their own bookmarks" on public.bookmarks;
create policy "Users remove their own bookmarks"
  on public.bookmarks for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users read their own reposts" on public.reposts;
create policy "Users read their own reposts"
  on public.reposts for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Users repost visible posts" on public.reposts;
create policy "Users repost visible posts"
  on public.reposts for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.posts where id = post_id));
drop policy if exists "Users remove their own reposts" on public.reposts;
create policy "Users remove their own reposts"
  on public.reposts for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users read polls on visible posts" on public.polls;
create policy "Users read polls on visible posts"
  on public.polls for select to authenticated
  using (exists (select 1 from public.posts where id = post_id));
drop policy if exists "Post authors manage their polls" on public.polls;
create policy "Post authors manage their polls"
  on public.polls for all to authenticated
  using (exists (select 1 from public.posts where id = post_id and author_id = (select auth.uid())))
  with check (exists (select 1 from public.posts where id = post_id and author_id = (select auth.uid())));

drop policy if exists "Users read poll options on visible posts" on public.poll_options;
create policy "Users read poll options on visible posts"
  on public.poll_options for select to authenticated
  using (exists (select 1 from public.polls where post_id = poll_id));
drop policy if exists "Post authors manage poll options" on public.poll_options;
create policy "Post authors manage poll options"
  on public.poll_options for all to authenticated
  using (exists (select 1 from public.posts where id = poll_id and author_id = (select auth.uid())))
  with check (exists (select 1 from public.posts where id = poll_id and author_id = (select auth.uid())));

drop policy if exists "Users read their own poll votes" on public.poll_votes;
create policy "Users read their own poll votes"
  on public.poll_votes for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Users vote once in visible open polls" on public.poll_votes;
create policy "Users vote once in visible open polls"
  on public.poll_votes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.polls as poll
      join public.posts as post on post.id = poll.post_id
      join public.poll_options as option on option.poll_id = poll.post_id and option.id = option_id
      where poll.post_id = poll_votes.poll_id
        and (poll.closes_at is null or poll.closes_at > now())
    )
  );
drop policy if exists "Users remove their own poll votes" on public.poll_votes;
create policy "Users remove their own poll votes"
  on public.poll_votes for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users read topics on visible posts" on public.post_topics;
create policy "Users read topics on visible posts"
  on public.post_topics for select to authenticated
  using (exists (select 1 from public.posts where id = post_id));
drop policy if exists "Post authors add topics" on public.post_topics;
create policy "Post authors add topics"
  on public.post_topics for insert to authenticated
  with check (exists (select 1 from public.posts where id = post_id and author_id = (select auth.uid())));

drop policy if exists "Users read their own post mentions" on public.post_mentions;
create policy "Users read their own post mentions"
  on public.post_mentions for select to authenticated
  using (mentioned_user_id = (select auth.uid()) or mentioned_by = (select auth.uid()));
drop policy if exists "Post authors create mentions" on public.post_mentions;
create policy "Post authors create mentions"
  on public.post_mentions for insert to authenticated
  with check (
    mentioned_by = (select auth.uid())
    and exists (select 1 from public.posts where id = post_id and author_id = (select auth.uid()))
  );

drop policy if exists "Users read their own comment mentions" on public.comment_mentions;
create policy "Users read their own comment mentions"
  on public.comment_mentions for select to authenticated
  using (mentioned_user_id = (select auth.uid()) or mentioned_by = (select auth.uid()));
drop policy if exists "Comment authors create mentions" on public.comment_mentions;
create policy "Comment authors create mentions"
  on public.comment_mentions for insert to authenticated
  with check (
    mentioned_by = (select auth.uid())
    and exists (select 1 from public.comments where id = comment_id and author_id = (select auth.uid()))
  );

drop policy if exists "Users read their own notifications" on public.notifications;
create policy "Users read their own notifications"
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
drop policy if exists "Users mark their own notifications read" on public.notifications;
create policy "Users mark their own notifications read"
  on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

drop policy if exists "Users create their own reports" on public.reports;
create policy "Users create their own reports"
  on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));
drop policy if exists "Users read their own reports" on public.reports;
create policy "Users read their own reports"
  on public.reports for select to authenticated
  using (
    reporter_id = (select auth.uid())
    or (select public.is_platform_admin())
    or exists (
      select 1 from public.app_roles
      where user_id = (select auth.uid()) and role = 'moderator'
    )
  );
drop policy if exists "Admins resolve reports" on public.reports;
create policy "Admins resolve reports"
  on public.reports for update to authenticated
  using ((select public.is_platform_admin()) or exists (
    select 1 from public.app_roles
    where user_id = (select auth.uid()) and role = 'moderator'
  ))
  with check ((select public.is_platform_admin()) or exists (
    select 1 from public.app_roles
    where user_id = (select auth.uid()) and role = 'moderator'
  ));

drop policy if exists "Users follow from their own account" on public.follows;
create policy "Users follow from their own account"
  on public.follows for insert to authenticated
  with check (
    follower_id = (select auth.uid())
    and followed_id <> (select auth.uid())
    and (
      status = 'pending'
      or (status = 'active' and exists (
        select 1 from public.profiles where id = followed_id and is_public
      ))
    )
  );

revoke update on public.profiles from authenticated;
grant update (
  username, full_name, institution_id, institution_name, course, graduation_year,
  bio, avatar_url, cover_url, is_public, interests, skills
) on public.profiles to authenticated;

grant select, insert, delete on public.posts to authenticated;
revoke update on public.posts from authenticated;
grant update (content, audience, link_url) on public.posts to authenticated;
grant select, insert, update, delete on public.post_media to authenticated;
grant select, insert, delete on public.post_reactions to authenticated;
grant select, insert, update, delete on public.comments to authenticated;
grant select, insert, delete on public.bookmarks to authenticated;
grant select, insert, delete on public.reposts to authenticated;
grant select, insert, update, delete on public.polls to authenticated;
grant select, insert, delete on public.poll_options to authenticated;
revoke update on public.poll_options from authenticated;
grant update (option_text, position) on public.poll_options to authenticated;
grant select, insert on public.poll_votes to authenticated;
grant select, insert on public.post_topics to authenticated;
grant select, insert on public.post_mentions to authenticated;
grant select, insert on public.comment_mentions to authenticated;
grant select, update on public.notifications to authenticated;
grant select, insert on public.reports to authenticated;
grant update (status) on public.reports to authenticated;

revoke all on function public.can_view_post(uuid, text) from public, anon;
grant execute on function public.can_view_post(uuid, text) to authenticated;
revoke all on function public.adjust_post_counts() from public, anon, authenticated;
revoke all on function public.adjust_follow_counts() from public, anon, authenticated;
revoke all on function public.adjust_poll_vote_count() from public, anon, authenticated;
revoke all on function public.notify_social_activity() from public, anon, authenticated;
revoke all on function public.create_social_post(text, text, text, text, text[], text[], text[], text[]) from public, anon;
grant execute on function public.create_social_post(text, text, text, text, text[], text[], text[], text[]) to authenticated;
revoke all on function public.get_feed_posts(text, integer, integer, uuid) from public, anon;
grant execute on function public.get_feed_posts(text, integer, integer, uuid) to authenticated;
revoke all on function public.get_profile_connections(uuid, text, integer, integer) from public, anon;
grant execute on function public.get_profile_connections(uuid, text, integer, integer) to authenticated;
revoke all on function public.get_trending_topics(integer) from public, anon;
grant execute on function public.get_trending_topics(integer) to authenticated;
revoke all on function public.create_social_comment(uuid, text, uuid, text[]) from public, anon;
grant execute on function public.create_social_comment(uuid, text, uuid, text[]) to authenticated;
revoke all on function public.get_post_comments(uuid) from public, anon;
grant execute on function public.get_post_comments(uuid) to authenticated;
revoke all on function public.vote_in_poll(uuid, uuid) from public, anon;
grant execute on function public.vote_in_poll(uuid, uuid) to authenticated;
revoke all on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
revoke all on function public.remove_social_post(uuid) from public, anon;
grant execute on function public.remove_social_post(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'thebook-post-media',
  'thebook-post-media',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users upload their own post media" on storage.objects;
create policy "Users upload their own post media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'thebook-post-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
drop policy if exists "Users read their own or visible post media" on storage.objects;
create policy "Users read their own or visible post media"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'thebook-post-media'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1
        from public.post_media as media_item
        join public.posts as post on post.id = media_item.post_id
        where media_item.storage_path = name
          and public.can_view_post(post.author_id, post.audience)
      )
    )
  );
drop policy if exists "Users delete their own post media" on storage.objects;
create policy "Users delete their own post media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'thebook-post-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
