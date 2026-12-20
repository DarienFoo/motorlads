-- Motorlads migration 0013: chat (text only) between friends and inside Convoys.
--
--  * conversations : a direct chat between two friends ('dm') or a Convoy's group chat ('convoy').
--  * messages      : text up to 1,000 characters, or a shared-ride card. Deleted 90 days after they are sent.
--  * conversation_reads : when a rider last opened a chat (for the unread numbers, which show inside the app only).
--  * Who can read and write a chat: DM = the two people while they are friends and neither blocked the other;
--    Convoy chat = current Convoy members. Leaving, being removed, unfriending or blocking ends access straight away.
--  * Riders can't write to the tables: send_message() checks everything. Messages from someone you blocked are
--    hidden from you. Reports of a message keep a copy of its text (the message itself is deleted after 90 days).
--  * Realtime: messages is added to the supabase_realtime publication; Realtime applies the read policy below, so
--    a rider only receives events for chats they can read.

alter table public.reports add column snapshot text check (snapshot is null or char_length(snapshot) <= 1000);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('dm', 'convoy')),
  user_a uuid references auth.users (id) on delete cascade,
  user_b uuid references auth.users (id) on delete cascade,
  convoy_id uuid references public.convoys (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (
    (kind = 'dm' and user_a is not null and user_b is not null and user_a < user_b and convoy_id is null)
    or (kind = 'convoy' and convoy_id is not null and user_a is null and user_b is null)
  ),
  unique (user_a, user_b),
  unique (convoy_id)
);
create index conversations_b_idx on public.conversations (user_b) where user_b is not null;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'text' check (kind in ('text', 'ride')),
  body text not null default '' check (char_length(body) <= 1000),
  ride_id uuid references public.rides (id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind = 'ride' or btrim(body) <> '')
);
create index messages_conversation_idx on public.messages (conversation_id, created_at desc);
create index messages_created_idx on public.messages (created_at);

create table public.conversation_reads (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.conversation_reads enable row level security;

-- Can the signed-in rider read and write this chat right now?
create or replace function public.can_chat(cid uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.conversations c
    where c.id = cid
      and (
        (c.kind = 'dm'
          and auth.uid() in (c.user_a, c.user_b)
          and exists (select 1 from public.friendships f
                      where f.user_a = c.user_a and f.user_b = c.user_b and f.status = 'accepted')
          and not public.is_blocked_pair(c.user_a, c.user_b))
        or (c.kind = 'convoy'
          and exists (select 1 from public.convoy_members m where m.convoy_id = c.convoy_id and m.user_id = auth.uid()))
      )
  );
$$;

create policy "read chats you are in" on public.conversations for select to authenticated
  using (public.can_chat(id));
create policy "read messages of chats you are in" on public.messages for select to authenticated
  using (public.can_chat(conversation_id));
create policy "own read marks" on public.conversation_reads for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.conversations, public.messages, public.conversation_reads to authenticated;

-- Realtime (Supabase only; skipped where the publication doesn't exist).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Opening chats
-- ---------------------------------------------------------------------------
-- The direct chat with a friend (created the first time).
create or replace function public.open_dm(p_user uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  a uuid; b uuid;
  cid uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_user is null or p_user = uid
     or public.is_blocked_pair(uid, p_user)
     or not exists (select 1 from public.friendships f
                    where f.user_a = least(uid, p_user) and f.user_b = greatest(uid, p_user) and f.status = 'accepted') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  a := least(uid, p_user); b := greatest(uid, p_user);
  insert into public.conversations (kind, user_a, user_b) values ('dm', a, b) on conflict (user_a, user_b) do nothing;
  select c.id into cid from public.conversations c where c.user_a = a and c.user_b = b;
  return cid;
end;
$$;

-- A Convoy's group chat (created the first time). Members only.
create or replace function public.convoy_conversation(p_convoy uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare cid uuid;
begin
  if not public.is_convoy_member(p_convoy) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.conversations (kind, convoy_id) values ('convoy', p_convoy) on conflict (convoy_id) do nothing;
  select c.id into cid from public.conversations c where c.convoy_id = p_convoy;
  return cid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Unread numbers (inside the app only: no notifications)
-- ---------------------------------------------------------------------------
-- Messages from other people since you last opened the chat (for a Convoy chat, since you joined at the earliest).
create or replace function public.chat_unread(cid uuid) returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.conversations c
  join public.messages m on m.conversation_id = c.id
  where c.id = cid
    and m.sender_id <> auth.uid()
    and not public.is_blocked_pair(auth.uid(), m.sender_id)
    and m.created_at > greatest(
      coalesce((select r.last_read_at from public.conversation_reads r where r.conversation_id = c.id and r.user_id = auth.uid()), '-infinity'::timestamptz),
      coalesce((select cm.joined_at from public.convoy_members cm where cm.convoy_id = c.convoy_id and cm.user_id = auth.uid()), '-infinity'::timestamptz)
    );
$$;

create or replace function public.unread_chat_count() returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(public.chat_unread(c.id)), 0)::integer
  from public.conversations c
  where auth.uid() is not null and public.can_chat(c.id);
$$;

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------
-- Your chats that have messages, newest first.
create or replace function public.my_chats()
returns table (id uuid, kind text, title text, avatar_path text, other_user_id uuid, convoy_id uuid,
               last_kind text, last_body text, last_sender text, last_mine boolean, last_at timestamptz, unread integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id, c.kind,
    case when c.kind = 'dm' then coalesce(op.display_name, 'Rider') else cv.name end,
    case when c.kind = 'dm' then op.avatar_path end,
    case when c.kind = 'dm' then op.id end,
    c.convoy_id,
    lm.kind, lm.body, coalesce(sp.display_name, 'Rider'), lm.sender_id = auth.uid(), lm.created_at,
    public.chat_unread(c.id)
  from public.conversations c
  left join public.convoys cv on cv.id = c.convoy_id
  left join public.profiles op
    on c.kind = 'dm' and op.id = (case when c.user_a = auth.uid() then c.user_b else c.user_a end)
  cross join lateral (
    select m.kind, m.body, m.sender_id, m.created_at
    from public.messages m
    where m.conversation_id = c.id and not public.is_blocked_pair(auth.uid(), m.sender_id)
    order by m.created_at desc limit 1
  ) lm
  left join public.profiles sp on sp.id = lm.sender_id
  where auth.uid() is not null and public.can_chat(c.id)
  order by lm.created_at desc
  limit 100;
$$;

-- The header of one chat.
create or replace function public.chat_info(p_id uuid)
returns table (id uuid, kind text, title text, avatar_path text, other_user_id uuid, convoy_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id, c.kind,
    case when c.kind = 'dm' then coalesce(op.display_name, 'Rider') else cv.name end,
    case when c.kind = 'dm' then op.avatar_path end,
    case when c.kind = 'dm' then op.id end,
    c.convoy_id
  from public.conversations c
  left join public.convoys cv on cv.id = c.convoy_id
  left join public.profiles op
    on c.kind = 'dm' and op.id = (case when c.user_a = auth.uid() then c.user_b else c.user_a end)
  where c.id = p_id and public.can_chat(c.id);
$$;

-- 50 messages at a time, newest first. Pass the oldest created_at you have to get the page before it.
create or replace function public.chat_messages(p_id uuid, p_before timestamptz default null)
returns table (id uuid, sender_id uuid, sender_name text, sender_avatar text, kind text, body text,
               ride_id uuid, ride_title text, ride_starts_at timestamptz, ride_time_zone text, ride_status text,
               created_at timestamptz, mine boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.id, m.sender_id, coalesce(p.display_name, 'Rider'), p.avatar_path, m.kind, m.body,
    m.ride_id, r.title, r.starts_at, r.time_zone, r.status,
    m.created_at, m.sender_id = auth.uid()
  from public.messages m
  left join public.profiles p on p.id = m.sender_id
  left join public.rides r on r.id = m.ride_id
  where public.can_chat(p_id)
    and m.conversation_id = p_id
    and (p_before is null or m.created_at < p_before)
    and not public.is_blocked_pair(auth.uid(), m.sender_id)
  order by m.created_at desc
  limit 50;
$$;

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------
-- Send text, or share a ride (a ride you host or joined, or any public ride; a Convoy ride only into its own Convoy's chat).
create or replace function public.send_message(p_id uuid, p_body text default '', p_ride_id uuid default null) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  body text := btrim(coalesce(p_body, ''));
  new_id uuid;
  conv public.conversations;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not public.can_chat(p_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(body) > 1000 then raise exception 'message too long' using errcode = '22023'; end if;
  if p_ride_id is null and body = '' then raise exception 'empty message' using errcode = '22023'; end if;
  select * into conv from public.conversations where id = p_id;
  if p_ride_id is not null and not exists (
    select 1 from public.rides r
    where r.id = p_ride_id and r.status = 'open'
      and (r.organiser_id = uid
           or exists (select 1 from public.rsvps s where s.ride_id = r.id and s.user_id = uid)
           or (r.visibility = 'public' and r.convoy_id is null))
      and (r.convoy_id is null or r.convoy_id = conv.convoy_id)
  ) then
    raise exception 'ride not available' using errcode = 'P0002';
  end if;
  -- Simple abuse limit: 30 messages per rider per minute.
  if (select count(*) from public.messages m where m.sender_id = uid and m.created_at > now() - interval '1 minute') >= 30 then
    raise exception 'too many messages' using errcode = '54000';
  end if;
  -- Messages live for 90 days.
  delete from public.messages where created_at < now() - interval '90 days';
  insert into public.messages (conversation_id, sender_id, kind, body, ride_id)
  values (p_id, uid, case when p_ride_id is null then 'text' else 'ride' end, body, p_ride_id)
  returning id into new_id;
  insert into public.conversation_reads (conversation_id, user_id) values (p_id, uid)
  on conflict (conversation_id, user_id) do update set last_read_at = now();
  return new_id;
end;
$$;

create or replace function public.mark_chat_read(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_chat(p_id) then return; end if;
  insert into public.conversation_reads (conversation_id, user_id) values (p_id, auth.uid())
  on conflict (conversation_id, user_id) do update set last_read_at = now();
end;
$$;

-- Reports can now name a message (not your own). The report keeps a copy of the text.
create or replace function public.report_content(p_type text, p_id uuid, p_reason text, p_details text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  snap text;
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
  elsif p_type = 'message' then
    select m.body into snap from public.messages m
    where m.id = p_id and m.sender_id <> uid and public.can_chat(m.conversation_id);
    if not found then
      raise exception 'invalid target' using errcode = '22023';
    end if;
  else
    raise exception 'invalid target' using errcode = '22023';
  end if;
  -- Simple abuse limit: 20 reports per rider per day.
  if (select count(*) from public.reports where reporter_id = uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many reports' using errcode = '54000';
  end if;
  insert into public.reports (reporter_id, target_type, target_id, reason, details, snapshot)
  values (uid, p_type, p_id, p_reason, nullif(btrim(coalesce(p_details, '')), ''), nullif(snap, ''))
  on conflict (reporter_id, target_type, target_id) do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke execute on function public.chat_unread(uuid) from public, anon, authenticated;
revoke execute on function public.can_chat(uuid) from public, anon;
grant execute on function public.can_chat(uuid) to authenticated;

revoke execute on function
  public.open_dm(uuid),
  public.convoy_conversation(uuid),
  public.unread_chat_count(),
  public.my_chats(),
  public.chat_info(uuid),
  public.chat_messages(uuid, timestamptz),
  public.send_message(uuid, text, uuid),
  public.mark_chat_read(uuid)
  from public, anon;
grant execute on function
  public.open_dm(uuid),
  public.convoy_conversation(uuid),
  public.unread_chat_count(),
  public.my_chats(),
  public.chat_info(uuid),
  public.chat_messages(uuid, timestamptz),
  public.send_message(uuid, text, uuid),
  public.mark_chat_read(uuid)
  to authenticated;

notify pgrst, 'reload schema';
