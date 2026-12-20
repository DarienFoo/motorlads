-- Motorlads migration 0016: find riders by name (Social > Friends > Find riders).
--
--  * find_riders(query): up to 20 riders whose first name starts with what you typed (or any word of it),
--    with the same few things a shared profile already shows: first name, vehicle type, photo and member since,
--    plus how you two stand (none | friends | sent | received). Never a location, email or full name.
--  * Needs 2+ characters and is limited to 120 searches an hour per rider.
--  * Hides you, blocked riders (both ways) and riders who turned "Let riders find me by name" off,
--    unless you already have a friendship or request with them.
--  * profiles.searchable (default on) is changed only through set_searchable().
-- Run once in the SQL Editor after 0015.

alter table public.profiles add column searchable boolean not null default true;

create or replace function public.set_searchable(p_on boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_on is null then raise exception 'invalid' using errcode = '22023'; end if;
  update public.profiles set searchable = p_on where id = auth.uid();
end;
$$;

create or replace function public.my_searchable() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.searchable from public.profiles p where p.id = auth.uid()), true);
$$;

-- Searches in the last hour, for the rate limit. Nobody reads this table directly.
create table public.rider_searches (
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index rider_searches_idx on public.rider_searches (user_id, at desc);
alter table public.rider_searches enable row level security;
-- No policy and no grant: only find_riders() (security definer) touches it.

create or replace function public.find_riders(p_query text)
returns table (
  user_id uuid, name text, vehicle_type public.vehicle_type, avatar_path text,
  member_since timestamptz, status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  q text := lower(btrim(coalesce(p_query, '')));
  pat text;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if char_length(q) < 2 or char_length(q) > 30 then return; end if;

  delete from public.rider_searches where at < now() - interval '1 day';
  if (select count(*) from public.rider_searches s where s.user_id = uid and s.at > now() - interval '1 hour') >= 120 then
    raise exception 'too many searches' using errcode = '54000';
  end if;
  insert into public.rider_searches (user_id) values (uid);

  -- Escape LIKE wildcards so "_" and "%" are just characters.
  pat := replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_');

  return query
  select p.id, coalesce(p.display_name, 'Rider'), p.vehicle_type, p.avatar_path, p.created_at,
         public.friend_status(p.id)
  from public.profiles p
  where p.id <> uid
    and p.display_name is not null
    and (lower(p.display_name) like pat || '%' escape '\'
         or lower(p.display_name) like '% ' || pat || '%' escape '\')
    and not public.is_blocked_pair(uid, p.id)
    and (p.searchable or public.friend_status(p.id) <> 'none')
  order by (lower(p.display_name) = q) desc, p.display_name, p.created_at
  limit 20;
end;
$$;

revoke execute on function public.find_riders(text), public.set_searchable(boolean), public.my_searchable()
  from public, anon, authenticated;
grant execute on function public.find_riders(text), public.set_searchable(boolean), public.my_searchable()
  to authenticated;
