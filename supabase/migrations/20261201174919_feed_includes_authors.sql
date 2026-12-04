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
        or p_mode = 'for_you'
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
