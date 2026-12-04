create extension if not exists pgcrypto;

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  conversation_type text not null check (conversation_type in ('direct', 'group')),
  created_by uuid not null references public.profiles(id) on delete cascade,
  title text check (title is null or char_length(title) between 2 and 80),
  direct_user_one uuid references public.profiles(id) on delete cascade,
  direct_user_two uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (conversation_type = 'direct'
      and title is null
      and direct_user_one is not null
      and direct_user_two is not null
      and direct_user_one < direct_user_two)
    or
    (conversation_type = 'group'
      and title is not null
      and direct_user_one is null
      and direct_user_two is null)
  ),
  unique (direct_user_one, direct_user_two)
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  is_pinned boolean not null default false,
  last_read_at timestamptz,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists conversation_members_user_idx
  on public.conversation_members(user_id, is_pinned desc, joined_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists messages_conversation_created_idx
  on public.messages(conversation_id, created_at desc, id desc);

create or replace function public.is_conversation_member(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversation_members member
    where member.conversation_id = p_conversation_id
      and member.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_conversation_admin(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversation_members member
    where member.conversation_id = p_conversation_id
      and member.user_id = (select auth.uid())
      and member.role = 'admin'
  );
$$;

revoke all on function public.is_conversation_member(uuid) from public, anon;
revoke all on function public.is_conversation_admin(uuid) from public, anon;
grant execute on function public.is_conversation_member(uuid) to authenticated;
grant execute on function public.is_conversation_admin(uuid) to authenticated;

create or replace function public.get_or_create_direct_conversation(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  v_conversation_id uuid;
begin
  if current_user_id is null or p_user_id is null or p_user_id = current_user_id then
    raise exception 'Choose another signed-in student.';
  end if;

  if not exists (
    select 1
    from public.profiles recipient
    where recipient.id = p_user_id
      and (
        recipient.is_public
        or exists (
          select 1 from public.follows accepted
          where accepted.follower_id = current_user_id
            and accepted.followed_id = p_user_id
            and accepted.status = 'active'
        )
      )
  ) then
    raise exception 'This student is unavailable for direct messages.';
  end if;

  insert into public.conversations (
    conversation_type,
    created_by,
    direct_user_one,
    direct_user_two
  )
  values (
    'direct',
    current_user_id,
    least(current_user_id, p_user_id),
    greatest(current_user_id, p_user_id)
  )
  on conflict (direct_user_one, direct_user_two) do nothing
  returning id into v_conversation_id;

  if v_conversation_id is null then
    select existing.id into v_conversation_id
    from public.conversations existing
    where existing.direct_user_one = least(current_user_id, p_user_id)
      and existing.direct_user_two = greatest(current_user_id, p_user_id);
  end if;

  insert into public.conversation_members(conversation_id, user_id, role)
  values
    (v_conversation_id, current_user_id, 'admin'),
    (v_conversation_id, p_user_id, 'member')
  on conflict (conversation_id, user_id) do nothing;

  return v_conversation_id;
end;
$$;

create or replace function public.create_group_conversation(
  p_title text,
  p_member_ids uuid[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  member_ids uuid[];
  conversation_id uuid;
  distinct_input_count integer;
begin
  if current_user_id is null then
    raise exception 'Sign in to create a group.';
  end if;
  if char_length(trim(p_title)) not between 2 and 80 then
    raise exception 'Group name must contain 2 to 80 characters.';
  end if;

  select count(distinct requested.user_id)
  into distinct_input_count
  from unnest(coalesce(p_member_ids, '{}'::uuid[])) as requested(user_id);

  if distinct_input_count <> cardinality(coalesce(p_member_ids, '{}'::uuid[])) then
    raise exception 'Group members must be unique.';
  end if;
  if distinct_input_count > 19 then
    raise exception 'A group can include at most 20 students.';
  end if;

  select array_agg(member_id order by member_id)
  into member_ids
  from (
    select current_user_id as member_id
    union
    select requested.user_id
    from unnest(coalesce(p_member_ids, '{}'::uuid[])) as requested(user_id)
  ) members;

  if exists (
    select 1
    from unnest(member_ids) requested(user_id)
    left join public.profiles member_profile on member_profile.id = requested.user_id
    where member_profile.id is null
      or (
        member_profile.id <> current_user_id
        and not member_profile.is_public
        and not exists (
          select 1 from public.follows accepted
          where accepted.follower_id = current_user_id
            and accepted.followed_id = member_profile.id
            and accepted.status = 'active'
        )
      )
  ) then
    raise exception 'One or more selected students are unavailable.';
  end if;

  insert into public.conversations(conversation_type, created_by, title)
  values ('group', current_user_id, trim(p_title))
  returning id into conversation_id;

  insert into public.conversation_members(conversation_id, user_id, role)
  select conversation_id, requested.user_id,
    case when requested.user_id = current_user_id then 'admin' else 'member' end
  from unnest(member_ids) as requested(user_id);

  return conversation_id;
end;
$$;

create or replace function public.invite_conversation_members(
  p_conversation_id uuid,
  p_user_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite_ids uuid[];
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null
    or not public.is_conversation_admin(p_conversation_id)
    or not exists (
      select 1 from public.conversations
      where id = p_conversation_id and conversation_type = 'group'
    ) then
    raise exception 'Only group administrators can invite students.';
  end if;

  select array_agg(distinct requested.user_id)
  into invite_ids
  from unnest(coalesce(p_user_ids, '{}'::uuid[])) as requested(user_id)
  where requested.user_id is not null;

  if coalesce(cardinality(invite_ids), 0) = 0 then return; end if;
  if exists (
    select 1 from unnest(invite_ids) requested(user_id)
    left join public.profiles member_profile on member_profile.id = requested.user_id
    where member_profile.id is null
      or (
        member_profile.id <> current_user_id
        and not member_profile.is_public
        and not exists (
          select 1 from public.follows accepted
          where accepted.follower_id = current_user_id
            and accepted.followed_id = member_profile.id
            and accepted.status = 'active'
        )
      )
  ) then
    raise exception 'One or more selected students are unavailable.';
  end if;
  if (
    select count(*) from public.conversation_members
    where conversation_id = p_conversation_id
  ) + (
    select count(*) from unnest(invite_ids) requested(user_id)
    where not exists (
      select 1 from public.conversation_members existing
      where existing.conversation_id = p_conversation_id
        and existing.user_id = requested.user_id
    )
  ) > 20 then
    raise exception 'A group can include at most 20 students.';
  end if;

  insert into public.conversation_members(conversation_id, user_id, role)
  select p_conversation_id, requested.user_id, 'member'
  from unnest(invite_ids) as requested(user_id)
  on conflict do nothing;
end;
$$;

revoke all on function public.get_or_create_direct_conversation(uuid) from public, anon;
revoke all on function public.create_group_conversation(text, uuid[]) from public, anon;
revoke all on function public.invite_conversation_members(uuid, uuid[]) from public, anon;
grant execute on function public.get_or_create_direct_conversation(uuid) to authenticated;
grant execute on function public.create_group_conversation(text, uuid[]) to authenticated;
grant execute on function public.invite_conversation_members(uuid, uuid[]) to authenticated;

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;

grant select on public.conversations to authenticated;
grant select on public.conversation_members to authenticated;
grant update (is_pinned, last_read_at) on public.conversation_members to authenticated;
grant select, insert on public.messages to authenticated;

drop policy if exists "Members read their conversations" on public.conversations;
create policy "Members read their conversations"
  on public.conversations for select to authenticated
  using (public.is_conversation_member(id));

drop policy if exists "Members read conversation participants" on public.conversation_members;
create policy "Members read conversation participants"
  on public.conversation_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_conversation_member(conversation_id)
  );

drop policy if exists "Users update their conversation preferences" on public.conversation_members;
create policy "Users update their conversation preferences"
  on public.conversation_members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Members read messages" on public.messages;
create policy "Members read messages"
  on public.messages for select to authenticated
  using (public.is_conversation_member(conversation_id));

drop policy if exists "Members send messages as themselves" on public.messages;
create policy "Members send messages as themselves"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_conversation_member(conversation_id)
  );

drop trigger if exists conversations_set_updated_at on public.conversations;
create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

create or replace function public.touch_conversation_after_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation
  after insert on public.messages
  for each row execute function public.touch_conversation_after_message();

do $$
declare
  table_name text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  foreach table_name in array array['messages', 'conversation_members']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end
$$;
