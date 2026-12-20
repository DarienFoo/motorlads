-- Motorlads migration 0015: keep every finished ride in your own history.
--
-- Before: only public rides the host had checked in at (Arrived) counted, so private rides and rides nobody
-- tapped Arrived on never showed on a profile, and were never saved when the 7-day purge deleted them.
-- Now:
--  * Your own profile lists EVERY finished ride you hosted or joined (public, private, Convoy), checked in or not,
--    with the place name. Nothing is deleted from your history (only the ride's coordinates go after 7 days).
--  * Other riders still see only public rides the host checked in at, with no place (so nobody can fake a track
--    record, and private rides and places stay private).
--  * purge_old_rides() saves all open rides (not just public, checked-in ones) into ride_history first. It keeps
--    title, date, vehicle type, role, rider count and the place NAME. Never coordinates or an address.
-- Run once in the SQL Editor after 0014. Rides that haven't been purged yet reappear straight away.

alter table public.ride_history
  add column place_name text check (place_name is null or char_length(place_name) <= 120),
  add column visibility text not null default 'public' check (visibility in ('public', 'private')),
  add column checked_in boolean not null default true;   -- rows saved before this update were all public + checked in

create or replace function public.purge_old_rides() returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.ride_history
    (user_id, title, vehicle_type, started_at, role, riders, ride_id, place_name, visibility, checked_in)
  select
    s.user_id, r.title, r.vehicle_type, r.starts_at,
    case when s.user_id = r.organiser_id then 'hosted' else 'joined' end,
    ((select count(*) from public.rsvps a where a.ride_id = r.id)
     + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer,
    r.id, sp.place_name, r.visibility, public.ride_checked_in(r.id)
  from public.rides r
  join public.rsvps s on s.ride_id = r.id
  left join public.ride_spots sp on sp.ride_id = r.id
  where r.starts_at < now() - interval '7 days'
    and r.status = 'open'
    and not exists (select 1 from public.ride_history h where h.ride_id = r.id and h.user_id = s.user_id);

  delete from public.rides where starts_at < now() - interval '7 days';

  delete from public.hidden_past_rides x
  where not exists (select 1 from public.rides r where r.id = x.ride_key)
    and not exists (select 1 from public.ride_history h where coalesce(h.ride_id, h.id) = x.ride_key);
end;
$$;

-- Everything a rider has done that is over. "shown" = other riders may see it (public and checked in).
drop function public.profile_past_rides(uuid);
drop function public.past_rides_of(uuid);

create or replace function public.past_rides_of(p_id uuid)
returns table (
  ride_key uuid, title text, vehicle_type public.vehicle_type, started_at timestamptz,
  role text, riders integer, hidden boolean, place_name text, shown boolean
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
    exists (select 1 from public.hidden_past_rides x where x.user_id = p_id and x.ride_key = r.id),
    sp.place_name,
    (r.visibility = 'public' and public.ride_checked_in(r.id))
  from public.rides r
  join public.rsvps s on s.ride_id = r.id
  left join public.ride_spots sp on sp.ride_id = r.id
  where s.user_id = p_id
    and r.status = 'open'
    and r.starts_at < now() - interval '2 hours'
  union all
  select coalesce(h.ride_id, h.id), h.title, h.vehicle_type, h.started_at, h.role, h.riders,
    exists (select 1 from public.hidden_past_rides x
            where x.user_id = p_id and x.ride_key = coalesce(h.ride_id, h.id)),
    h.place_name,
    (h.visibility = 'public' and h.checked_in)
  from public.ride_history h
  where h.user_id = p_id;
$$;

-- Your own list has everything (place name included); other riders get only shown, unhidden rides, no place.
create or replace function public.profile_past_rides(p_id uuid)
returns table (
  ride_key uuid, title text, vehicle_type public.vehicle_type, started_at timestamptz,
  role text, riders integer, hidden boolean, place_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select x.ride_key, x.title, x.vehicle_type, x.started_at, x.role, x.riders, x.hidden,
         case when p_id = auth.uid() then x.place_name end
  from public.past_rides_of(p_id) x
  where auth.uid() is not null
    and not public.is_blocked_pair(auth.uid(), p_id)
    and (p_id = auth.uid()
         or (x.shown and not x.hidden
             and exists (select 1 from public.profiles p where p.id = p_id and p.show_past_rides)))
  order by x.started_at desc
  limit 40;
$$;

-- Same signature as before: the Hosted/Joined totals count everything for yourself, shown rides for others.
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
      then (select count(*) from public.past_rides_of(p.id) x
            where x.role = 'hosted' and not x.hidden and (x.shown or p.id = auth.uid()))::integer end,
    case when p.show_past_rides or p.id = auth.uid()
      then (select count(*) from public.past_rides_of(p.id) x
            where x.role = 'joined' and not x.hidden and (x.shown or p.id = auth.uid()))::integer end
  from public.profiles p
  where p.id = p_id
    and not public.is_blocked_pair(auth.uid(), p.id);
$$;

revoke execute on function public.past_rides_of(uuid), public.profile_past_rides(uuid)
  from public, anon, authenticated;
grant execute on function public.profile_past_rides(uuid) to authenticated;
