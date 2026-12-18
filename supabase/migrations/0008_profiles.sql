-- Motorlads migration 0008: rider profiles you can edit and open.
--
-- What a profile holds (all of it chosen by the rider, all of it visible to anyone with their profile link):
--  * display name (1-40 characters, still defaults to the first name from Google)
--  * photo (optional): one small square picture (512 px, under 100 KB) in the public "avatars" storage bucket
--  * bio (up to 300 characters, free text)
--  * what they ride: bikes / cars / both (profiles.vehicle_type, already there)
--  * garage: up to 6 vehicles. Each is a bike or car, a brand (picked from a list in the app, or typed
--    when it's "Other", up to 40 characters) and an optional model (up to 40 characters)
-- Never any location: no home area, city or saved position (see "Location" in CLAUDE.md).
--
-- Who sees what:
--  * public_profile(id) works without an account (profile links), returning the fields above.
--  * profile_rides(id), the rider's upcoming PUBLIC rides, is for signed-in riders only.
--  * ride_detail() now also returns the organiser's id and photo path, and ride_attendees() each rider's id
--    and photo path (null for guests), so names in a ride can open a profile. ride_attendees stays limited to
--    the organiser and joined riders. Ids are random UUIDs that already appear in profile links.
--
-- Photos: the bucket is public (anyone with a photo's address can see it; addresses are only handed out
-- with a profile), limited to 150 KB and image types (WebP or JPEG). Riders can only add, replace or delete files in their
-- own folder (avatars/<their id>/...). The app shrinks the picture to 512x512 (about 30-60 KB) before uploading, keeps one photo per rider and deletes the old file on change. Deleting the
-- account also removes the folder (see app/api/account/delete).
--
-- Changing a function's result columns needs the old version dropped first (same pattern as 0007).

alter table public.profiles
  add column bio text check (bio is null or char_length(bio) <= 300),
  add column avatar_path text check (avatar_path is null or char_length(avatar_path) <= 200);

-- Riders could already update their own profiles row. Narrow that to the plain fields, so photo changes
-- only go through set_avatar() below (which checks the path belongs to them).
revoke update on public.profiles from authenticated;
grant update (display_name, vehicle_type, bio) on public.profiles to authenticated;

create table public.garage_vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('bike', 'car')),
  brand text not null check (char_length(btrim(brand)) between 1 and 40),
  model text check (model is null or char_length(model) <= 40),
  created_at timestamptz not null default now()
);
create index garage_vehicles_user_idx on public.garage_vehicles (user_id, created_at);

alter table public.garage_vehicles enable row level security;

-- Readable by signed-in riders; written only through update_profile() below. Guests read it through public_profile().
create policy "garage readable by signed-in users"
  on public.garage_vehicles for select to authenticated using (true);
grant select on public.garage_vehicles to authenticated;

-- Save the edit-profile form in one go. p_vehicle null keeps the current choice.
-- p_garage: [{"kind": "bike"|"car", "brand": "...", "model": "..."}], at most 6.
create or replace function public.update_profile(
  p_name text,
  p_bio text,
  p_vehicle public.vehicle_type,
  p_garage jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v record;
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

  update public.profiles set
    display_name = btrim(p_name),
    bio = nullif(btrim(coalesce(p_bio, '')), ''),
    vehicle_type = coalesce(p_vehicle, vehicle_type)
  where id = uid;
  if not found then raise exception 'profile not found' using errcode = 'P0002'; end if;

  delete from public.garage_vehicles where user_id = uid;
  for v in select * from jsonb_to_recordset(p_garage) as x(kind text, brand text, model text) loop
    insert into public.garage_vehicles (user_id, kind, brand, model)
    values (uid, v.kind, btrim(v.brand), nullif(btrim(coalesce(v.model, '')), ''));
  end loop;
end;
$$;

-- Profile photo: p_path is the file just uploaded to avatars/<your id>/..., or null to remove the photo.
create or replace function public.set_avatar(p_path text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_path is not null and (left(p_path, 37) <> uid::text || '/' or char_length(p_path) > 200) then
    raise exception 'invalid path' using errcode = '22023';
  end if;
  update public.profiles set avatar_path = p_path where id = uid;
end;
$$;

-- Storage: a public bucket for profile photos, writable only inside your own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 153600, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "avatars: read your own folder" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: add to your own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: replace in your own folder" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: delete from your own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Shared profile (works without an account).
drop function public.public_profile(uuid);

create or replace function public.public_profile(p_id uuid)
returns table (
  display_name text,
  vehicle_type public.vehicle_type,
  bio text,
  member_since timestamptz,
  avatar_path text,
  garage jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.display_name, p.vehicle_type, p.bio, p.created_at, p.avatar_path,
    coalesce(
      (select jsonb_agg(jsonb_build_object('kind', g.kind, 'brand', g.brand, 'model', g.model) order by g.created_at)
       from public.garage_vehicles g where g.user_id = p.id),
      '[]'::jsonb)
  from public.profiles p
  where p.id = p_id;
$$;

-- A rider's upcoming open PUBLIC rides, for signed-in riders. Same fields as a ride card: approximate area
-- only, never the exact spot, never private rides.
create or replace function public.profile_rides(p_id uuid)
returns table (
  id uuid,
  title text,
  vehicle_type public.vehicle_type,
  starts_at timestamptz,
  time_zone text,
  area_label text,
  going integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id, r.title, r.vehicle_type, r.starts_at, r.time_zone, r.area_label,
    ((select count(*) from public.rsvps s where s.ride_id = r.id) + (select count(*) from public.guest_rsvps g where g.ride_id = r.id))::integer
  from public.rides r
  where auth.uid() is not null
    and r.organiser_id = p_id
    and r.visibility = 'public'
    and r.status = 'open'
    and r.starts_at > now() - interval '30 minutes'
  order by r.starts_at
  limit 20;
$$;

-- ride_detail now also returns the organiser's id (opens their profile).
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
  visibility text,
  organiser_id uuid,
  organiser_avatar text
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
  where auth.uid() is not null and r.id = p_id;
$$;

-- ride_attendees now also returns each rider's user_id (null for guests).
drop function public.ride_attendees(uuid);

create or replace function public.ride_attendees(p_id uuid)
returns table (name text, kind text, is_me boolean, user_id uuid, avatar_path text)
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
      s.user_id as uid,
      p.avatar_path as avatar,
      s.created_at as at
    from allowed a
    join public.rsvps s on s.ride_id = a.id
    left join public.profiles p on p.id = s.user_id
    union all
    select g.name, 'guest', false, null::uuid, null::text, g.created_at
    from allowed a
    join public.guest_rsvps g on g.ride_id = a.id
  )
  select e.name, e.kind, e.is_me, e.uid, e.avatar
  from everyone e
  order by (e.kind = 'organiser') desc, e.at;
$$;

-- Permissions
revoke execute on function
  public.public_profile(uuid),
  public.update_profile(text, text, public.vehicle_type, jsonb),
  public.set_avatar(text),
  public.profile_rides(uuid),
  public.ride_detail(uuid),
  public.ride_attendees(uuid)
  from public, anon;
grant execute on function
  public.update_profile(text, text, public.vehicle_type, jsonb),
  public.set_avatar(text),
  public.profile_rides(uuid),
  public.ride_detail(uuid),
  public.ride_attendees(uuid)
  to authenticated;
-- Guests may read a shared profile.
grant execute on function public.public_profile(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
