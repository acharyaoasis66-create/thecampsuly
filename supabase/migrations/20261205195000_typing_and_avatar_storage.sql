insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'campusly-avatars',
  'campusly-avatars',
  true,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Students upload their own profile photos" on storage.objects;
create policy "Students upload their own profile photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'campusly-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[2] = 'profile'
  );

drop policy if exists "Students remove their own profile photos" on storage.objects;
create policy "Students remove their own profile photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'campusly-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[2] = 'profile'
  );

drop policy if exists "Conversation members can receive typing signals" on realtime.messages;
create policy "Conversation members can receive typing signals"
  on realtime.messages for select to authenticated
  using (
    case
      when realtime.topic() ~ '^messages:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then public.is_conversation_member(substring(realtime.topic() from 10)::uuid)
      else false
    end
  );

drop policy if exists "Conversation members can send typing signals" on realtime.messages;
create policy "Conversation members can send typing signals"
  on realtime.messages for insert to authenticated
  with check (
    case
      when realtime.topic() ~ '^messages:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then public.is_conversation_member(substring(realtime.topic() from 10)::uuid)
      else false
    end
  );
