create extension if not exists pgcrypto;

create table if not exists public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  email_domains text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[A-Za-z0-9_]{3,24}$'),
  full_name text not null check (char_length(full_name) between 1 and 80),
  institution_id uuid references public.institutions(id) on delete set null,
  institution_name text check (institution_name is null or char_length(institution_name) <= 120),
  course text check (course is null or char_length(course) <= 120),
  graduation_year integer check (graduation_year is null or graduation_year between 2020 and 2040),
  bio text check (bio is null or char_length(bio) <= 240),
  avatar_url text,
  cover_url text,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_institution_id_idx on public.profiles(institution_id);
create index if not exists profiles_course_idx on public.profiles(course);

create table if not exists public.student_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  institution_id uuid references public.institutions(id) on delete set null,
  method text not null check (method in ('institution_email', 'manual_review')),
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists student_verifications_institution_id_idx
  on public.student_verifications(institution_id);

create table if not exists public.app_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'moderator')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'active' check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

create index if not exists follows_followed_id_idx on public.follows(followed_id);

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.app_roles
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

alter table public.institutions enable row level security;
alter table public.profiles enable row level security;
alter table public.student_verifications enable row level security;
alter table public.app_roles enable row level security;
alter table public.follows enable row level security;

drop policy if exists "Signed-in users can read institutions" on public.institutions;
drop policy if exists "Admins manage institutions" on public.institutions;
drop policy if exists "Admins create institutions" on public.institutions;
drop policy if exists "Admins update institutions" on public.institutions;
drop policy if exists "Admins delete institutions" on public.institutions;
drop policy if exists "Users read public or permitted profiles" on public.profiles;
drop policy if exists "Users create their own profile" on public.profiles;
drop policy if exists "Users update their own profile" on public.profiles;
drop policy if exists "Users and admins read verification status" on public.student_verifications;
drop policy if exists "Users submit their own verification request" on public.student_verifications;
drop policy if exists "Admins review verification requests" on public.student_verifications;
drop policy if exists "Admins read platform roles" on public.app_roles;
drop policy if exists "Users read their own platform roles" on public.app_roles;
drop policy if exists "Users read follows involving themselves" on public.follows;
drop policy if exists "Users follow from their own account" on public.follows;
drop policy if exists "Users unfollow from their own account" on public.follows;
drop policy if exists "Profile owners accept follow requests" on public.follows;

create policy "Signed-in users can read institutions"
  on public.institutions for select to authenticated using (true);

create policy "Admins create institutions"
  on public.institutions for insert to authenticated
  with check ((select public.is_platform_admin()));

create policy "Admins update institutions"
  on public.institutions for update to authenticated
  using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));

create policy "Admins delete institutions"
  on public.institutions for delete to authenticated
  using ((select public.is_platform_admin()));

create policy "Users read public or permitted profiles"
  on public.profiles for select to authenticated
  using (
    is_public
    or id = (select auth.uid())
    or exists (
      select 1 from public.follows
      where follower_id = (select auth.uid())
        and followed_id = profiles.id
        and status = 'active'
    )
    or (select public.is_platform_admin())
  );

create policy "Users create their own profile"
  on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));

create policy "Users update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Users and admins read verification status"
  on public.student_verifications for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_platform_admin()));

create policy "Users submit their own verification request"
  on public.student_verifications for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');

create policy "Admins review verification requests"
  on public.student_verifications for update to authenticated
  using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));

create policy "Users read their own platform roles"
  on public.app_roles for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users read follows involving themselves"
  on public.follows for select to authenticated
  using (follower_id = (select auth.uid()) or followed_id = (select auth.uid()));

create policy "Users follow from their own account"
  on public.follows for insert to authenticated
  with check (
    follower_id = (select auth.uid())
    and (
      status = 'pending'
      or (
        status = 'active'
        and exists (
          select 1 from public.profiles
          where id = followed_id and is_public
        )
      )
    )
  );

create policy "Users unfollow from their own account"
  on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()));

create policy "Profile owners accept follow requests"
  on public.follows for update to authenticated
  using (followed_id = (select auth.uid()) and status = 'pending')
  with check (followed_id = (select auth.uid()) and status = 'active');

grant select, insert, update, delete on public.institutions to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert on public.student_verifications to authenticated;
grant update on public.student_verifications to authenticated;
grant select on public.app_roles to authenticated;
grant select, insert, delete on public.follows to authenticated;
grant update (status) on public.follows to authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();
