-- Motorlads migration 0001: PostGIS + profiles
-- Privacy: profiles hold no location of any kind (see "Location" in CLAUDE.md).

-- Supabase recommends keeping extensions out of the public schema.
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;

-- 'both' is also reused by rides (bike rides, car rides, or open to both).
create type public.vehicle_type as enum ('bike', 'car', 'both');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Rider'
    check (char_length(btrim(display_name)) between 1 and 40),
  vehicle_type public.vehicle_type,          -- null until the user picks one
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Signed-in users can see everyone's display_name / vehicle_type.
-- Guests (anon) get no direct access; share pages read the organiser's name
-- through security definer functions such as public_ride().
create policy "profiles readable by signed-in users"
  on public.profiles for select
  to authenticated
  using (true);

create policy "users insert own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

create policy "users update own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- No delete policy on purpose: deleting only the profile would leave the login
-- behind. Delete account = a server route calling auth.admin.deleteUser with the
-- service role key; the profile (and everything else) cascades from auth.users.

-- Auto-create a profile on signup, using the first name only.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  first_name text;
begin
  first_name := left(btrim(split_part(btrim(coalesce(
    new.raw_user_meta_data ->> 'given_name',
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    '')), ' ', 1)), 40);

  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(first_name, ''), 'Rider'));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
