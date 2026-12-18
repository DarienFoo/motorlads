-- Motorlads migration 0005: loosen the daily new-ride limit from 10 to 50.
--
-- The limit counts rides CREATED in the last day, not the day they are scheduled for, so a rider who
-- sets up many rides in one sitting (or loads test data) hit it quickly. 50 a day still stops abuse.
-- Same function as 0003 apart from the number; it keeps its existing permissions.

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
  -- Simple abuse limit: 50 new rides per rider per day (generous, so testing isn't blocked).
  if (select count(*) from public.rides where organiser_id = uid and created_at > now() - interval '1 day') >= 50 then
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

notify pgrst, 'reload schema';
