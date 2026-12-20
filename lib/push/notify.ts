import type { SupabaseClient } from "@supabase/supabase-js";
import { sendPush, type PushDevice, type PushPayload } from "@/lib/push/web-push";
import { t } from "@/lib/i18n";

export type NotifyType =
  | "message"
  | "friend_request"
  | "friend_accepted"
  | "ride_joined"
  | "ride_cancelled"
  | "ride_updated"
  | "convoy_ride"
  | "test";

export const NOTIFY_TYPES: NotifyType[] = [
  "message",
  "friend_request",
  "friend_accepted",
  "ride_joined",
  "ride_cancelled",
  "ride_updated",
  "convoy_ride",
  "test",
];

type Device = PushDevice & { user_id: string };

const clip = (s: string, n = 110) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// Sends to many devices a few at a time, removes addresses that no longer exist, returns how many worked.
export async function deliver(admin: SupabaseClient, devices: Device[], payload: PushPayload): Promise<number> {
  let sent = 0;
  const gone: string[] = [];
  for (let i = 0; i < devices.length; i += 20) {
    const results = await Promise.all(
      devices.slice(i, i + 20).map(async (d) => ({ d, r: await sendPush({ endpoint: d.endpoint, p256dh: d.p256dh, auth: d.auth }, payload) })),
    );
    for (const { d, r } of results) {
      if (r.ok) sent += 1;
      else if (r.gone) gone.push(d.endpoint);
    }
  }
  if (gone.length) await admin.from("push_subscriptions").delete().in("endpoint", gone);
  return sent;
}

async function displayName(admin: SupabaseClient, id: string) {
  const { data } = await admin.from("profiles").select("display_name").eq("id", id).maybeSingle();
  return (data?.display_name as string | undefined) || t.push.someone;
}

async function devicesFor(admin: SupabaseClient, fn: string, args: Record<string, unknown>) {
  const { data, error } = await admin.rpc(fn, args);
  if (error) {
    console.error(fn, error);
    return [];
  }
  return (data ?? []) as Device[];
}

// Works out who to notify about something the signed-in rider just did, checks in the database that it
// really happened, and sends it. Returns how many devices got it. Best effort: never throws to the caller.
export async function notify(admin: SupabaseClient, actor: string, type: NotifyType, id: string | null): Promise<number> {
  const hour = Math.floor(Date.now() / 3_600_000);
  const claim = async (key: string) => {
    const { data } = await admin.rpc("push_claim", { p_key: key });
    return data === true;
  };

  if (type === "test") {
    const { data } = await admin.from("push_subscriptions").select("user_id, endpoint, p256dh, auth").eq("user_id", actor);
    return deliver(admin, (data ?? []) as Device[], { title: t.push.testTitle, body: t.push.testBody, url: "/settings", tag: "test" });
  }
  if (!id) return 0;

  if (type === "message") {
    const devices = await devicesFor(admin, "push_for_message", { p_actor: actor, p_message: id });
    if (devices.length === 0 || !(await claim(`msg:${id}`))) return 0;
    const { data: m } = await admin.from("messages").select("kind, body, conversation_id").eq("id", id).maybeSingle();
    if (!m) return 0;
    const { data: c } = await admin.from("conversations").select("kind, convoy_id").eq("id", m.conversation_id).maybeSingle();
    const sender = await displayName(admin, actor);
    const text = m.kind === "ride" ? t.push.sharedRide : clip(String(m.body));
    let title = sender;
    let body = text;
    if (c?.kind === "convoy" && c.convoy_id) {
      const { data: cv } = await admin.from("convoys").select("name").eq("id", c.convoy_id).maybeSingle();
      title = (cv?.name as string | undefined) ?? sender;
      body = `${sender}: ${text}`;
    }
    return deliver(admin, devices, { title, body, url: `/chats/${m.conversation_id}`, tag: `chat-${m.conversation_id}` });
  }

  if (type === "friend_request" || type === "friend_accepted") {
    const kind = type === "friend_request" ? "request" : "accepted";
    const devices = await devicesFor(admin, "push_for_friend", { p_actor: actor, p_target: id, p_kind: kind });
    if (devices.length === 0 || !(await claim(`fr-${kind}:${actor}:${id}:${hour}`))) return 0;
    const name = await displayName(admin, actor);
    return type === "friend_request"
      ? deliver(admin, devices, { title: t.push.friendRequestTitle, body: t.push.friendRequestBody(name), url: "/social?tab=friends", tag: `friend-${actor}` })
      : deliver(admin, devices, { title: t.push.friendAcceptedTitle, body: t.push.friendAcceptedBody(name), url: `/u/${actor}`, tag: `friend-${actor}` });
  }

  // Ride news.
  const event = type.replace("ride_", "");
  const devices = await devicesFor(admin, "push_for_ride", { p_actor: actor, p_ride: id, p_event: event });
  if (devices.length === 0) return 0;
  const key =
    event === "joined" ? `join:${id}:${actor}` : event === "updated" ? `upd:${id}:${Math.floor(Date.now() / 300_000)}` : `${event}:${id}`;
  if (!(await claim(key))) return 0;
  const { data: ride } = await admin.from("rides").select("title, convoy_id").eq("id", id).maybeSingle();
  if (!ride) return 0;
  const url = `/rides/${id}`;
  const tag = `ride-${id}`;
  const rideTitle = String(ride.title);
  if (event === "joined") {
    return deliver(admin, devices, { title: rideTitle, body: t.push.rideJoinedBody(await displayName(admin, actor)), url, tag });
  }
  if (event === "cancelled") return deliver(admin, devices, { title: rideTitle, body: t.push.rideCancelledBody, url, tag });
  if (event === "updated") return deliver(admin, devices, { title: rideTitle, body: t.push.rideUpdatedBody, url, tag });
  // convoy_ride
  let convoyName = "";
  if (ride.convoy_id) {
    const { data: cv } = await admin.from("convoys").select("name").eq("id", ride.convoy_id).maybeSingle();
    convoyName = String(cv?.name ?? "");
  }
  return deliver(admin, devices, {
    title: convoyName || rideTitle,
    body: t.push.convoyRideBody(await displayName(admin, actor), rideTitle),
    url,
    tag,
  });
}

