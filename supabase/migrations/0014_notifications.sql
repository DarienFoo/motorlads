-- Motorlads migration 0014: push notifications.
--
--  * push_subscriptions    : one row per phone/browser that turned notifications on (the push address and keys the
--                            browser gave us). Riders add and remove their own through functions; the server reads
--                            them with the service role when it sends.
--  * notification_settings : what each rider wants (chats, rides, friends, announcements). All on by default, but
--                            nothing is sent until the rider turns notifications on in Settings on that device.
--  * app_admins            : who may send announcements (Darien adds himself with the SQL in the README). No grants.
--  * push_log              : "this notification was already sent" keys, so a repeat request can't send it twice.
--  * admin_broadcasts      : announcements that were sent (also used to limit them to 2 per day).
--
-- The push_* functions below are for the server only (service role). Each one re-checks in the database that the
-- thing being announced really happened and that the person asking is the one who did it, then returns who should
-- be notified. They never return anything for people who turned that kind of notification off, who blocked each
-- other, or who left the chat, ride or Convoy.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

create table public.notification_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  chats boolean not null default true,
  rides boolean not null default true,
  friends boolean not null default true,
  announcements boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.push_log (
  key text primary key,
  created_at timestamptz not null default now()
);

create table public.admin_broadcasts (
  id uuid primary key default gen_random_uuid(),
  sent_by uuid references auth.users (id) on delete set null,
  title text not null,
  body text not null,
  url text,
  recipients integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
alter table public.notification_settings enable row level security;
alter table public.app_admins enable row level security;      -- no policy, no grant: server only
alter table public.push_log enable row level security;        -- no policy, no grant: server only
alter table public.admin_broadcasts enable row level security; -- no policy, no grant: server only

create policy "own subscriptions" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own settings" on public.notification_settings for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.push_subscriptions, public.notification_settings to authenticated;

-- ---------------------------------------------------------------------------
-- Riders: devices and settings
-- ---------------------------------------------------------------------------
-- A device turns notifications on. An address that belonged to another account on the same phone moves to this one.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'invalid subscription' using errcode = '22023';
  end if;
  -- Simple limit: 5 devices per rider (the oldest one is dropped).
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (uid, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
  delete from public.push_subscriptions
  where user_id = uid
    and id not in (select s.id from public.push_subscriptions s where s.user_id = uid order by s.created_at desc limit 5);
end;
$$;

create or replace function public.remove_push_subscription(p_endpoint text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
end;
$$;

create or replace function public.my_notification_settings()
returns table (chats boolean, rides boolean, friends boolean, announcements boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(s.chats, true), coalesce(s.rides, true), coalesce(s.friends, true), coalesce(s.announcements, true)
  from (select 1) x
  left join public.notification_settings s on s.user_id = auth.uid()
  where auth.uid() is not null;
$$;

create or replace function public.set_notification_settings(
  p_chats boolean, p_rides boolean, p_friends boolean, p_announcements boolean
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into public.notification_settings (user_id, chats, rides, friends, announcements)
  values (uid, coalesce(p_chats, true), coalesce(p_rides, true), coalesce(p_friends, true), coalesce(p_announcements, true))
  on conflict (user_id) do update set
    chats = excluded.chats, rides = excluded.rides, friends = excluded.friends,
    announcements = excluded.announcements, updated_at = now();
end;
$$;

create or replace function public.is_app_admin() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (select 1 from public.app_admins a where a.user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Server only: who to notify. Each takes the person who did the thing (the server got it from their login).
-- Every function returns the push address and keys of the people to notify, and logs the event so it is sent once.
-- ---------------------------------------------------------------------------
-- Claims a once-only key. True the first time, false after that.
create or replace function public.push_claim(p_key text) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare got integer;
begin
  delete from public.push_log where created_at < now() - interval '30 days';
  insert into public.push_log (key) values (p_key) on conflict do nothing;
  get diagnostics got = row_count;
  return got > 0;
end;
$$;

-- The devices of some riders who want a kind of notification.
create or replace function public.push_devices(p_users uuid[], p_category text)
returns table (user_id uuid, endpoint text, p256dh text, auth text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.user_id, s.endpoint, s.p256dh, s.auth
  from public.push_subscriptions s
  left join public.notification_settings n on n.user_id = s.user_id
  where s.user_id = any (p_users)
    and case p_category
          when 'chats' then coalesce(n.chats, true)
          when 'rides' then coalesce(n.rides, true)
          when 'friends' then coalesce(n.friends, true)
          when 'announcements' then coalesce(n.announcements, true)
          else true end;
$$;

-- A new chat message: everyone else in the chat who can still read it.
create or replace function public.push_for_message(p_actor uuid, p_message uuid)
returns table (user_id uuid, endpoint text, p256dh text, auth text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m public.messages;
  c public.conversations;
  ids uuid[];
begin
  select * into m from public.messages where id = p_message and sender_id = p_actor and created_at > now() - interval '5 minutes';
  if not found then return; end if;
  select * into c from public.conversations where id = m.conversation_id;
  if c.kind = 'dm' then
    if not exists (select 1 from public.friendships f where f.user_a = c.user_a and f.user_b = c.user_b and f.status = 'accepted')
       or public.is_blocked_pair(c.user_a, c.user_b) then
      return;
    end if;
    ids := array[case when c.user_a = p_actor then c.user_b else c.user_a end];
  else
    select coalesce(array_agg(cm.user_id), '{}') into ids
    from public.convoy_members cm
    where cm.convoy_id = c.convoy_id and cm.user_id <> p_actor and not public.is_blocked_pair(p_actor, cm.user_id);
  end if;
  return query select * from public.push_devices(ids, 'chats');
end;
$$;

-- A friend request (kind 'request') or an accepted request (kind 'accepted') from p_actor to p_target.
create or replace function public.push_for_friend(p_actor uuid, p_target uuid, p_kind text)
returns table (user_id uuid, endpoint text, p256dh text, auth text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare f public.friendships;
begin
  select * into f from public.friendships
  where user_a = least(p_actor, p_target) and user_b = greatest(p_actor, p_target);
  if not found or public.is_blocked_pair(p_actor, p_target) then return; end if;
  if p_kind = 'request' then
    if f.status <> 'pending' or f.requested_by <> p_actor then return; end if;
  elsif p_kind = 'accepted' then
    if f.status <> 'accepted' or f.requested_by <> p_target or f.accepted_at is null or f.accepted_at < now() - interval '5 minutes' then return; end if;
  else
    return;
  end if;
  return query select * from public.push_devices(array[p_target], 'friends');
end;
$$;

-- Ride news. p_event: 'joined' (tell the organiser), 'cancelled' / 'updated' (tell the riders who joined),
-- 'convoy_ride' (tell the Convoy's members about a new Convoy ride).
create or replace function public.push_for_ride(p_actor uuid, p_ride uuid, p_event text)
returns table (user_id uuid, endpoint text, p256dh text, auth text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.rides;
  ids uuid[];
begin
  select * into r from public.rides where id = p_ride;
  if not found then return; end if;
  if p_event = 'joined' then
    if r.organiser_id = p_actor or r.status <> 'open'
       or not exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = p_actor)
       or public.is_blocked_pair(p_actor, r.organiser_id) then
      return;
    end if;
    ids := array[r.organiser_id];
  elsif p_event in ('cancelled', 'updated') then
    if r.organiser_id <> p_actor or r.status <> (case when p_event = 'cancelled' then 'cancelled' else 'open' end) then return; end if;
    select coalesce(array_agg(s.user_id), '{}') into ids
    from public.rsvps s
    where s.ride_id = r.id and s.user_id <> p_actor and not public.is_blocked_pair(p_actor, s.user_id);
  elsif p_event = 'convoy_ride' then
    if r.organiser_id <> p_actor or r.convoy_id is null or r.status <> 'open' or r.created_at < now() - interval '10 minutes' then return; end if;
    select coalesce(array_agg(cm.user_id), '{}') into ids
    from public.convoy_members cm
    where cm.convoy_id = r.convoy_id and cm.user_id <> p_actor and not public.is_blocked_pair(p_actor, cm.user_id);
  else
    return;
  end if;
  return query select * from public.push_devices(ids, 'rides');
end;
$$;

-- Everyone who wants announcements (for the admin's broadcast).
create or replace function public.push_announcement_devices()
returns table (user_id uuid, endpoint text, p256dh text, auth text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.user_id, s.endpoint, s.p256dh, s.auth
  from public.push_subscriptions s
  left join public.notification_settings n on n.user_id = s.user_id
  where coalesce(n.announcements, true);
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke execute on function
  public.save_push_subscription(text, text, text),
  public.remove_push_subscription(text),
  public.my_notification_settings(),
  public.set_notification_settings(boolean, boolean, boolean, boolean),
  public.is_app_admin()
  from public, anon;
grant execute on function
  public.save_push_subscription(text, text, text),
  public.remove_push_subscription(text),
  public.my_notification_settings(),
  public.set_notification_settings(boolean, boolean, boolean, boolean),
  public.is_app_admin()
  to authenticated;

-- Server only (service role). Riders can't call these.
revoke execute on function
  public.push_claim(text),
  public.push_devices(uuid[], text),
  public.push_for_message(uuid, uuid),
  public.push_for_friend(uuid, uuid, text),
  public.push_for_ride(uuid, uuid, text),
  public.push_announcement_devices()
  from public, anon, authenticated;
grant execute on function
  public.push_claim(text),
  public.push_devices(uuid[], text),
  public.push_for_message(uuid, uuid),
  public.push_for_friend(uuid, uuid, text),
  public.push_for_ride(uuid, uuid, text),
  public.push_announcement_devices()
  to service_role;

notify pgrst, 'reload schema';
