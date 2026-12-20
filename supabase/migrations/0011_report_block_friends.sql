-- Motorlads migration 0011: report and block, and friends.
--
-- Report/block (CLAUDE.md: "Include report/block on rides and users"):
--  * reports      : who reported what and why. Riders can only add reports (report_content) and read their own;
--                   the team reads the table in the Supabase dashboard. The reported person is never told.
--  * blocks       : one row per block. A block works both ways: neither person sees the other's profile, rides
--                   or name in lists, they can't join each other's rides, and any friendship ends.
-- Friends:
--  * friendships  : one row per pair (user_a < user_b), pending until the other person accepts.
--  * Nothing about friends is public: only the two people can read their own row.
--
-- Everything is written through the functions below (they check auth.uid()). Deleting an account cascades
-- everything the rider owns. A report keeps its target id even after the target is gone, so the team can still look.

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  target_type text not null check (target_type in ('user', 'ride', 'message', 'convoy')),
  target_id uuid not null,
  reason text not null check (reason in ('spam', 'harassment', 'fake', 'unsafe', 'inappropriate', 'other')),
  details text check (details is null or char_length(details) <= 500),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);
create index reports_created_idx on public.reports (created_at desc);

create table public.blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

create table public.friendships (
  user_a uuid not null references auth.users (id) on delete cascade,
  user_b uuid not null references auth.users (id) on delete cascade,
  requested_by uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (user_a, user_b),
  check (user_a < user_b),
  check (requested_by in (user_a, user_b))
);
create index friendships_b_idx on public.friendships (user_b);

alter table public.reports enable row level security;
alter table public.blocks enable row level security;
alter table public.friendships enable row level security;

create policy "own reports" on public.reports for select to authenticated using (reporter_id = (select auth.uid()));
create policy "own blocks" on public.blocks for select to authenticated using (blocker_id = (select auth.uid()));
create policy "own friendships" on public.friendships for select to authenticated
  using (user_a = (select auth.uid()) or user_b = (select auth.uid()));

grant select on public.reports, public.blocks, public.friendships to authenticated;

-- True when either person has blocked the other. Internal: used by the functions below.
create or replace function public.is_blocked_pair(a uuid, b uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select a is not null and b is not null and a <> b
    and exists (
      select 1 from public.blocks x
      where (x.blocker_id = a and x.blocked_id = b) or (x.blocker_id = b and x.blocked_id = a)
    );
$$;

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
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
-- Blocks
-- ---------------------------------------------------------------------------
create or replace function public.block_user(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_id is null or p_id = uid or not exists (select 1 from public.profiles where id = p_id) then
    raise exception 'invalid target' using errcode = '22023';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (uid, p_id) on conflict do nothing;
  -- A block ends any friendship or pending request between the two.
  delete from public.friendships
  where user_a = least(uid, p_id) and user_b = greatest(uid, p_id);
end;
$$;

create or replace function public.unblock_user(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  delete from public.blocks where blocker_id = uid and blocked_id = p_id;
end;
$$;

-- The people you blocked (never the people who blocked you).
create or replace function public.my_blocks()
returns table (user_id uuid, name text, avatar_path text, blocked_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select b.blocked_id, coalesce(p.display_name, 'Rider'), p.avatar_path, b.created_at
  from public.blocks b
  left join public.profiles p on p.id = b.blocked_id
  where auth.uid() is not null and b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

-- ---------------------------------------------------------------------------
-- Friends
-- ---------------------------------------------------------------------------
-- Ask someone to be your friend. If they already asked you, you become friends straight away.
-- Returns 'requested', 'friends' or 'already' (a request or friendship already exists).
create or replace function public.request_friend(p_id uuid) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  a uuid; b uuid;
  f public.friendships;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_id is null or p_id = uid or not exists (select 1 from public.profiles where id = p_id) then
    raise exception 'invalid target' using errcode = '22023';
  end if;
  if public.is_blocked_pair(uid, p_id) then
    raise exception 'not available' using errcode = 'P0002';
  end if;
  a := least(uid, p_id); b := greatest(uid, p_id);
  select * into f from public.friendships where user_a = a and user_b = b for update;
  if found then
    if f.status = 'pending' and f.requested_by = p_id then
      update public.friendships set status = 'accepted', accepted_at = now() where user_a = a and user_b = b;
      return 'friends';
    end if;
    return 'already';
  end if;
  -- Simple abuse limit: 20 new requests per rider per day.
  if (select count(*) from public.friendships where requested_by = uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many requests' using errcode = '54000';
  end if;
  insert into public.friendships (user_a, user_b, requested_by) values (a, b, uid);
  return 'requested';
end;
$$;

-- Accept or decline a request someone sent you.
create or replace function public.respond_friend(p_id uuid, p_accept boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_accept then
    update public.friendships set status = 'accepted', accepted_at = now()
    where user_a = least(uid, p_id) and user_b = greatest(uid, p_id)
      and status = 'pending' and requested_by = p_id
      and not public.is_blocked_pair(uid, p_id);
    if not found then raise exception 'request not found' using errcode = 'P0002'; end if;
  else
    delete from public.friendships
    where user_a = least(uid, p_id) and user_b = greatest(uid, p_id)
      and status = 'pending' and requested_by = p_id;
  end if;
end;
$$;

-- Unfriend, or cancel a request you sent.
create or replace function public.remove_friend(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  delete from public.friendships
  where user_a = least(uid, p_id) and user_b = greatest(uid, p_id)
    and (status = 'accepted' or requested_by = uid);
end;
$$;

-- Your friends, and requests in both directions. status: friend | incoming | outgoing.
create or replace function public.list_friends()
returns table (user_id uuid, name text, vehicle_type public.vehicle_type, avatar_path text, status text, at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    o.id, coalesce(p.display_name, 'Rider'), p.vehicle_type, p.avatar_path,
    case when f.status = 'accepted' then 'friend'
         when f.requested_by = auth.uid() then 'outgoing'
         else 'incoming' end,
    coalesce(f.accepted_at, f.created_at)
  from public.friendships f
  cross join lateral (select case when f.user_a = auth.uid() then f.user_b else f.user_a end as id) o
  left join public.profiles p on p.id = o.id
  where auth.uid() is not null
    and (f.user_a = auth.uid() or f.user_b = auth.uid())
    and not public.is_blocked_pair(auth.uid(), o.id)
  order by (f.status = 'pending' and f.requested_by <> auth.uid()) desc, p.display_name;
$$;

-- How you and one other rider stand: self | none | friends | sent | received.
create or replace function public.friend_status(p_id uuid) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then 'none'
    when p_id = auth.uid() then 'self'
    else coalesce(
      (select case when f.status = 'accepted' then 'friends'
                   when f.requested_by = auth.uid() then 'sent'
                   else 'received' end
       from public.friendships f
       where f.user_a = least(auth.uid(), p_id) and f.user_b = greatest(auth.uid(), p_id)),
      'none') end;
$$;

-- For the number on the Social tab.
create or replace function public.incoming_friend_requests() returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.friendships f
  where auth.uid() is not null
    and (f.user_a = auth.uid() or f.user_b = auth.uid())
    and f.status = 'pending' and f.requested_by <> auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- Blocking changes what people can see. Same functions as before, plus a block check.
-- ---------------------------------------------------------------------------
create or replace function public.list_rides(p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision)
 RETURNS TABLE(id uuid, title text, vehicle_type vehicle_type, starts_at timestamp with time zone, time_zone text, area_label text, approx_lat double precision, approx_lng double precision, distance_km integer, going integer, joined boolean, mine boolean, visibility text)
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
    r.visibility
  from public.rides r
  where auth.uid() is not null
    and not public.is_blocked_pair(auth.uid(), r.organiser_id)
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

create or replace function public.ride_detail(p_id uuid)
 RETURNS TABLE(id uuid, title text, vehicle_type vehicle_type, starts_at timestamp with time zone, time_zone text, area_label text, notes text, status text, organiser_name text, approx_lat double precision, approx_lng double precision, going integer, joined boolean, mine boolean, place_name text, place_address text, spot_lat double precision, spot_lng double precision, visibility text, organiser_id uuid, organiser_avatar text)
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
    p.avatar_path
  from public.rides r
  left join public.profiles p on p.id = r.organiser_id
  left join public.ride_spots sp on sp.ride_id = r.id
  cross join lateral (
    select (r.organiser_id = auth.uid()
            or exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = auth.uid())) as ok
  ) see
  where auth.uid() is not null and r.id = p_id
    and not public.is_blocked_pair(auth.uid(), r.organiser_id);
$$;

create or replace function public.ride_attendees(p_id uuid)
 RETURNS TABLE(name text, kind text, is_me boolean, user_id uuid, avatar_path text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  with allowed as (
    select r.id, r.organiser_id
    from public.rides r
    where r.id = p_id
      and auth.uid() is not null
      and not public.is_blocked_pair(auth.uid(), r.organiser_id)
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
      s.user_id as uid,
      p.avatar_path as avatar,
      s.created_at as at
    from allowed a
    join public.rsvps s on s.ride_id = a.id
    left join public.profiles p on p.id = s.user_id
    where not public.is_blocked_pair(auth.uid(), s.user_id)
    union all
    select g.name, 'guest', false, null::uuid, null::text, g.created_at
    from allowed a
    join public.guest_rsvps g on g.ride_id = a.id
  )
  select e.name, e.kind, e.is_me, e.uid, e.avatar
  from everyone e
  order by (e.kind = 'organiser') desc, e.at;
$$;

create or replace function public.profile_rides(p_id uuid)
 RETURNS TABLE(id uuid, title text, vehicle_type vehicle_type, starts_at timestamp with time zone, time_zone text, area_label text, going integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select
    r.id, r.title, r.vehicle_type, r.starts_at, r.time_zone, r.area_label,
    ((select count(*) from public.rsvps s where s.ride_id = r.id) + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer
  from public.rides r
  where auth.uid() is not null
    and r.organiser_id = p_id
    and not public.is_blocked_pair(auth.uid(), p_id)
    and r.visibility = 'public'
    and r.status = 'open'
    and r.starts_at > now() - interval '30 minutes'
  order by r.starts_at
  limit 20;
$$;

create or replace function public.profile_past_rides(p_id uuid)
 RETURNS TABLE(ride_key uuid, title text, vehicle_type vehicle_type, started_at timestamp with time zone, role text, riders integer, hidden boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select x.ride_key, x.title, x.vehicle_type, x.started_at, x.role, x.riders, x.hidden
  from public.past_rides_of(p_id) x
  where auth.uid() is not null
    and not public.is_blocked_pair(auth.uid(), p_id)
    and (p_id = auth.uid()
         or (not x.hidden
             and exists (select 1 from public.profiles p where p.id = p_id and p.show_past_rides)))
  order by x.started_at desc
  limit 40;
$$;

create or replace function public.public_profile(p_id uuid)
 RETURNS TABLE(display_name text, vehicle_type vehicle_type, bio text, member_since timestamp with time zone, avatar_path text, garage jsonb, cover text, style_tags text[], show_past_rides boolean, show_garage boolean, rides_hosted integer, rides_joined integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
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
  where p.id = p_id
    and not public.is_blocked_pair(auth.uid(), p.id);
$$;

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
  insert into public.rsvps (ride_id, user_id) values (p_id, uid) on conflict do nothing;
end;
$$;

revoke execute on function public.is_blocked_pair(uuid, uuid) from public, anon, authenticated;
revoke execute on function
  public.report_content(text, uuid, text, text),
  public.block_user(uuid),
  public.unblock_user(uuid),
  public.my_blocks(),
  public.request_friend(uuid),
  public.respond_friend(uuid, boolean),
  public.remove_friend(uuid),
  public.list_friends(),
  public.friend_status(uuid),
  public.incoming_friend_requests()
  from public, anon;
grant execute on function
  public.report_content(text, uuid, text, text),
  public.block_user(uuid),
  public.unblock_user(uuid),
  public.my_blocks(),
  public.request_friend(uuid),
  public.respond_friend(uuid, boolean),
  public.remove_friend(uuid),
  public.list_friends(),
  public.friend_status(uuid),
  public.incoming_friend_requests()
  to authenticated;

notify pgrst, 'reload schema';
