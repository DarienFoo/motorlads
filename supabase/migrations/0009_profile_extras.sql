-- Motorlads migration 0009: richer profiles. Past rides, a cover colour, riding-style tags and a main ride.
--
-- Past rides: rides are deleted 7 days after they start (Google's 30-day rule for place coordinates, see
-- 0003), so a rider's history needs its own small table. ride_history keeps ONLY the ride's name, date,
-- vehicle type, the rider's role (hosted or joined) and how many were going. No place, no coordinates, no
-- address: nothing from Google and no location history. purge_old_rides() writes these rows just before it
-- deletes a ride, and only for public rides that weren't cancelled (private rides never enter anyone's history).
-- Rides that have started but aren't purged yet are read straight from rides, so a profile never has a gap.
--
-- Profile choices (all set through update_profile()):
--  * cover: orange | charcoal | offwhite (the brand colours)
--  * style_tags: up to 5 of a fixed list, so the app can show them in any language later
--  * main ride: one garage vehicle can be starred
--  * show_past_rides / show_garage: the rider can hide either section from everyone else
--
-- Who sees what: public_profile() (works without an account) returns the above plus the hosted/joined counts;
-- profile_past_rides() is for signed-in riders and returns nothing for a rider who hid their past rides
-- (they always see their own).

alter table public.profiles
  add column cover text not null default 'orange' check (cover in ('orange', 'charcoal', 'offwhite')),
  add column style_tags text[] not null default '{}'
    check (cardinality(style_tags) <= 5 and style_tags <@ array[
      'weekend-cruiser', 'early-starts', 'twisties', 'coffee-stops', 'touring', 'track-days',
      'off-road', 'night-rides', 'beginner-friendly', 'scooters', 'classics']::text[]),
  add column show_past_rides boolean not null default true,
  add column show_garage boolean not null default true;

alter table public.garage_vehicles add column is_main boolean not null default false;
create unique index garage_vehicles_one_main on public.garage_vehicles (user_id) where is_main;

create table public.ride_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  vehicle_type public.vehicle_type not null,
  started_at timestamptz not null,
  role text not null check (role in ('hosted', 'joined')),
  riders integer not null default 1 check (riders >= 0)
);
create index ride_history_user_idx on public.ride_history (user_id, started_at desc);

alter table public.ride_history enable row level security;
-- A rider can read their own rows directly; everyone else goes through profile_past_rides().
-- Rows are only ever written by purge_old_rides().
create policy "history readable by its owner"
  on public.ride_history for select to authenticated using (user_id = (select auth.uid()));
grant select on public.ride_history to authenticated;

-- Same job as before (delete rides 7 days after they started), but first copy each public ride into the
-- history of everyone who was going.
create or replace function public.purge_old_rides() returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.ride_history (user_id, title, vehicle_type, started_at, role, riders)
  select
    s.user_id, r.title, r.vehicle_type, r.starts_at,
    case when s.user_id = r.organiser_id then 'hosted' else 'joined' end,
    ((select count(*) from public.rsvps a where a.ride_id = r.id)
     + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer
  from public.rides r
  join public.rsvps s on s.ride_id = r.id
  where r.starts_at < now() - interval '7 days'
    and r.visibility = 'public'
    and r.status = 'open';

  delete from public.rides where starts_at < now() - interval '7 days';
end;
$$;

-- Everything a rider has done that is over: rides that already started (not purged yet) plus saved history.
-- Internal helper for the two functions below; nobody can call it directly.
create or replace function public.past_rides_of(p_id uuid)
returns table (title text, vehicle_type public.vehicle_type, started_at timestamptz, role text, riders integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.title, r.vehicle_type, r.starts_at,
    case when s.user_id = r.organiser_id then 'hosted' else 'joined' end,
    ((select count(*) from public.rsvps a where a.ride_id = r.id)
     + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer
  from public.rides r
  join public.rsvps s on s.ride_id = r.id
  where s.user_id = p_id
    and r.visibility = 'public'
    and r.status = 'open'
    and r.starts_at < now() - interval '2 hours'
  union all
  select h.title, h.vehicle_type, h.started_at, h.role, h.riders
  from public.ride_history h
  where h.user_id = p_id;
$$;

-- The 20 most recent past rides, for signed-in riders. Empty if the rider hid them (they always see their own).
create or replace function public.profile_past_rides(p_id uuid)
returns table (title text, vehicle_type public.vehicle_type, started_at timestamptz, role text, riders integer)
language sql
stable
security definer
set search_path = ''
as $$
  select x.title, x.vehicle_type, x.started_at, x.role, x.riders
  from public.past_rides_of(p_id) x
  where auth.uid() is not null
    and exists (select 1 from public.profiles p where p.id = p_id and (p.show_past_rides or p.id = auth.uid()))
  order by x.started_at desc
  limit 20;
$$;

-- update_profile takes the new fields too. p_garage items may carry "main": true (at most one).
drop function public.update_profile(text, text, public.vehicle_type, jsonb);

create or replace function public.update_profile(
  p_name text,
  p_bio text,
  p_vehicle public.vehicle_type,
  p_garage jsonb,
  p_cover text,
  p_tags text[],
  p_show_past boolean,
  p_show_garage boolean
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v record;
  mains integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 40 then
    raise exception 'invalid name' using errcode = '22023';
  end if;
  if char_length(coalesce(p_bio, '')) > 300 then
    raise exception 'bio too long' using errcode = '22023';
  end if;
  if p_garage is null or jsonb_typeof(p_garage) <> 'array' or jsonb_array_length(p_garage) > 6 then
    raise exception 'invalid garage' using errcode = '22023';
  end if;
  select count(*) into mains from jsonb_array_elements(p_garage) e where (e ->> 'main') = 'true';
  if mains > 1 then raise exception 'only one main ride' using errcode = '22023'; end if;

  -- cover and tags are validated by the table's check constraints (a bad value raises 23514)
  update public.profiles set
    display_name = btrim(p_name),
    bio = nullif(btrim(coalesce(p_bio, '')), ''),
    vehicle_type = coalesce(p_vehicle, vehicle_type),
    cover = coalesce(p_cover, cover),
    style_tags = coalesce(p_tags, '{}'),
    show_past_rides = coalesce(p_show_past, show_past_rides),
    show_garage = coalesce(p_show_garage, show_garage)
  where id = uid;
  if not found then raise exception 'profile not found' using errcode = 'P0002'; end if;

  delete from public.garage_vehicles where user_id = uid;
  for v in select * from jsonb_to_recordset(p_garage) as x(kind text, brand text, model text, main boolean) loop
    insert into public.garage_vehicles (user_id, kind, brand, model, is_main)
    values (uid, v.kind, btrim(v.brand), nullif(btrim(coalesce(v.model, '')), ''), coalesce(v.main, false));
  end loop;
end;
$$;

-- The shared profile (works without an account), now with the extras.
drop function public.public_profile(uuid);

create or replace function public.public_profile(p_id uuid)
returns table (
  display_name text,
  vehicle_type public.vehicle_type,
  bio text,
  member_since timestamptz,
  avatar_path text,
  garage jsonb,
  cover text,
  style_tags text[],
  show_past_rides boolean,
  show_garage boolean,
  rides_hosted integer,
  rides_joined integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.display_name, p.vehicle_type, p.bio, p.created_at, p.avatar_path,
    case when p.show_garage or p.id = auth.uid() then
      coalesce(
        (select jsonb_agg(jsonb_build_object('kind', g.kind, 'brand', g.brand, 'model', g.model, 'main', g.is_main)
                          order by g.created_at)
         from public.garage_vehicles g where g.user_id = p.id),
        '[]'::jsonb)
      else '[]'::jsonb end,
    p.cover, p.style_tags, p.show_past_rides, p.show_garage,
    case when p.show_past_rides or p.id = auth.uid()
      then (select count(*) from public.past_rides_of(p.id) x where x.role = 'hosted')::integer end,
    case when p.show_past_rides or p.id = auth.uid()
      then (select count(*) from public.past_rides_of(p.id) x where x.role = 'joined')::integer end
  from public.profiles p
  where p.id = p_id;
$$;

revoke execute on function
  public.purge_old_rides(),
  public.past_rides_of(uuid),
  public.profile_past_rides(uuid),
  public.update_profile(text, text, public.vehicle_type, jsonb, text, text[], boolean, boolean),
  public.public_profile(uuid)
  from public, anon, authenticated;
grant execute on function
  public.profile_past_rides(uuid),
  public.update_profile(text, text, public.vehicle_type, jsonb, text, text[], boolean, boolean)
  to authenticated;
-- Guests may read a shared profile.
grant execute on function public.public_profile(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
