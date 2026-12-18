-- Motorlads migration 0003: rides, exact meet spots, RSVPs.
--
-- Privacy (see "Location" in CLAUDE.md): we store where rides meet, never where people are.
--  * rides        : everything safe to show in lists and on the map, including an APPROXIMATE point
--                   (the exact point snapped to a ~1 km grid).
--  * ride_spots   : the EXACT meet point. Only the organiser and people who RSVP'd can read it.
--  * rsvps        : who is going.
--
-- Google's terms (Places API, section 15.3) let us keep coordinates that come from Places for
-- at most 30 days, but the place_id may be kept. So rides can only be scheduled up to 14 days
-- ahead and are deleted 7 days after they start (see purge_old_rides): no coordinate here is
-- ever older than 21 days. The place_id is stored for good.
--
-- Riders never write these tables directly. They call the functions below, which check the
-- caller with auth.uid(). PostGIS lives in the "extensions" schema (see 0001).

create type public.organiser_type as enum ('individual', 'business');

create table public.rides (
  id uuid primary key default gen_random_uuid(),
  organiser_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  vehicle_type public.vehicle_type not null,
  starts_at timestamptz not null,                 -- always UTC
  time_zone text not null,                        -- IANA name; shown to riders in this zone
  area_label text check (area_label is null or char_length(area_label) <= 80),
  notes text check (notes is null or char_length(notes) <= 500),
  organiser_type public.organiser_type not null default 'individual',
  status text not null default 'open' check (status in ('open', 'cancelled')),
  approx_point extensions.geography (Point, 4326) not null,
  created_at timestamptz not null default now()
);
create index rides_starts_at_idx on public.rides (starts_at);
create index rides_approx_point_idx on public.rides using gist (approx_point);
create index rides_organiser_idx on public.rides (organiser_id);

create table public.ride_spots (
  ride_id uuid primary key references public.rides (id) on delete cascade,
  meet_point extensions.geography (Point, 4326) not null,
  place_name text not null check (char_length(btrim(place_name)) between 1 and 120),
  place_address text check (place_address is null or char_length(place_address) <= 200),
  place_id text check (place_id is null or char_length(place_id) <= 300)   -- Google place id
);

create table public.rsvps (
  ride_id uuid not null references public.rides (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (ride_id, user_id)
);
create index rsvps_user_idx on public.rsvps (user_id);

alter table public.rides enable row level security;
alter table public.ride_spots enable row level security;
alter table public.rsvps enable row level security;

-- Lists and the map only ever see rides (approximate point, no exact spot).
create policy "rides readable by signed-in users"
  on public.rides for select to authenticated using (true);

-- The exact spot: organiser, or someone who RSVP'd.
create policy "spot visible to organiser and going riders"
  on public.ride_spots for select to authenticated
  using (
    exists (select 1 from public.rides r where r.id = ride_id and r.organiser_id = (select auth.uid()))
    or exists (select 1 from public.rsvps s where s.ride_id = ride_spots.ride_id and s.user_id = (select auth.uid()))
  );

create policy "rsvps visible to the rider and the organiser"
  on public.rsvps for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.rides r where r.id = ride_id and r.organiser_id = (select auth.uid()))
  );

-- Read-only for riders; all writes go through the functions below.
grant select on public.rides, public.ride_spots, public.rsvps to authenticated;

-- ---------------------------------------------------------------------------
-- Functions (security definer: they run with the owner's rights but check auth.uid() themselves)
-- ---------------------------------------------------------------------------

-- Removes rides 7 days after they started (their coordinates go with them). Runs whenever a ride
-- is created. If you enable pg_cron you can also run it daily: select public.purge_old_rides();
create or replace function public.purge_old_rides() returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.rides where starts_at < now() - interval '7 days';
$$;

-- Create a ride. The organiser is the caller and is marked as going.
create or replace function public.create_ride(
  p_title text,
  p_vehicle public.vehicle_type,
  p_starts_at timestamptz,
  p_time_zone text,
  p_lat double precision,
  p_lng double precision,
  p_place_name text,
  p_place_address text default null,
  p_area_label text default null,
  p_notes text default null,
  p_place_id text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  new_id uuid;
  exact extensions.geometry;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid location' using errcode = '22023';
  end if;
  if p_starts_at < now() - interval '5 minutes' or p_starts_at > now() + interval '14 days' then
    raise exception 'invalid start time' using errcode = '22023';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then
    raise exception 'invalid time zone' using errcode = '22023';
  end if;
  -- Simple abuse limit: 10 new rides per rider per day.
  if (select count(*) from public.rides where organiser_id = uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'too many rides today' using errcode = '54000';
  end if;

  perform public.purge_old_rides();
  exact := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326);

  insert into public.rides (organiser_id, title, vehicle_type, starts_at, time_zone, area_label, notes, approx_point)
  values (
    uid, btrim(p_title), p_vehicle, p_starts_at, p_time_zone,
    nullif(btrim(coalesce(p_area_label, '')), ''),
    nullif(btrim(coalesce(p_notes, '')), ''),
    -- ~1 km grid: the approximate area shown to everyone
    extensions.st_snaptogrid(exact, 0.01)::extensions.geography
  )
  returning id into new_id;

  insert into public.ride_spots (ride_id, meet_point, place_name, place_address, place_id)
  values (new_id, exact::extensions.geography, btrim(p_place_name), nullif(btrim(coalesce(p_place_address, '')), ''),
          nullif(btrim(coalesce(p_place_id, '')), ''));

  insert into public.rsvps (ride_id, user_id) values (new_id, uid);
  return new_id;
end;
$$;

-- Rides for Home and the Rides tab. If the rider's position is passed in, distances are
-- worked out for this call only (whole km, to the approximate point) and never saved.
create or replace function public.list_rides(
  p_lat double precision default null,
  p_lng double precision default null
) returns table (
  id uuid,
  title text,
  vehicle_type public.vehicle_type,
  starts_at timestamptz,
  time_zone text,
  area_label text,
  approx_lat double precision,
  approx_lng double precision,
  distance_km integer,
  going integer,
  joined boolean,
  mine boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id, r.title, r.vehicle_type, r.starts_at, r.time_zone, r.area_label,
    extensions.st_y(r.approx_point::extensions.geometry),
    extensions.st_x(r.approx_point::extensions.geometry),
    case when p_lat is null or p_lng is null then null
      else round(extensions.st_distance(
        r.approx_point,
        extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
      ) / 1000)::integer end,
    (select count(*)::integer from public.rsvps s where s.ride_id = r.id),
    exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = auth.uid()),
    r.organiser_id = auth.uid()
  from public.rides r
  where auth.uid() is not null
    and r.status = 'open'
    and r.starts_at > now() - interval '30 minutes'
  order by r.starts_at
  limit 200;
$$;

-- One ride. The exact spot comes back only for the organiser and riders who are going.
create or replace function public.ride_detail(p_id uuid)
returns table (
  id uuid,
  title text,
  vehicle_type public.vehicle_type,
  starts_at timestamptz,
  time_zone text,
  area_label text,
  notes text,
  status text,
  organiser_name text,
  approx_lat double precision,
  approx_lng double precision,
  going integer,
  joined boolean,
  mine boolean,
  place_name text,
  place_address text,
  spot_lat double precision,
  spot_lng double precision
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id, r.title, r.vehicle_type, r.starts_at, r.time_zone, r.area_label, r.notes, r.status,
    coalesce(p.display_name, 'Rider'),
    extensions.st_y(r.approx_point::extensions.geometry),
    extensions.st_x(r.approx_point::extensions.geometry),
    (select count(*)::integer from public.rsvps s where s.ride_id = r.id),
    exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = auth.uid()),
    r.organiser_id = auth.uid(),
    case when see.ok then sp.place_name end,
    case when see.ok then sp.place_address end,
    case when see.ok then extensions.st_y(sp.meet_point::extensions.geometry) end,
    case when see.ok then extensions.st_x(sp.meet_point::extensions.geometry) end
  from public.rides r
  left join public.profiles p on p.id = r.organiser_id
  left join public.ride_spots sp on sp.ride_id = r.id
  cross join lateral (
    select (r.organiser_id = auth.uid()
            or exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = auth.uid())) as ok
  ) see
  where auth.uid() is not null and r.id = p_id;
$$;

create or replace function public.join_ride(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not exists (select 1 from public.rides r where r.id = p_id and r.status = 'open' and r.starts_at > now() - interval '30 minutes') then
    raise exception 'ride not available' using errcode = 'P0002';
  end if;
  insert into public.rsvps (ride_id, user_id) values (p_id, uid) on conflict do nothing;
end;
$$;

-- Leave a ride. The organiser can't leave their own ride; they cancel it instead.
create or replace function public.leave_ride(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  delete from public.rsvps s
  where s.ride_id = p_id and s.user_id = uid
    and not exists (select 1 from public.rides r where r.id = p_id and r.organiser_id = uid);
end;
$$;

create or replace function public.cancel_ride(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  update public.rides set status = 'cancelled' where id = p_id and organiser_id = uid;
end;
$$;

revoke execute on function public.purge_old_rides() from public, anon, authenticated;

-- Signed-in riders only: nothing here is open to guests (share links get their own function later).
revoke execute on function
  public.create_ride(text, public.vehicle_type, timestamptz, text, double precision, double precision, text, text, text, text, text),
  public.list_rides(double precision, double precision),
  public.ride_detail(uuid),
  public.join_ride(uuid),
  public.leave_ride(uuid),
  public.cancel_ride(uuid)
  from public, anon;
grant execute on function
  public.create_ride(text, public.vehicle_type, timestamptz, text, double precision, double precision, text, text, text, text, text),
  public.list_rides(double precision, double precision),
  public.ride_detail(uuid),
  public.join_ride(uuid),
  public.leave_ride(uuid),
  public.cancel_ride(uuid)
  to authenticated;

notify pgrst, 'reload schema';
