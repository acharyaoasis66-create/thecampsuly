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
