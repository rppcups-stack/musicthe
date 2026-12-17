create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  display_name text not null default 'Listener',
  role text not null default 'listener' check (role in ('listener', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.catalog_tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text not null,
  album text not null default 'Single',
  language text not null default 'Unknown',
  genre text not null default 'Other',
  cover_url text,
  audio_url text not null,
  license_url text not null,
  duration_seconds integer not null check (duration_seconds > 0),
  active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.profiles (id, email, display_name)
select
  id,
  coalesce(email, ''),
  coalesce(raw_user_meta_data ->> 'display_name', 'Listener')
from auth.users
on conflict (id) do update set email = excluded.email;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'display_name', 'Listener')
  )
  on conflict (id) do update
  set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.user_data enable row level security;
alter table public.catalog_tracks enable row level security;

drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Users update own display name" on public.profiles;
create policy "Users update own display name"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()))
  with check (
    (id = (select auth.uid()) and role = 'listener')
    or (select public.is_admin())
  );

drop policy if exists "Users read own library data" on public.user_data;
create policy "Users read own library data"
  on public.user_data for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Users write own library data" on public.user_data;
create policy "Users write own library data"
  on public.user_data for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users update own library data" on public.user_data;
create policy "Users update own library data"
  on public.user_data for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users delete own library data" on public.user_data;
create policy "Users delete own library data"
  on public.user_data for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Public read active catalog tracks" on public.catalog_tracks;
create policy "Public read active catalog tracks"
  on public.catalog_tracks for select to anon, authenticated
  using (active or (select public.is_admin()));

drop policy if exists "Admins manage catalog tracks" on public.catalog_tracks;
create policy "Admins manage catalog tracks"
  on public.catalog_tracks for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.user_data to authenticated;
grant select on public.catalog_tracks to anon, authenticated;
grant insert, update, delete on public.catalog_tracks to authenticated;

-- After signing up the designated administrator, promote that profile from the SQL editor:
-- update public.profiles set role = 'admin' where email = 'admin@example.com';
