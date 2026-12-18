-- Motorlads migration 0006: share links, guest RSVP and public profiles.
--
-- Guests (no account) get exactly three doors, all security definer functions that return only what
-- is safe to show on a public page. They never read a table directly:
--  * public_ride(id)      title, vehicle, time, area, organiser's first name, how many are going.
--                         NEVER the exact meet point or the notes (those stay for signed-in riders).
--  * guest_rsvp(id,name)  a name-only RSVP, rate-limited (see below).
--  * public_profile(id)   a rider's first name and what they ride, for a shared profile link.
--
-- Guest RSVP limits: names are 1-40 characters; at most 100 guests per ride, 10 per minute per ride,
-- and 5 per hour per network address. The address is kept only as an md5 hash, only to count
-- those attempts; it is deleted with the ride (rides are purged 7 days after they start).
-- The ride's organiser can read the guest names of their own rides.

create table public.guest_rsvps (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  ip_hash text,
  created_at timestamptz not null default now()
);
create index guest_rsvps_ride_idx on public.guest_rsvps (ride_id, created_at);
create index guest_rsvps_ip_idx on public.guest_rsvps (ip_hash, created_at);

alter table public.guest_rsvps enable row level security;

create policy "organiser reads guest names"
  on public.guest_rsvps for select to authenticated
  using (exists (select 1 from public.rides r where r.id = ride_id and r.organiser_id = (select auth.uid())));

-- Read-only for the organiser; writes only through guest_rsvp(). Guests get no table grant at all.
grant select on public.guest_rsvps to authenticated;

-- Going counts now include guests (same functions as 0003, only the count changed).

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
    ((select count(*) from public.rsvps s where s.ride_id = r.id) + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer,
    exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = auth.uid()),
    r.organiser_id = auth.uid()
  from public.rides r
  where auth.uid() is not null
    and r.status = 'open'
    and r.starts_at > now() - interval '30 minutes'
  order by r.starts_at
  limit 200;
$$;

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
    ((select count(*) from public.rsvps s where s.ride_id = r.id) + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer,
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

create or replace function public.public_ride(p_id uuid)
returns table (
  id uuid,
  title text,
  vehicle_type public.vehicle_type,
  starts_at timestamptz,
  time_zone text,
  area_label text,
  status text,
  organiser_name text,
  going integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id, r.title, r.vehicle_type, r.starts_at, r.time_zone, r.area_label, r.status,
    coalesce(p.display_name, 'Rider'),
    ((select count(*) from public.rsvps s where s.ride_id = r.id)
      + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer
  from public.rides r
  left join public.profiles p on p.id = r.organiser_id
  where r.id = p_id;
$$;

create or replace function public.guest_rsvp(p_ride_id uuid, p_name text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  nm text := btrim(coalesce(p_name, ''));
  ip text := nullif(btrim(split_part(
    coalesce((nullif(current_setting('request.headers', true), '')::json) ->> 'x-forwarded-for', ''), ',', 1)), '');
  h text;
begin
  h := case when ip is null then null else md5(ip || ':motorlads') end;
  if char_length(nm) < 1 or char_length(nm) > 40 then
    raise exception 'invalid name' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.rides r
    where r.id = p_ride_id and r.status = 'open' and r.starts_at > now() - interval '30 minutes'
  ) then
    raise exception 'ride not available' using errcode = 'P0002';
  end if;
  -- Same person tapping twice: nothing to do.
  if h is not null and exists (
    select 1 from public.guest_rsvps g where g.ride_id = p_ride_id and g.ip_hash = h and lower(g.name) = lower(nm)
  ) then
    return;
  end if;
  if (select count(*) from public.guest_rsvps g where g.ride_id = p_ride_id) >= 100
     or (select count(*) from public.guest_rsvps g where g.ride_id = p_ride_id and g.created_at > now() - interval '1 minute') >= 10
     or (h is not null and (select count(*) from public.guest_rsvps g where g.ip_hash = h and g.created_at > now() - interval '1 hour') >= 5) then
    raise exception 'too many guest RSVPs' using errcode = '54000';
  end if;
  insert into public.guest_rsvps (ride_id, name, ip_hash) values (p_ride_id, nm, h);
end;
$$;

create or replace function public.public_profile(p_id uuid)
returns table (display_name text, vehicle_type public.vehicle_type)
language sql
stable
security definer
set search_path = ''
as $$
  select p.display_name, p.vehicle_type from public.profiles p where p.id = p_id;
$$;

-- Guests may call only these three; everything else stays signed-in only.
revoke execute on function
  public.public_ride(uuid),
  public.guest_rsvp(uuid, text),
  public.public_profile(uuid)
  from public;
grant execute on function
  public.public_ride(uuid),
  public.guest_rsvp(uuid, text),
  public.public_profile(uuid)
  to anon, authenticated;

notify pgrst, 'reload schema';
