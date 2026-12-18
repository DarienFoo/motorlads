-- Motorlads migration 0004: the organiser can edit their own ride.
--
-- Same pattern as 0003: riders never write the tables directly (there is no UPDATE policy or grant
-- on rides or ride_spots). This function runs with the owner's rights but only touches a ride whose
-- organiser_id is the caller (auth.uid()), and only while it is open. Everyone else gets "ride not
-- available", the same answer as for a ride that doesn't exist.
--
-- Google's 30-day coordinate rule (see 0003): the start can only move within 14 days of when the
-- ride was CREATED, so a place's coordinates are never kept longer than 21 days.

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
  p_place_id text default null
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
    approx_point = extensions.st_snaptogrid(exact, 0.01)::extensions.geography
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

revoke execute on function
  public.update_ride(uuid, text, public.vehicle_type, timestamptz, text, double precision, double precision, text, text, text, text, text)
  from public, anon;
grant execute on function
  public.update_ride(uuid, text, public.vehicle_type, timestamptz, text, double precision, double precision, text, text, text, text, text)
  to authenticated;

notify pgrst, 'reload schema';
