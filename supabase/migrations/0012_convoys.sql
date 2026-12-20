-- Motorlads migration 0012: Convoys (rider groups).
--
--  * A Convoy has an owner, optional admins and members. Joining is by invite link only (/c/<id>): the id is the
--    invitation, like a private ride. Nothing lists Convoys publicly.
--  * Owner and admins can edit it and remove riders (a removed rider can't rejoin with the link). Only the owner
--    makes admins, and only the owner deletes the Convoy.
--  * A ride can belong to a Convoy (rides.convoy_id). Convoy rides are private rides that only Convoy members can
--    see, open, join and list. They never reach share-link previews (public_ride) or guest RSVP.
--  * Guests (not signed in) can see only a name, a short description, the rider count and the owner's first name,
--    through public_convoy().
--
-- Everything is written through the functions below (they check auth.uid()). Account deletion cascades: a rider's
-- memberships go with them, and a Convoy they own is deleted (with its rides).

create table public.convoys (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  description text check (description is null or char_length(description) <= 300),
  vehicle_type public.vehicle_type not null default 'both',
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index convoys_owner_idx on public.convoys (owner_id);

create table public.convoy_members (
  convoy_id uuid not null references public.convoys (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (convoy_id, user_id)
);
create index convoy_members_user_idx on public.convoy_members (user_id);
-- One owner per Convoy.
create unique index convoy_members_one_owner on public.convoy_members (convoy_id) where role = 'owner';

-- Riders removed from a Convoy by its owner or an admin. Used only by the functions below.
create table public.convoy_bans (
  convoy_id uuid not null references public.convoys (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (convoy_id, user_id)
);

alter table public.rides add column convoy_id uuid references public.convoys (id) on delete cascade;
create index rides_convoy_idx on public.rides (convoy_id) where convoy_id is not null;

alter table public.convoys enable row level security;
alter table public.convoy_members enable row level security;
alter table public.convoy_bans enable row level security; -- no policy, no grant: only the functions below touch it

-- Is the signed-in rider a member of this Convoy? (Used by the policies below and by the ride functions.)
create or replace function public.is_convoy_member(cid uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (select 1 from public.convoy_members m where m.convoy_id = cid and m.user_id = auth.uid());
$$;

-- The signed-in rider's role in a Convoy (null when not a member). Internal.
create or replace function public.my_convoy_role(cid uuid) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.convoy_members m where m.convoy_id = cid and m.user_id = auth.uid();
$$;

create policy "members read their convoys" on public.convoys for select to authenticated
  using (public.is_convoy_member(id));
create policy "members read the member list" on public.convoy_members for select to authenticated
  using (public.is_convoy_member(convoy_id));

grant select on public.convoys, public.convoy_members to authenticated;

-- ---------------------------------------------------------------------------
-- Create, edit, delete
-- ---------------------------------------------------------------------------
create or replace function public.create_convoy(
  p_name text, p_description text default null, p_vehicle public.vehicle_type default 'both'
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  new_id uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 60 then
    raise exception 'invalid name' using errcode = '22023';
  end if;
  if char_length(coalesce(p_description, '')) > 300 then
    raise exception 'description too long' using errcode = '22023';
  end if;
  -- Simple limits: 5 Convoys owned and 30 joined per rider.
  if (select count(*) from public.convoys where owner_id = uid) >= 5 then
    raise exception 'too many convoys' using errcode = '54000';
  end if;
  if (select count(*) from public.convoy_members where user_id = uid) >= 30 then
    raise exception 'too many convoys' using errcode = '54000';
  end if;
  insert into public.convoys (name, description, vehicle_type, owner_id)
  values (btrim(p_name), nullif(btrim(coalesce(p_description, '')), ''), coalesce(p_vehicle, 'both'), uid)
  returning id into new_id;
  insert into public.convoy_members (convoy_id, user_id, role) values (new_id, uid, 'owner');
  return new_id;
end;
$$;

create or replace function public.update_convoy(
  p_id uuid, p_name text, p_description text default null, p_vehicle public.vehicle_type default 'both'
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if coalesce(public.my_convoy_role(p_id), '') not in ('owner', 'admin') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 60 then
    raise exception 'invalid name' using errcode = '22023';
  end if;
  if char_length(coalesce(p_description, '')) > 300 then
    raise exception 'description too long' using errcode = '22023';
  end if;
  update public.convoys set
    name = btrim(p_name),
    description = nullif(btrim(coalesce(p_description, '')), ''),
    vehicle_type = coalesce(p_vehicle, vehicle_type)
  where id = p_id;
end;
$$;

-- Deletes the Convoy, its member list and its rides.
create or replace function public.delete_convoy(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  delete from public.convoys where id = p_id and owner_id = uid;
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Joining, leaving, managing riders
-- ---------------------------------------------------------------------------
-- Used when a rider leaves or is removed: their place in the Convoy's rides goes with it.
create or replace function public.convoy_cleanup(p_id uuid, p_user uuid) returns void
language sql
security definer
set search_path = ''
as $$
  update public.rides set status = 'cancelled'
  where convoy_id = p_id and organiser_id = p_user and status = 'open';
  delete from public.rsvps s
  using public.rides r
  where s.ride_id = r.id and r.convoy_id = p_id and s.user_id = p_user;
$$;

create or replace function public.join_convoy(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  c public.convoys;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from public.convoys where id = p_id;
  if not found
     or exists (select 1 from public.convoy_bans b where b.convoy_id = p_id and b.user_id = uid)
     or public.is_blocked_pair(uid, c.owner_id) then
    raise exception 'convoy not available' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.convoy_members m where m.convoy_id = p_id and m.user_id = uid) then return; end if;
  if (select count(*) from public.convoy_members where convoy_id = p_id) >= 200 then
    raise exception 'convoy full' using errcode = '54000';
  end if;
  if (select count(*) from public.convoy_members where user_id = uid) >= 30 then
    raise exception 'too many convoys' using errcode = '54000';
  end if;
  insert into public.convoy_members (convoy_id, user_id, role) values (p_id, uid, 'member') on conflict do nothing;
end;
$$;

-- Owners can't leave: they delete the Convoy instead.
create or replace function public.leave_convoy(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  delete from public.convoy_members where convoy_id = p_id and user_id = uid and role <> 'owner';
  if found then perform public.convoy_cleanup(p_id, uid); end if;
end;
$$;

-- The owner can remove anyone; an admin can remove members. The rider can't rejoin with the link.
create or replace function public.remove_convoy_member(p_id uuid, p_user uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  mine text;
  theirs text;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  mine := public.my_convoy_role(p_id);
  select m.role into theirs from public.convoy_members m where m.convoy_id = p_id and m.user_id = p_user;
  if p_user = uid or theirs is null or mine is null
     or not (mine = 'owner' or (mine = 'admin' and theirs = 'member')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.convoy_members where convoy_id = p_id and user_id = p_user;
  insert into public.convoy_bans (convoy_id, user_id) values (p_id, p_user) on conflict do nothing;
  perform public.convoy_cleanup(p_id, p_user);
end;
$$;

-- Owner only: make a member an admin, or an admin a member again.
create or replace function public.set_convoy_role(p_id uuid, p_user uuid, p_role text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_role is null or p_role not in ('admin', 'member') then
    raise exception 'invalid role' using errcode = '22023';
  end if;
  if public.my_convoy_role(p_id) is distinct from 'owner' or p_user = uid then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.convoy_members set role = p_role
  where convoy_id = p_id and user_id = p_user and role <> 'owner';
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------
-- Convoys you are in, with the next-up count.
create or replace function public.my_convoys()
returns table (id uuid, name text, vehicle_type public.vehicle_type, members integer, role text, upcoming_rides integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id, c.name, c.vehicle_type,
    (select count(*) from public.convoy_members x where x.convoy_id = c.id)::integer,
    m.role,
    (select count(*) from public.rides r
      where r.convoy_id = c.id and r.status = 'open' and r.starts_at > now() - interval '30 minutes')::integer
  from public.convoy_members m
  join public.convoys c on c.id = m.convoy_id
  where auth.uid() is not null and m.user_id = auth.uid()
  order by c.name;
$$;

-- One Convoy for a signed-in rider. Works for people who aren't members yet (the link is the invitation),
-- but then my_role is null and nothing else about the Convoy is readable.
create or replace function public.convoy_detail(p_id uuid)
returns table (id uuid, name text, description text, vehicle_type public.vehicle_type, owner_id uuid,
               owner_name text, members integer, my_role text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id, c.name, c.description, c.vehicle_type, c.owner_id,
    coalesce(p.display_name, 'Rider'),
    (select count(*) from public.convoy_members x where x.convoy_id = c.id)::integer,
    public.my_convoy_role(c.id)
  from public.convoys c
  left join public.profiles p on p.id = c.owner_id
  where auth.uid() is not null and c.id = p_id
    and not exists (select 1 from public.convoy_bans b where b.convoy_id = c.id and b.user_id = auth.uid())
    and not public.is_blocked_pair(auth.uid(), c.owner_id);
$$;

-- Members only. People who blocked you, or whom you blocked, are left out.
create or replace function public.convoy_members_list(p_id uuid)
returns table (user_id uuid, name text, avatar_path text, role text, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, coalesce(p.display_name, 'Rider'), p.avatar_path, m.role, m.user_id = auth.uid()
  from public.convoy_members m
  left join public.profiles p on p.id = m.user_id
  where public.is_convoy_member(p_id)
    and m.convoy_id = p_id
    and not public.is_blocked_pair(auth.uid(), m.user_id)
  order by (m.role = 'owner') desc, (m.role = 'admin') desc, m.joined_at
  limit 200;
$$;

-- Upcoming rides of one Convoy, members only. Same columns as list_rides (no distances).
create or replace function public.convoy_rides(p_id uuid)
returns table (id uuid, title text, vehicle_type public.vehicle_type, starts_at timestamptz, time_zone text,
               area_label text, approx_lat double precision, approx_lng double precision, distance_km integer,
               going integer, joined boolean, mine boolean, visibility text, convoy_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id, r.title, r.vehicle_type, r.starts_at, r.time_zone, r.area_label,
    extensions.st_y(r.approx_point::extensions.geometry),
    extensions.st_x(r.approx_point::extensions.geometry),
    null::integer,
    ((select count(*) from public.rsvps s where s.ride_id = r.id) + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer,
    exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = auth.uid()),
    r.organiser_id = auth.uid(),
    r.visibility,
    c.name
  from public.rides r
  join public.convoys c on c.id = r.convoy_id
  where public.is_convoy_member(p_id)
    and r.convoy_id = p_id
    and not public.is_blocked_pair(auth.uid(), r.organiser_id)
    and r.status = 'open'
    and r.starts_at > now() - interval '30 minutes'
  order by r.starts_at
  limit 50;
$$;

-- For the link preview and the page guests see: name, description, rider count, owner's first name.
create or replace function public.public_convoy(p_id uuid)
returns table (id uuid, name text, description text, vehicle_type public.vehicle_type, members integer, owner_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id, c.name, c.description, c.vehicle_type,
    (select count(*) from public.convoy_members x where x.convoy_id = c.id)::integer,
    coalesce(p.display_name, 'Rider')
  from public.convoys c
  left join public.profiles p on p.id = c.owner_id
  where c.id = p_id;
$$;

-- ---------------------------------------------------------------------------
-- Rides that belong to a Convoy
-- ---------------------------------------------------------------------------
-- create_ride gets a Convoy argument. The old signature goes (two overloads would clash on defaults).
drop function public.create_ride(text, public.vehicle_type, timestamptz, text, double precision, double precision, text, text, text, text, text, text);

create or replace function public.create_ride(
  p_title text, p_vehicle public.vehicle_type, p_starts_at timestamptz, p_time_zone text,
  p_lat double precision, p_lng double precision, p_place_name text,
  p_place_address text DEFAULT NULL::text, p_area_label text DEFAULT NULL::text, p_notes text DEFAULT NULL::text,
  p_place_id text DEFAULT NULL::text, p_visibility text DEFAULT 'public'::text, p_convoy_id uuid DEFAULT NULL::uuid
) returns uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  new_id uuid;
  exact extensions.geometry;
  vis text := p_visibility;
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
  if p_convoy_id is not null then
    -- A Convoy ride is a private ride that only the Convoy's members see. Any member can host one.
    if not public.is_convoy_member(p_convoy_id) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    vis := 'private';
  end if;
  if vis is null or vis not in ('public', 'private') then
    raise exception 'invalid visibility' using errcode = '22023';
  end if;
  -- Simple abuse limit: 50 new rides per rider per day (generous, so testing isn't blocked).
  if (select count(*) from public.rides where organiser_id = uid and created_at > now() - interval '1 day') >= 50 then
    raise exception 'too many rides today' using errcode = '54000';
  end if;

  perform public.purge_old_rides();
  exact := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326);

  insert into public.rides (organiser_id, title, vehicle_type, starts_at, time_zone, area_label, notes, approx_point, visibility, convoy_id)
  values (
    uid, btrim(p_title), p_vehicle, p_starts_at, p_time_zone,
    nullif(btrim(coalesce(p_area_label, '')), ''),
    nullif(btrim(coalesce(p_notes, '')), ''),
    -- ~1 km grid: the approximate area shown to everyone
    extensions.st_snaptogrid(exact, 0.01)::extensions.geography,
    vis,
    p_convoy_id
  )
  returning id into new_id;

  insert into public.ride_spots (ride_id, meet_point, place_name, place_address, place_id)
  values (new_id, exact::extensions.geography, btrim(p_place_name), nullif(btrim(coalesce(p_place_address, '')), ''),
          nullif(btrim(coalesce(p_place_id, '')), ''));

  insert into public.rsvps (ride_id, user_id) values (new_id, uid);
  return new_id;
end;
$function$;

-- A Convoy ride stays private whatever the edit form sends.
create or replace function public.update_ride(p_id uuid, p_title text, p_vehicle vehicle_type, p_starts_at timestamp with time zone, p_time_zone text, p_lat double precision, p_lng double precision, p_place_name text, p_place_address text DEFAULT NULL::text, p_area_label text DEFAULT NULL::text, p_notes text DEFAULT NULL::text, p_place_id text DEFAULT NULL::text, p_visibility text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    visibility = case when r.convoy_id is not null then 'private' else coalesce(p_visibility, visibility) end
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
$function$;

-- list_rides and ride_detail also say which Convoy a ride belongs to, and hide Convoy rides from non-members.
drop function public.list_rides(double precision, double precision);
drop function public.ride_detail(uuid);

create or replace function public.list_rides(p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision)
 RETURNS TABLE(id uuid, title text, vehicle_type vehicle_type, starts_at timestamp with time zone, time_zone text, area_label text, approx_lat double precision, approx_lng double precision, distance_km integer, going integer, joined boolean, mine boolean, visibility text, convoy_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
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
    r.visibility,
    c.name
  from public.rides r
  left join public.convoys c on c.id = r.convoy_id
  where auth.uid() is not null
    and not public.is_blocked_pair(auth.uid(), r.organiser_id)
    and r.status = 'open'
    and r.starts_at > now() - interval '30 minutes'
    and (
      r.visibility = 'public'
      or (r.convoy_id is not null and public.is_convoy_member(r.convoy_id))
      or (r.convoy_id is null and (
            r.organiser_id = auth.uid()
            or exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = auth.uid())))
    )
  order by r.starts_at
  limit 200;
$$;

create or replace function public.ride_detail(p_id uuid)
 RETURNS TABLE(id uuid, title text, vehicle_type vehicle_type, starts_at timestamp with time zone, time_zone text, area_label text, notes text, status text, organiser_name text, approx_lat double precision, approx_lng double precision, going integer, joined boolean, mine boolean, place_name text, place_address text, spot_lat double precision, spot_lng double precision, visibility text, organiser_id uuid, organiser_avatar text, convoy_id uuid, convoy_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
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
    r.visibility,
    r.organiser_id,
    p.avatar_path,
    r.convoy_id,
    c.name
  from public.rides r
  left join public.profiles p on p.id = r.organiser_id
  left join public.ride_spots sp on sp.ride_id = r.id
  left join public.convoys c on c.id = r.convoy_id
  cross join lateral (
    select (r.organiser_id = auth.uid()
            or exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = auth.uid())) as ok
  ) see
  where auth.uid() is not null and r.id = p_id
    and not public.is_blocked_pair(auth.uid(), r.organiser_id)
    -- A Convoy ride opens only for the Convoy's members.
    and (r.convoy_id is null or public.is_convoy_member(r.convoy_id));
$$;

-- Convoy rides never appear on share links: guests get nothing for them.
create or replace function public.public_ride(p_id uuid)
 RETURNS TABLE(id uuid, title text, vehicle_type vehicle_type, starts_at timestamp with time zone, time_zone text, area_label text, status text, organiser_name text, going integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select
    r.id, r.title, r.vehicle_type, r.starts_at, r.time_zone, r.area_label, r.status,
    coalesce(p.display_name, 'Rider'),
    ((select count(*) from public.rsvps s where s.ride_id = r.id)
      + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer
  from public.rides r
  left join public.profiles p on p.id = r.organiser_id
  where r.id = p_id and r.convoy_id is null;
$function$;

create or replace function public.guest_rsvp(p_ride_id uuid, p_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      and r.convoy_id is null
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
$function$;

create or replace function public.join_ride(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not exists (select 1 from public.rides r where r.id = p_id and r.status = 'open' and r.starts_at > now() - interval '30 minutes') then
    raise exception 'ride not available' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.rides r where r.id = p_id and public.is_blocked_pair(uid, r.organiser_id)) then
    raise exception 'ride not available' using errcode = 'P0002';
  end if;
  -- Convoy rides: members only.
  if exists (select 1 from public.rides r where r.id = p_id and r.convoy_id is not null and not public.is_convoy_member(r.convoy_id)) then
    raise exception 'ride not available' using errcode = 'P0002';
  end if;
  insert into public.rsvps (ride_id, user_id) values (p_id, uid) on conflict do nothing;
end;
$$;

-- Reports can now name a Convoy (not your own).
create or replace function public.report_content(p_type text, p_id uuid, p_reason text, p_details text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_reason is null or p_reason not in ('spam', 'harassment', 'fake', 'unsafe', 'inappropriate', 'other') then
    raise exception 'invalid reason' using errcode = '22023';
  end if;
  if char_length(coalesce(p_details, '')) > 500 then
    raise exception 'details too long' using errcode = '22023';
  end if;
  if p_type = 'user' then
    if p_id = uid or not exists (select 1 from public.profiles where id = p_id) then
      raise exception 'invalid target' using errcode = '22023';
    end if;
  elsif p_type = 'ride' then
    if not exists (select 1 from public.rides r where r.id = p_id and r.organiser_id <> uid) then
      raise exception 'invalid target' using errcode = '22023';
    end if;
  elsif p_type = 'convoy' then
    if not exists (select 1 from public.convoys c where c.id = p_id and c.owner_id <> uid) then
      raise exception 'invalid target' using errcode = '22023';
    end if;
  else
    raise exception 'invalid target' using errcode = '22023';
  end if;
  -- Simple abuse limit: 20 reports per rider per day.
  if (select count(*) from public.reports where reporter_id = uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many reports' using errcode = '54000';
  end if;
  insert into public.reports (reporter_id, target_type, target_id, reason, details)
  values (uid, p_type, p_id, p_reason, nullif(btrim(coalesce(p_details, '')), ''))
  on conflict (reporter_id, target_type, target_id) do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke execute on function public.my_convoy_role(uuid), public.convoy_cleanup(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.is_convoy_member(uuid) from public, anon;
grant execute on function public.is_convoy_member(uuid) to authenticated;

revoke execute on function
  public.create_convoy(text, text, public.vehicle_type),
  public.update_convoy(uuid, text, text, public.vehicle_type),
  public.delete_convoy(uuid),
  public.join_convoy(uuid),
  public.leave_convoy(uuid),
  public.remove_convoy_member(uuid, uuid),
  public.set_convoy_role(uuid, uuid, text),
  public.my_convoys(),
  public.convoy_detail(uuid),
  public.convoy_members_list(uuid),
  public.convoy_rides(uuid),
  public.create_ride(text, public.vehicle_type, timestamptz, text, double precision, double precision, text, text, text, text, text, text, uuid),
  public.list_rides(double precision, double precision),
  public.ride_detail(uuid)
  from public, anon;
grant execute on function
  public.create_convoy(text, text, public.vehicle_type),
  public.update_convoy(uuid, text, text, public.vehicle_type),
  public.delete_convoy(uuid),
  public.join_convoy(uuid),
  public.leave_convoy(uuid),
  public.remove_convoy_member(uuid, uuid),
  public.set_convoy_role(uuid, uuid, text),
  public.my_convoys(),
  public.convoy_detail(uuid),
  public.convoy_members_list(uuid),
  public.convoy_rides(uuid),
  public.create_ride(text, public.vehicle_type, timestamptz, text, double precision, double precision, text, text, text, text, text, text, uuid),
  public.list_rides(double precision, double precision),
  public.ride_detail(uuid)
  to authenticated;

-- Guests may read the preview, like public_ride.
revoke execute on function public.public_convoy(uuid) from public;
grant execute on function public.public_convoy(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
