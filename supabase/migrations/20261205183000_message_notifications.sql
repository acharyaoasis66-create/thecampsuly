alter table public.notifications
  add column if not exists message_id uuid references public.messages(id) on delete cascade;

alter table public.notifications
  drop constraint if exists notifications_notification_type_check;

alter table public.notifications
  add constraint notifications_notification_type_check
  check (notification_type in ('follow', 'like', 'comment', 'reply', 'repost', 'mention', 'message'));

create unique index if not exists notifications_message_unique
  on public.notifications(recipient_id, message_id)
  where message_id is not null and notification_type = 'message';

create or replace function public.notify_conversation_members_of_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (
    recipient_id,
    actor_id,
    notification_type,
    message_id
  )
  select member.user_id, new.sender_id, 'message', new.id
  from public.conversation_members as member
  where member.conversation_id = new.conversation_id
    and member.user_id <> new.sender_id
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists messages_notify_conversation_members on public.messages;
create trigger messages_notify_conversation_members
  after insert on public.messages
  for each row execute function public.notify_conversation_members_of_message();

revoke all on function public.notify_conversation_members_of_message() from public, anon, authenticated;
grant execute on function public.notify_conversation_members_of_message() to authenticated;

create or replace function public.get_unread_message_counts()
returns table (conversation_id uuid, unread_count integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select message.conversation_id, count(*)::integer
  from public.notifications as notification
  join public.messages as message on message.id = notification.message_id
  where notification.recipient_id = (select auth.uid())
    and notification.notification_type = 'message'
    and not notification.is_read
  group by message.conversation_id;
$$;

create or replace function public.mark_conversation_messages_read(p_conversation_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  updated_count integer;
begin
  update public.notifications as notification
  set is_read = true
  where notification.recipient_id = (select auth.uid())
    and notification.notification_type = 'message'
    and not notification.is_read
    and notification.message_id in (
      select message.id
      from public.messages as message
      where message.conversation_id = p_conversation_id
    );
  get diagnostics updated_count = row_count;
  return updated_count;
end;
$$;

revoke all on function public.get_unread_message_counts() from public, anon;
revoke all on function public.mark_conversation_messages_read(uuid) from public, anon;
grant execute on function public.get_unread_message_counts() to authenticated;
grant execute on function public.mark_conversation_messages_read(uuid) to authenticated;
