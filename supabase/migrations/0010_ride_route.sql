-- Motorlads migration 0010: multi-stop ride routes with a host check-in.
--
-- A ride keeps its meet point in ride_spots (stop 0). The host can add up to 6 more stops, in order
-- (regroup points, fuel, the destination), stored in ride_stops. The last stop is the destination.
--
-- Privacy is the same as the meet point (see "Location" in CLAUDE.md):
--  * Exact stop names and points are only returned to the organiser and riders who joined.
--    Anyone else with the link only sees how many stops there are.
--  * Nothing here is about where a person IS. "Arrived" and "Departed" are buttons the host taps,
--    stored as a time on the stop. No position is read or saved.
--  * Google's 30-day rule: stop coordinates live and die with the ride (cascade, purge_old_rides),
--    so they are never older than 21 days. The Google place_id is kept like for the meet point.
--
-- A ride counts as COMPLETED (past rides on profiles, ride counts, later badges) only once the host has
-- checked in at one of its stops. Rides nobody turned up to never enter anyone's history. Before, any
-- public ride counted once its time had passed. Rides hosted before this update have no check-in, so they
-- are not counted unless the host taps Arrived on them (possible until 24 hours after the start).
--
-- Riders never write these tables directly; the functions below check auth.uid().

alter table public.ride_spots
  add column arrived_at timestamptz,
  add column departed_at timestamptz;

create table public.ride_stops (
  ride_id uuid not null references public.rides (id) on delete cascade,
  seq integer not null check (seq between 1 and 6),     -- 0 is the meet point in ride_spots
  stop_point extensions.geography (Point, 4326) not null,
  place_name text not null check (char_length(btrim(place_name)) between 1 and 120),
  place_address text check (place_address is null or char_length(place_address) <= 200),
  place_id text check (place_id is null or char_length(place_id) <= 300),
  arrived_at timestamptz,
  departed_at timestamptz,
  primary key (ride_id, seq)
);

alter table public.ride_stops enable row level security;

-- Same rule as the meet point: the organiser and people who RSVP'd.
create policy "stops visible to organiser and going riders"
  on public.ride_stops for select to authenticated
  using (
    exists (select 1 from public.rides r where r.id = ride_id and r.organiser_id = (select auth.uid()))
    or exists (select 1 from public.rsvps s where s.ride_id = ride_stops.ride_id and s.user_id = (select auth.uid()))
  );

grant select on public.ride_stops to authenticated;

-- ---------------------------------------------------------------------------
-- set_ride_stops: the organiser replaces the extra stops (in order). [] removes them all.
-- Each item: {"lat": 3.1, "lng": 101.6, "name": "Café", "address": "...", "place_id": "..."}
-- Saving stops resets their Arrived/Departed times, so the app only calls this when the route changed.
-- ---------------------------------------------------------------------------
create or replace function public.set_ride_stops(p_id uuid, p_stops jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  item jsonb;
  n integer := 0;
  lat double precision;
  lng double precision;
  stop_name text;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_stops is null or jsonb_typeof(p_stops) <> 'array' then
    raise exception 'invalid stops' using errcode = '22023';
  end if;
  if jsonb_array_length(p_stops) > 6 then
    raise exception 'too many stops' using errcode = '22023';
  end if;

  perform 1 from public.rides where id = p_id and organiser_id = uid and status = 'open' for update;
  if not found then raise exception 'ride not available' using errcode = 'P0002'; end if;

  delete from public.ride_stops where ride_id = p_id;

  for item in select * from jsonb_array_elements(p_stops) loop
    n := n + 1;
    if jsonb_typeof(item) <> 'object'
       or jsonb_typeof(item -> 'lat') <> 'number' or jsonb_typeof(item -> 'lng') <> 'number' then
      raise exception 'invalid stop' using errcode = '22023';
    end if;
    lat := (item ->> 'lat')::double precision;
    lng := (item ->> 'lng')::double precision;
    if lat not between -90 and 90 or lng not between -180 and 180 then
      raise exception 'invalid location' using errcode = '22023';
    end if;
    stop_name := btrim(coalesce(item ->> 'name', ''));
    if char_length(stop_name) not between 1 and 120 then
      raise exception 'invalid stop name' using errcode = '22023';
    end if;
    insert into public.ride_stops (ride_id, seq, stop_point, place_name, place_address, place_id)
    values (
      p_id, n,
      extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography,
      stop_name,
      nullif(btrim(coalesce(item ->> 'address', '')), ''),
      nullif(btrim(coalesce(item ->> 'place_id', '')), '')
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- ride_route: every stop in order, with its Arrived/Departed times.
-- Organiser and joined riders get names and points. Everyone else gets only the stop numbers.
-- ---------------------------------------------------------------------------
create or replace function public.ride_route(p_id uuid)
returns table (
  seq integer,
  place_name text,
  place_address text,
  stop_lat double precision,
  stop_lng double precision,
  arrived_at timestamptz,
  departed_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with see as (
    select (r.organiser_id = auth.uid()
            or exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = auth.uid())) as ok
    from public.rides r
    where r.id = p_id and auth.uid() is not null
  ),
  stops as (
    select 0 as seq, sp.place_name, sp.place_address, sp.meet_point as pt, sp.arrived_at, sp.departed_at
    from public.ride_spots sp where sp.ride_id = p_id
    union all
    select st.seq, st.place_name, st.place_address, st.stop_point, st.arrived_at, st.departed_at
    from public.ride_stops st where st.ride_id = p_id
  )
  select
    s.seq,
    case when see.ok then s.place_name end,
    case when see.ok then s.place_address end,
    case when see.ok then extensions.st_y(s.pt::extensions.geometry) end,
    case when see.ok then extensions.st_x(s.pt::extensions.geometry) end,
    case when see.ok then s.arrived_at end,
    case when see.ok then s.departed_at end
  from stops s cross join see
  order by s.seq;
$$;

-- ---------------------------------------------------------------------------
-- ride_stop_status: the organiser taps Arrived / Departed (or undoes it with Reset) for a stop.
-- Allowed from 3 hours before the start until 24 hours after it, so a stray tap weeks ahead can't mark a
-- ride as under way, and a ride can't be marked as completed long after the fact.
-- ---------------------------------------------------------------------------
create or replace function public.ride_stop_status(p_id uuid, p_seq integer, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  hit integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_action is null or p_action not in ('arrived', 'departed', 'reset') then
    raise exception 'invalid action' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.rides
    where id = p_id and organiser_id = uid and status = 'open'
      and starts_at - interval '3 hours' <= now()
      and starts_at + interval '24 hours' >= now()
  ) then
    raise exception 'ride not available' using errcode = 'P0002';
  end if;

  if p_seq = 0 then
    update public.ride_spots set
      arrived_at  = case p_action when 'reset' then null else coalesce(arrived_at, now()) end,
      departed_at = case p_action when 'departed' then coalesce(departed_at, now()) else null end
    where ride_id = p_id;
  else
    update public.ride_stops set
      arrived_at  = case p_action when 'reset' then null else coalesce(arrived_at, now()) end,
      departed_at = case p_action when 'departed' then coalesce(departed_at, now()) else null end
    where ride_id = p_id and seq = p_seq;
  end if;
  get diagnostics hit = row_count;
  if hit = 0 then raise exception 'stop not found' using errcode = 'P0002'; end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Completed rides: the host checked in at a stop. Only these reach past rides and the counts.
-- ---------------------------------------------------------------------------
create or replace function public.ride_checked_in(p_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.ride_spots sp where sp.ride_id = p_id and sp.arrived_at is not null)
      or exists (select 1 from public.ride_stops st where st.ride_id = p_id and st.arrived_at is not null);
$$;

-- ---------------------------------------------------------------------------
-- Hide single past rides from your profile (the swipe / long-press "Hide" action).
-- A hidden ride stays in your own list (under "Hidden") so you can bring it back; other riders never see it
-- and it isn't counted in the Hosted/Joined totals. The key is the ride's id, or the history row's id for
-- history rows saved before this update, so a hide survives the 7-day purge.
-- ---------------------------------------------------------------------------
alter table public.ride_history add column ride_id uuid;

create table public.hidden_past_rides (
  user_id uuid not null references auth.users (id) on delete cascade,
  ride_key uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, ride_key)
);
alter table public.hidden_past_rides enable row level security;
create policy "hidden rides readable by their owner"
  on public.hidden_past_rides for select to authenticated using (user_id = (select auth.uid()));
grant select on public.hidden_past_rides to authenticated;

-- Same as 0009, but (1) only rides the host checked in at are copied into history before the purge,
-- (2) the ride id is kept so a hide survives, (3) hides for rides that no longer exist are tidied away.
create or replace function public.purge_old_rides() returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.ride_history (user_id, title, vehicle_type, started_at, role, riders, ride_id)
  select
    s.user_id, r.title, r.vehicle_type, r.starts_at,
    case when s.user_id = r.organiser_id then 'hosted' else 'joined' end,
    ((select count(*) from public.rsvps a where a.ride_id = r.id)
     + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer,
    r.id
  from public.rides r
  join public.rsvps s on s.ride_id = r.id
  where r.starts_at < now() - interval '7 days'
    and r.visibility = 'public'
    and r.status = 'open'
    and public.ride_checked_in(r.id);

  delete from public.rides where starts_at < now() - interval '7 days';

  delete from public.hidden_past_rides x
  where not exists (select 1 from public.rides r where r.id = x.ride_key)
    and not exists (select 1 from public.ride_history h where coalesce(h.ride_id, h.id) = x.ride_key);
end;
$$;

-- Everything a rider has done that is over, with a key and whether they hid it. Internal helper.
-- A ride that hasn't been purged yet only shows once the host checked in.
drop function public.public_profile(uuid);
drop function public.profile_past_rides(uuid);
drop function public.past_rides_of(uuid);

create or replace function public.past_rides_of(p_id uuid)
returns table (
  ride_key uuid, title text, vehicle_type public.vehicle_type, started_at timestamptz,
  role text, riders integer, hidden boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.title, r.vehicle_type, r.starts_at,
    case when s.user_id = r.organiser_id then 'hosted' else 'joined' end,
    ((select count(*) from public.rsvps a where a.ride_id = r.id)
     + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer,
    exists (select 1 from public.hidden_past_rides x where x.user_id = p_id and x.ride_key = r.id)
  from public.rides r
  join public.rsvps s on s.ride_id = r.id
  where s.user_id = p_id
    and r.visibility = 'public'
    and r.status = 'open'
    and r.starts_at < now() - interval '2 hours'
    and public.ride_checked_in(r.id)
  union all
  select coalesce(h.ride_id, h.id), h.title, h.vehicle_type, h.started_at, h.role, h.riders,
    exists (select 1 from public.hidden_past_rides x
            where x.user_id = p_id and x.ride_key = coalesce(h.ride_id, h.id))
  from public.ride_history h
  where h.user_id = p_id;
$$;

-- The 20 most recent past rides, for signed-in riders. Others get nothing if the rider hid them all, and
-- never see single hidden rides. The rider sees their own list including hidden ones (flagged).
create or replace function public.profile_past_rides(p_id uuid)
returns table (
  ride_key uuid, title text, vehicle_type public.vehicle_type, started_at timestamptz,
  role text, riders integer, hidden boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select x.ride_key, x.title, x.vehicle_type, x.started_at, x.role, x.riders, x.hidden
  from public.past_rides_of(p_id) x
  where auth.uid() is not null
    and (p_id = auth.uid()
         or (not x.hidden
             and exists (select 1 from public.profiles p where p.id = p_id and p.show_past_rides)))
  order by x.started_at desc
  limit 40;
$$;

-- Hide or bring back one of your own past rides.
create or replace function public.set_past_ride_hidden(p_key uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_key is null or p_hidden is null
     or not exists (select 1 from public.past_rides_of(uid) x where x.ride_key = p_key) then
    raise exception 'ride not found' using errcode = 'P0002';
  end if;
  if p_hidden then
    insert into public.hidden_past_rides (user_id, ride_key) values (uid, p_key) on conflict do nothing;
  else
    delete from public.hidden_past_rides where user_id = uid and ride_key = p_key;
  end if;
end;
$$;

-- The shared profile (works without an account). Hosted/Joined totals leave out hidden rides.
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
      then (select count(*) from public.past_rides_of(p.id) x where x.role = 'hosted' and not x.hidden)::integer end,
    case when p.show_past_rides or p.id = auth.uid()
      then (select count(*) from public.past_rides_of(p.id) x where x.role = 'joined' and not x.hidden)::integer end
  from public.profiles p
  where p.id = p_id;
$$;

revoke execute on function
  public.past_rides_of(uuid),
  public.profile_past_rides(uuid),
  public.public_profile(uuid),
  public.set_past_ride_hidden(uuid, boolean)
  from public, anon, authenticated;
grant execute on function
  public.profile_past_rides(uuid),
  public.set_past_ride_hidden(uuid, boolean)
  to authenticated;
grant execute on function public.public_profile(uuid) to anon, authenticated;

revoke execute on function public.ride_checked_in(uuid) from public, anon, authenticated;

revoke execute on function
  public.set_ride_stops(uuid, jsonb),
  public.ride_route(uuid),
  public.ride_stop_status(uuid, integer, text)
  from public, anon;
grant execute on function
  public.set_ride_stops(uuid, jsonb),
  public.ride_route(uuid),
  public.ride_stop_status(uuid, integer, text)
  to authenticated;

notify pgrst, 'reload schema';
