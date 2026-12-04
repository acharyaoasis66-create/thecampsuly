create extension if not exists pgcrypto;

alter table public.posts
  add column if not exists community_id uuid,
  add column if not exists is_announcement boolean not null default false,
  add column if not exists is_pinned boolean not null default false;

create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  description text not null check (char_length(description) between 1 and 600),
  rules text not null default '' check (char_length(rules) <= 2000),
  category text not null check (char_length(category) between 1 and 60),
  banner_url text,
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  member_count integer not null default 1 check (member_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists communities_category_idx on public.communities(category, member_count desc);
create index if not exists communities_search_idx on public.communities
  using gin(to_tsvector('simple', name || ' ' || description || ' ' || category));

create table if not exists public.community_memberships (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'moderator', 'member')),
  status text not null default 'active' check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  primary key (community_id, user_id)
);

create index if not exists community_memberships_user_idx
  on public.community_memberships(user_id, status);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'posts_community_id_fkey'
      and conrelid = 'public.posts'::regclass
  ) then
    alter table public.posts
      add constraint posts_community_id_fkey
      foreign key (community_id) references public.communities(id) on delete cascade;
  end if;
end
$$;

create table if not exists public.study_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 100),
  subject text not null check (char_length(subject) between 1 and 80),
  description text not null default '' check (char_length(description) <= 600),
  objective text check (objective is null or char_length(objective) <= 300),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  status text not null default 'open' check (status in ('open', 'closed')),
  scheduled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists study_rooms_subject_created_idx
  on public.study_rooms(subject, created_at desc);

create table if not exists public.study_room_participants (
  room_id uuid not null references public.study_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'participant' check (role in ('host', 'participant')),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.study_room_invitations (
  room_id uuid not null references public.study_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.academic_questions (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 8 and 180),
  body text not null check (char_length(body) between 1 and 6000),
  subject text not null check (char_length(subject) between 1 and 80),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  accepted_answer_id uuid,
  answer_count integer not null default 0 check (answer_count >= 0),
  search_document tsvector generated always as (
    to_tsvector('simple', title || ' ' || body || ' ' || subject)
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists academic_questions_search_idx
  on public.academic_questions using gin(search_document);
create index if not exists academic_questions_subject_created_idx
  on public.academic_questions(subject, created_at desc);

create table if not exists public.academic_answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.academic_questions(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 6000),
  vote_count integer not null default 0 check (vote_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (question_id, id)
);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'academic_questions_accepted_answer_fkey'
      and conrelid = 'public.academic_questions'::regclass
  ) then
    alter table public.academic_questions
      add constraint academic_questions_accepted_answer_fkey
      foreign key (id, accepted_answer_id)
      references public.academic_answers(question_id, id)
      on delete set null (accepted_answer_id);
  end if;
end
$$;

create table if not exists public.academic_answer_votes (
  answer_id uuid not null references public.academic_answers(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (answer_id, user_id)
);

create table if not exists public.study_resources (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 180),
  description text not null default '' check (char_length(description) <= 2000),
  subject text not null check (char_length(subject) between 1 and 80),
  resource_type text not null check (resource_type in ('notes', 'pdf', 'study_guide', 'previous_year', 'link', 'documentation')),
  external_url text check (external_url is null or (external_url ~* '^https?://' and char_length(external_url) <= 2048)),
  storage_path text,
  attribution text,
  search_document tsvector generated always as (
    to_tsvector('simple', title || ' ' || description || ' ' || subject)
  ) stored,
  created_at timestamptz not null default now(),
  check ((external_url is not null) <> (storage_path is not null))
);

create index if not exists study_resources_search_idx
  on public.study_resources using gin(search_document);
create index if not exists study_resources_subject_created_idx
  on public.study_resources(subject, created_at desc);

create table if not exists public.study_resource_bookmarks (
  resource_id uuid not null references public.study_resources(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (resource_id, user_id)
);

create table if not exists public.opportunity_publishers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  organization_name text not null check (char_length(organization_name) between 2 and 120),
  verification_status text not null default 'pending' check (verification_status in ('pending', 'verified', 'rejected')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  publisher_id uuid not null references public.opportunity_publishers(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 180),
  organization text not null check (char_length(organization) between 1 and 120),
  description text not null check (char_length(description) between 1 and 6000),
  category text not null check (category in ('internship', 'hackathon', 'scholarship', 'research', 'competition', 'fellowship', 'workshop', 'campus_event', 'open_source', 'entry_level_job')),
  eligibility text not null default '',
  required_skills text[] not null default '{}',
  location text,
  remote_status text not null default 'unspecified' check (remote_status in ('onsite', 'remote', 'hybrid', 'unspecified')),
  application_url text check (application_url is null or (application_url ~* '^https?://' and char_length(application_url) <= 2048)),
  deadline_at timestamptz,
  published_at timestamptz,
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  search_document tsvector generated always as (
    to_tsvector('simple', title || ' ' || organization || ' ' || description || ' ' || category)
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists opportunities_search_idx on public.opportunities using gin(search_document);
create index if not exists opportunities_discovery_idx
  on public.opportunities(approval_status, deadline_at, category);

create table if not exists public.saved_opportunities (
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (opportunity_id, user_id)
);

create table if not exists public.application_tracking (
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'interested' check (status in ('interested', 'applied', 'in_progress', 'offered', 'rejected', 'withdrawn')),
  notes text check (notes is null or char_length(notes) <= 1000),
  applied_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (opportunity_id, user_id)
);

create index if not exists application_tracking_user_idx
  on public.application_tracking(user_id, status, updated_at desc);

create or replace function public.can_view_community(p_community_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.communities community
    where community.id = p_community_id
      and (
        community.visibility = 'public'
        or exists (
          select 1
          from public.community_memberships membership
          where membership.community_id = community.id
            and membership.user_id = (select auth.uid())
            and membership.status = 'active'
        )
        or (select public.is_platform_admin())
      )
  );
$$;

create or replace function public.is_community_moderator(p_community_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.community_memberships membership
    where membership.community_id = p_community_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'active'
      and membership.role in ('owner', 'moderator')
  );
$$;

revoke all on function public.can_view_community(uuid) from public, anon;
revoke all on function public.is_community_moderator(uuid) from public, anon;
grant execute on function public.can_view_community(uuid) to authenticated;
grant execute on function public.is_community_moderator(uuid) to authenticated;

create or replace function public.can_view_study_room(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.study_rooms room
    where room.id = p_room_id
      and (
        room.visibility = 'public'
        or room.host_id = (select auth.uid())
        or exists (
          select 1
          from public.study_room_participants participant
          where participant.room_id = room.id
            and participant.user_id = (select auth.uid())
        )
      )
  );
$$;

revoke all on function public.can_view_study_room(uuid) from public, anon;
grant execute on function public.can_view_study_room(uuid) to authenticated;

create or replace function public.set_community_moderator(
  p_community_id uuid,
  p_user_id uuid,
  p_is_moderator boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
    or not exists (
      select 1 from public.communities
      where id = p_community_id and owner_id = (select auth.uid())
    ) then
    raise exception 'Only the community owner can manage moderators.';
  end if;

  update public.community_memberships
  set role = case when p_is_moderator then 'moderator' else 'member' end
  where community_id = p_community_id
    and user_id = p_user_id
    and status = 'active'
    and role <> 'owner';
  if not found then raise exception 'Active community member not found.'; end if;
end;
$$;

create or replace function public.set_community_post_pinned(
  p_community_id uuid,
  p_post_id uuid,
  p_is_pinned boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_community_moderator(p_community_id) then
    raise exception 'Only community moderators can pin posts.';
  end if;
  update public.posts
  set is_pinned = p_is_pinned
  where id = p_post_id and community_id = p_community_id;
  if not found then raise exception 'Community post not found.'; end if;
end;
$$;

create or replace function public.is_study_room_host(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.study_rooms
    where id = p_room_id and host_id = (select auth.uid())
  );
$$;

create or replace function public.accept_study_room_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'accepted' and old.status = 'pending' then
    insert into public.study_room_participants(room_id, user_id, role)
    values (new.room_id, new.user_id, 'participant')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.set_community_moderator(uuid, uuid, boolean) from public, anon;
revoke all on function public.set_community_post_pinned(uuid, uuid, boolean) from public, anon;
revoke all on function public.is_study_room_host(uuid) from public, anon;
grant execute on function public.set_community_moderator(uuid, uuid, boolean) to authenticated;
grant execute on function public.set_community_post_pinned(uuid, uuid, boolean) to authenticated;
grant execute on function public.is_study_room_host(uuid) to authenticated;

create or replace function public.create_community_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.community_memberships(community_id, user_id, role, status)
  values (new.id, new.owner_id, 'owner', 'active')
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists communities_create_owner on public.communities;
create trigger communities_create_owner
  after insert on public.communities
  for each row execute function public.create_community_membership();

create or replace function public.refresh_community_member_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_community uuid;
begin
  target_community = coalesce(new.community_id, old.community_id);
  update public.communities
  set member_count = (
    select count(*) from public.community_memberships
    where community_id = target_community and status = 'active'
  ),
  updated_at = now()
  where id = target_community;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

drop trigger if exists community_memberships_refresh_count on public.community_memberships;
create trigger community_memberships_refresh_count
  after insert or update or delete on public.community_memberships
  for each row execute function public.refresh_community_member_count();

create or replace function public.refresh_answer_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_question uuid;
begin
  target_question = coalesce(new.question_id, old.question_id);
  update public.academic_questions
  set answer_count = (
    select count(*) from public.academic_answers where question_id = target_question
  ),
  status = case when exists (
    select 1 from public.academic_answers where question_id = target_question
  ) then 'answered' else 'open' end,
  updated_at = now()
  where id = target_question;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

drop trigger if exists academic_answers_refresh_count on public.academic_answers;
create trigger academic_answers_refresh_count
  after insert or delete on public.academic_answers
  for each row execute function public.refresh_answer_count();

create or replace function public.refresh_answer_votes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_answer uuid;
begin
  target_answer = coalesce(new.answer_id, old.answer_id);
  update public.academic_answers
  set vote_count = (
    select count(*) from public.academic_answer_votes where answer_id = target_answer
  )
  where id = target_answer;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

drop trigger if exists academic_answer_votes_refresh_count on public.academic_answer_votes;
create trigger academic_answer_votes_refresh_count
  after insert or delete on public.academic_answer_votes
  for each row execute function public.refresh_answer_votes();

drop trigger if exists communities_set_updated_at on public.communities;
create trigger communities_set_updated_at
  before update on public.communities
  for each row execute function public.set_updated_at();

drop trigger if exists study_rooms_set_updated_at on public.study_rooms;
create trigger study_rooms_set_updated_at
  before update on public.study_rooms
  for each row execute function public.set_updated_at();

drop trigger if exists academic_questions_set_updated_at on public.academic_questions;
create trigger academic_questions_set_updated_at
  before update on public.academic_questions
  for each row execute function public.set_updated_at();

drop trigger if exists academic_answers_set_updated_at on public.academic_answers;
create trigger academic_answers_set_updated_at
  before update on public.academic_answers
  for each row execute function public.set_updated_at();

drop trigger if exists opportunities_set_updated_at on public.opportunities;
create trigger opportunities_set_updated_at
  before update on public.opportunities
  for each row execute function public.set_updated_at();

drop trigger if exists application_tracking_set_updated_at on public.application_tracking;
create trigger application_tracking_set_updated_at
  before update on public.application_tracking
  for each row execute function public.set_updated_at();

alter table public.communities enable row level security;
alter table public.community_memberships enable row level security;
alter table public.posts enable row level security;
alter table public.study_rooms enable row level security;
alter table public.study_room_participants enable row level security;
alter table public.study_room_invitations enable row level security;
alter table public.academic_questions enable row level security;
alter table public.academic_answers enable row level security;
alter table public.academic_answer_votes enable row level security;
alter table public.study_resources enable row level security;
alter table public.study_resource_bookmarks enable row level security;
alter table public.opportunity_publishers enable row level security;
alter table public.opportunities enable row level security;
alter table public.saved_opportunities enable row level security;
alter table public.application_tracking enable row level security;

grant select, insert on public.communities to authenticated;
grant update (name, description, rules, category, banner_url, visibility) on public.communities to authenticated;
grant select, insert, delete on public.community_memberships to authenticated;
grant update (status) on public.community_memberships to authenticated;
grant select, insert, update, delete on public.study_rooms to authenticated;
grant select, insert, delete on public.study_room_participants to authenticated;
grant select, insert, update (status), delete on public.study_room_invitations to authenticated;
grant select, insert, update, delete on public.academic_questions to authenticated;
grant select, insert, update, delete on public.academic_answers to authenticated;
grant select, insert, delete on public.academic_answer_votes to authenticated;
grant select, insert, update, delete on public.study_resources to authenticated;
grant select, insert, delete on public.study_resource_bookmarks to authenticated;
grant select, insert, update on public.opportunity_publishers to authenticated;
grant select, insert, update on public.opportunities to authenticated;
grant select, insert, delete on public.saved_opportunities to authenticated;
grant select, insert, update, delete on public.application_tracking to authenticated;

drop policy if exists "Users read visible communities" on public.communities;
create policy "Users read visible communities"
  on public.communities for select to authenticated
  using (public.can_view_community(id));

drop policy if exists "Users create communities" on public.communities;
create policy "Users create communities"
  on public.communities for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (select count(*) from public.communities where owner_id = (select auth.uid())) < 10
  );

drop policy if exists "Community moderators update communities" on public.communities;
create policy "Community moderators update communities"
  on public.communities for update to authenticated
  using (public.is_community_moderator(id))
  with check (public.is_community_moderator(id));

drop policy if exists "Community owners delete communities" on public.communities;
create policy "Community owners delete communities"
  on public.communities for delete to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Users read community memberships" on public.community_memberships;
create policy "Users read community memberships"
  on public.community_memberships for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.can_view_community(community_id)
  );

drop policy if exists "Users request or join communities" on public.community_memberships;
create policy "Users request or join communities"
  on public.community_memberships for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      exists (
        select 1 from public.communities
        where id = community_id
          and visibility = 'public'
      )
      or status = 'pending'
    )
  );

drop policy if exists "Users leave communities" on public.community_memberships;
create policy "Users leave communities"
  on public.community_memberships for delete to authenticated
  using (
    user_id = (select auth.uid())
    and role <> 'owner'
  );

drop policy if exists "Community owners manage memberships" on public.community_memberships;
create policy "Community owners manage memberships"
  on public.community_memberships for update to authenticated
  using (public.is_community_moderator(community_id))
  with check (public.is_community_moderator(community_id));

drop policy if exists "Community moderators remove pending requests" on public.community_memberships;
create policy "Community moderators remove pending requests"
  on public.community_memberships for delete to authenticated
  using (
    status = 'pending'
    and public.is_community_moderator(community_id)
  );

drop policy if exists "Users read visible posts" on public.posts;
create policy "Users read visible posts"
  on public.posts for select to authenticated
  using (
    public.can_view_post(author_id, audience)
    and (community_id is null or public.can_view_community(community_id))
  );

drop policy if exists "Users create their own posts" on public.posts;
create policy "Users create their own posts"
  on public.posts for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      audience = 'followers'
      or exists (select 1 from public.profiles where id = author_id and is_public)
    )
    and (
      community_id is null
      or exists (
        select 1 from public.community_memberships
        where community_id = posts.community_id
          and user_id = (select auth.uid())
          and status = 'active'
      )
    )
    and (
      (not is_announcement and not is_pinned)
      or (
        community_id is not null
        and public.is_community_moderator(community_id)
      )
    )
  );

drop policy if exists "Users edit their own posts" on public.posts;
create policy "Users edit their own posts"
  on public.posts for update to authenticated
  using (author_id = (select auth.uid()))
  with check (
    author_id = (select auth.uid())
    and (
      community_id is null
      or exists (
        select 1 from public.community_memberships
        where community_id = posts.community_id
          and user_id = (select auth.uid())
          and status = 'active'
      )
    )
    and (
      (not is_announcement and not is_pinned)
      or (
        community_id is not null
        and public.is_community_moderator(community_id)
      )
    )
  );

drop policy if exists "Users read public or joined rooms" on public.study_rooms;
create policy "Users read public or joined rooms"
  on public.study_rooms for select to authenticated
  using (public.can_view_study_room(id));

drop policy if exists "Users create study rooms" on public.study_rooms;
create policy "Users create study rooms"
  on public.study_rooms for insert to authenticated
  with check (host_id = (select auth.uid()));

drop policy if exists "Hosts update or close study rooms" on public.study_rooms;
create policy "Hosts update or close study rooms"
  on public.study_rooms for update to authenticated
  using (host_id = (select auth.uid()))
  with check (host_id = (select auth.uid()));

drop policy if exists "Hosts delete study rooms" on public.study_rooms;
create policy "Hosts delete study rooms"
  on public.study_rooms for delete to authenticated
  using (host_id = (select auth.uid()));

drop policy if exists "Users read visible room participants" on public.study_room_participants;
create policy "Users read visible room participants"
  on public.study_room_participants for select to authenticated
  using (public.can_view_study_room(room_id));

drop policy if exists "Users join or host rooms" on public.study_room_participants;
create policy "Users join or host rooms"
  on public.study_room_participants for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      role = 'participant'
      or exists (
        select 1 from public.study_rooms room
        where room.id = room_id and room.host_id = (select auth.uid())
      )
    )
    and exists (
      select 1 from public.study_rooms room
      where room.id = room_id
        and (
          room.visibility = 'public'
          or room.host_id = (select auth.uid())
        )
        and room.status = 'open'
    )
  );

drop policy if exists "Users leave rooms" on public.study_room_participants;
create policy "Users leave rooms"
  on public.study_room_participants for delete to authenticated
  using (
    user_id = (select auth.uid())
    and role <> 'host'
  );

drop policy if exists "Users read their study room invitations" on public.study_room_invitations;
create policy "Users read their study room invitations"
  on public.study_room_invitations for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_study_room_host(room_id)
  );

drop policy if exists "Hosts invite students to rooms" on public.study_room_invitations;
create policy "Hosts invite students to rooms"
  on public.study_room_invitations for insert to authenticated
  with check (
    invited_by = (select auth.uid())
    and status = 'pending'
    and public.is_study_room_host(room_id)
  );

drop policy if exists "Invitees respond to room invitations" on public.study_room_invitations;
create policy "Invitees respond to room invitations"
  on public.study_room_invitations for update to authenticated
  using (user_id = (select auth.uid()) and status = 'pending')
  with check (
    user_id = (select auth.uid())
    and status in ('accepted', 'declined')
  );

drop policy if exists "Users read academic questions" on public.academic_questions;
create policy "Users read academic questions"
  on public.academic_questions for select to authenticated
  using (true);

drop policy if exists "Users ask academic questions" on public.academic_questions;
create policy "Users ask academic questions"
  on public.academic_questions for insert to authenticated
  with check (author_id = (select auth.uid()));

drop policy if exists "Authors update academic questions" on public.academic_questions;
create policy "Authors update academic questions"
  on public.academic_questions for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

drop policy if exists "Authors delete academic questions" on public.academic_questions;
create policy "Authors delete academic questions"
  on public.academic_questions for delete to authenticated
  using (author_id = (select auth.uid()));

drop policy if exists "Users read academic answers" on public.academic_answers;
create policy "Users read academic answers"
  on public.academic_answers for select to authenticated
  using (true);

drop policy if exists "Users answer academic questions" on public.academic_answers;
create policy "Users answer academic questions"
  on public.academic_answers for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.academic_questions
      where id = question_id and status <> 'closed'
    )
  );

drop policy if exists "Answer authors update answers" on public.academic_answers;
create policy "Answer authors update answers"
  on public.academic_answers for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

drop policy if exists "Answer authors delete answers" on public.academic_answers;
create policy "Answer authors delete answers"
  on public.academic_answers for delete to authenticated
  using (author_id = (select auth.uid()));

drop policy if exists "Users read answer votes" on public.academic_answer_votes;
create policy "Users read answer votes"
  on public.academic_answer_votes for select to authenticated
  using (true);

drop policy if exists "Users vote on answers" on public.academic_answer_votes;
create policy "Users vote on answers"
  on public.academic_answer_votes for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users remove answer votes" on public.academic_answer_votes;
create policy "Users remove answer votes"
  on public.academic_answer_votes for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users read study resources" on public.study_resources;
create policy "Users read study resources"
  on public.study_resources for select to authenticated
  using (true);

drop policy if exists "Users share study resources" on public.study_resources;
create policy "Users share study resources"
  on public.study_resources for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      storage_path is null
      or storage_path like (select auth.uid())::text || '/%'
    )
  );

drop policy if exists "Authors edit study resources" on public.study_resources;
create policy "Authors edit study resources"
  on public.study_resources for update to authenticated
  using (author_id = (select auth.uid()))
  with check (
    author_id = (select auth.uid())
    and (
      storage_path is null
      or storage_path like (select auth.uid())::text || '/%'
    )
  );

drop policy if exists "Authors delete study resources" on public.study_resources;
create policy "Authors delete study resources"
  on public.study_resources for delete to authenticated
  using (author_id = (select auth.uid()));

drop policy if exists "Users read their resource bookmarks" on public.study_resource_bookmarks;
create policy "Users read their resource bookmarks"
  on public.study_resource_bookmarks for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users bookmark resources" on public.study_resource_bookmarks;
create policy "Users bookmark resources"
  on public.study_resource_bookmarks for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users remove resource bookmarks" on public.study_resource_bookmarks;
create policy "Users remove resource bookmarks"
  on public.study_resource_bookmarks for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users read their publisher record" on public.opportunity_publishers;
create policy "Users read their publisher record"
  on public.opportunity_publishers for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_platform_admin()));

drop policy if exists "Users request publisher access" on public.opportunity_publishers;
create policy "Users request publisher access"
  on public.opportunity_publishers for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and verification_status = 'pending'
  );

drop policy if exists "Admins manage publisher access" on public.opportunity_publishers;
create policy "Admins manage publisher access"
  on public.opportunity_publishers for update to authenticated
  using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));

drop policy if exists "Users read approved opportunities" on public.opportunities;
create policy "Users read approved opportunities"
  on public.opportunities for select to authenticated
  using (
    approval_status = 'approved'
    or (
      exists (
        select 1 from public.opportunity_publishers publisher
        where publisher.id = publisher_id
          and publisher.user_id = (select auth.uid())
      )
    )
    or (select public.is_platform_admin())
  );

drop policy if exists "Verified publishers create opportunities" on public.opportunities;
create policy "Verified publishers create opportunities"
  on public.opportunities for insert to authenticated
  with check (
    approval_status = 'pending'
    and exists (
      select 1 from public.opportunity_publishers publisher
      where publisher.id = publisher_id
        and publisher.user_id = (select auth.uid())
        and publisher.verification_status = 'verified'
    )
  );

drop policy if exists "Publishers update pending opportunities" on public.opportunities;
create policy "Publishers update pending opportunities"
  on public.opportunities for update to authenticated
  using (
    approval_status = 'pending'
    and exists (
      select 1 from public.opportunity_publishers publisher
      where publisher.id = publisher_id
        and publisher.user_id = (select auth.uid())
    )
  )
  with check (
    approval_status = 'pending'
    and exists (
      select 1 from public.opportunity_publishers publisher
      where publisher.id = publisher_id
        and publisher.user_id = (select auth.uid())
    )
  );

drop policy if exists "Admins moderate opportunities" on public.opportunities;
create policy "Admins moderate opportunities"
  on public.opportunities for update to authenticated
  using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));

drop policy if exists "Users read their saved opportunities" on public.saved_opportunities;
create policy "Users read their saved opportunities"
  on public.saved_opportunities for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users save opportunities" on public.saved_opportunities;
create policy "Users save opportunities"
  on public.saved_opportunities for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.opportunities
      where id = opportunity_id and approval_status = 'approved'
    )
  );

drop policy if exists "Users remove saved opportunities" on public.saved_opportunities;
create policy "Users remove saved opportunities"
  on public.saved_opportunities for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users read their applications" on public.application_tracking;
create policy "Users read their applications"
  on public.application_tracking for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users track applications" on public.application_tracking;
create policy "Users track applications"
  on public.application_tracking for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.opportunities
      where id = opportunity_id and approval_status = 'approved'
    )
  );

drop policy if exists "Users update applications" on public.application_tracking;
create policy "Users update applications"
  on public.application_tracking for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users delete applications" on public.application_tracking;
create policy "Users delete applications"
  on public.application_tracking for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.create_study_room_host()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.study_room_participants(room_id, user_id, role)
  values (new.id, new.host_id, 'host')
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists study_rooms_create_host on public.study_rooms;
create trigger study_rooms_create_host
  after insert on public.study_rooms
  for each row execute function public.create_study_room_host();

drop trigger if exists study_room_invitations_accept on public.study_room_invitations;
create trigger study_room_invitations_accept
  after update of status on public.study_room_invitations
  for each row execute function public.accept_study_room_invitation();

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values (
  'study-resources',
  'study-resources',
  false,
  20971520,
  array['application/pdf','text/plain','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/png','image/jpeg','image/webp']
)
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values (
  'community-media',
  'community-media',
  true,
  10485760,
  array['image/png','image/jpeg','image/webp','image/gif']
)
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read shared study resource files" on storage.objects;
create policy "Users read shared study resource files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'study-resources'
    and exists (
      select 1 from public.study_resources resource
      where resource.storage_path = storage.objects.name
    )
  );

drop policy if exists "Users upload their study resource files" on storage.objects;
create policy "Users upload their study resource files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'study-resources'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users delete their study resource files" on storage.objects;
create policy "Users delete their study resource files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'study-resources'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users read community media" on storage.objects;
create policy "Users read community media"
  on storage.objects for select to authenticated
  using (bucket_id = 'community-media');

drop policy if exists "Users upload community media" on storage.objects;
create policy "Users upload community media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'community-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
