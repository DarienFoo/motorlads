-- Motorlads migration 0007: public and private rides, and the attendance list.
--
-- Public rides (the default) show up in Home, the map, Ride Now and the Rides tab for everyone.
-- Private rides are invite-only: they are never listed for anyone but the organiser and the riders
-- who joined, and everyone else can only reach one through its share link (/r/[id]). The ride id is
-- a random UUID, so the link is the invitation. Guests with the link still see the ride name, time
-- and area (public_ride, 0006) and can still RSVP; the exact spot stays with joined riders.
--
-- Attendance: ride_attendees() returns the first names of everyone going, including guest RSVPs,
-- but only to the organiser and riders who joined (same audience as the exact spot). Everybody else
-- only sees the count. Names only: no ids, no contact details.
--
-- Changing a function's arguments or result columns needs the old version dropped first, so this
-- migration drops and re-creates create_ride, update_ride, list_rides and ride_detail (bodies are the
-- latest versions, 0005/0004/0006, plus the visibility changes) and grants them again.

alter table public.rides
  add column visibility text not null default 'public' check (visibility in ('public', 'private'));

-- Direct reads of rides (riders have SELECT on the table): public rides, or your own.
-- (Joined riders read private rides through the functions below; a policy that looked at rsvps
-- here would loop with the rsvps policy.)
drop policy "rides readable by signed-in users" on public.rides;
create policy "public rides and your own are readable"
  on public.rides for select to authenticated
  using (visibility = 'public' or organiser_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- create_ride / update_ride: now take the visibility
-- ---------------------------------------------------------------------------

drop function public.create_ride(text, public.vehicle_type, timestamptz, text, double precision, double precision, text, text, text, text, text);
drop function public.update_ride(uuid, text, public.vehicle_type, timestamptz, text, double precision, double precision, text, text, text, text, text);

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
  p_place_id text default null,
  p_visibility text default 'public'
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
  if p_visibility is null or p_visibility not in ('public', 'private') then
    raise exception 'invalid visibility' using errcode = '22023';
  end if;
  -- Simple abuse limit: 50 new rides per rider per day (generous, so testing isn't blocked).
  if (select count(*) from public.rides where organiser_id = uid and created_at > now() - interval '1 day') >= 50 then
    raise exception 'too many rides today' using errcode = '54000';
  end if;

  perform public.purge_old_rides();
  exact := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326);

  insert into public.rides (organiser_id, title, vehicle_type, starts_at, time_zone, area_label, notes, approx_point, visibility)
  values (
    uid, btrim(p_title), p_vehicle, p_starts_at, p_time_zone,
    nullif(btrim(coalesce(p_area_label, '')), ''),
    nullif(btrim(coalesce(p_notes, '')), ''),
    -- ~1 km grid: the approximate area shown to everyone
    extensions.st_snaptogrid(exact, 0.01)::extensions.geography,
    p_visibility
  )
  returning id into new_id;

  insert into public.ride_spots (ride_id, meet_point, place_name, place_address, place_id)
  values (new_id, exact::extensions.geography, btrim(p_place_name), nullif(btrim(coalesce(p_place_address, '')), ''),
          nullif(btrim(coalesce(p_place_id, '')), ''));

  insert into public.rsvps (ride_id, user_id) values (new_id, uid);
  return new_id;
end;
$$;

-- p_visibility null keeps the ride as it is.
create or replace function public.update_ride(
  p_id uuid,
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
  p_place_id text default null,
  p_visibility text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r public.rides;
  exact extensions.geometry;
  same_spot boolean;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;

  select * into r from public.rides
  where id = p_id and organiser_id = uid and status = 'open'
  for update;
  if not found then raise exception 'ride not available' using errcode = 'P0002'; end if;

  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid location' using errcode = '22023';
  end if;
  -- Keeping the current start is always fine (even once the ride has begun). A new start must be
  -- upcoming and within 14 days of creation.
  if p_starts_at is distinct from r.starts_at
     and (p_starts_at < now() - interval '5 minutes' or p_starts_at > r.created_at + interval '14 days') then
    raise exception 'invalid start time' using errcode = '22023';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then
    raise exception 'invalid time zone' using errcode = '22023';
  end if;
  if p_visibility is not null and p_visibility not in ('public', 'private') then
    raise exception 'invalid visibility' using errcode = '22023';
  end if;

  exact := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326);

  select extensions.st_dwithin(s.meet_point, exact::extensions.geography, 5) into same_spot
  from public.ride_spots s where s.ride_id = p_id;

  update public.rides set
    title = btrim(p_title),
    vehicle_type = p_vehicle,
    starts_at = p_starts_at,
    time_zone = p_time_zone,
    area_label = nullif(btrim(coalesce(p_area_label, '')), ''),
    notes = nullif(btrim(coalesce(p_notes, '')), ''),
    approx_point = extensions.st_snaptogrid(exact, 0.01)::extensions.geography,
    visibility = coalesce(p_visibility, visibility)
  where id = p_id;

  update public.ride_spots set
    meet_point = exact::extensions.geography,
    place_name = btrim(p_place_name),
    place_address = nullif(btrim(coalesce(p_place_address, '')), ''),
    -- A spot that didn't move keeps its Google place id even if the form didn't send it.
    place_id = case when coalesce(same_spot, false)
                 then coalesce(nullif(btrim(coalesce(p_place_id, '')), ''), place_id)
                 else nullif(btrim(coalesce(p_place_id, '')), '') end
  where ride_id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- list_rides: public rides, plus private ones you organise or joined. Never anyone else's private ride.
-- ---------------------------------------------------------------------------

drop function public.list_rides(double precision, double precision);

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
  mine boolean,
  visibility text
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
    ((select count(*) from public.rsvps s where s.ride_id = r.id) + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer,
    exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = auth.uid()),
    r.organiser_id = auth.uid(),
    r.visibility
  from public.rides r
  where auth.uid() is not null
    and r.status = 'open'
    and r.starts_at > now() - interval '30 minutes'
    and (
      r.visibility = 'public'
      or r.organiser_id = auth.uid()
      or exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = auth.uid())
    )
  order by r.starts_at
  limit 200;
$$;

-- ---------------------------------------------------------------------------
-- ride_detail: unchanged apart from the visibility column. A private ride opens for anyone who has
-- its link (the id is the invitation); the exact spot still only goes to the organiser and joined riders.
-- ---------------------------------------------------------------------------

drop function public.ride_detail(uuid);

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
  spot_lng double precision,
  visibility text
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
    ((select count(*) from public.rsvps s where s.ride_id = r.id) + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer,
    exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = auth.uid()),
    r.organiser_id = auth.uid(),
    case when see.ok then sp.place_name end,
    case when see.ok then sp.place_address end,
    case when see.ok then extensions.st_y(sp.meet_point::extensions.geometry) end,
    case when see.ok then extensions.st_x(sp.meet_point::extensions.geometry) end,
    r.visibility
  from public.rides r
  left join public.profiles p on p.id = r.organiser_id
  left join public.ride_spots sp on sp.ride_id = r.id
  cross join lateral (
    select (r.organiser_id = auth.uid()
            or exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = auth.uid())) as ok
  ) see
  where auth.uid() is not null and r.id = p_id;
$$;

-- ---------------------------------------------------------------------------
-- ride_attendees: who is going. Only for the organiser and riders who joined; empty for anyone else.
-- Riders come first-name only (profiles.display_name); guests are the names they typed. Organiser first.
-- ---------------------------------------------------------------------------

create or replace function public.ride_attendees(p_id uuid)
returns table (name text, kind text, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with allowed as (
    select r.id, r.organiser_id
    from public.rides r
    where r.id = p_id
      and auth.uid() is not null
      and (
        r.organiser_id = auth.uid()
        or exists (select 1 from public.rsvps m where m.ride_id = r.id and m.user_id = auth.uid())
      )
  ),
  everyone as (
    select
      coalesce(p.display_name, 'Rider') as name,
      case when s.user_id = a.organiser_id then 'organiser' else 'rider' end as kind,
      (s.user_id = auth.uid()) as is_me,
      s.created_at as at
    from allowed a
    join public.rsvps s on s.ride_id = a.id
    left join public.profiles p on p.id = s.user_id
    union all
    select g.name, 'guest', false, g.created_at
    from allowed a
    join public.guest_rsvps g on g.ride_id = a.id
  )
  select e.name, e.kind, e.is_me
  from everyone e
  order by (e.kind = 'organiser') desc, e.at;
$$;

-- ---------------------------------------------------------------------------
-- Permissions (dropped functions lose theirs, so grant again). Signed-in riders only.
-- ---------------------------------------------------------------------------

revoke execute on function
  public.create_ride(text, public.vehicle_type, timestamptz, text, double precision, double precision, text, text, text, text, text, text),
  public.update_ride(uuid, text, public.vehicle_type, timestamptz, text, double precision, double precision, text, text, text, text, text, text),
  public.list_rides(double precision, double precision),
  public.ride_detail(uuid),
  public.ride_attendees(uuid)
  from public, anon;
grant execute on function
  public.create_ride(text, public.vehicle_type, timestamptz, text, double precision, double precision, text, text, text, text, text, text),
  public.update_ride(uuid, text, public.vehicle_type, timestamptz, text, double precision, double precision, text, text, text, text, text, text),
  public.list_rides(double precision, double precision),
  public.ride_detail(uuid),
  public.ride_attendees(uuid)
  to authenticated;

notify pgrst, 'reload schema';
