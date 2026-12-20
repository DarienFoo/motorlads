import type { SupabaseClient } from "@supabase/supabase-js";

// Fired on the window when you read or send a message, so the number on the Social tab updates at once.
export const CHATS_CHANGED = "ml-chats-changed";

// One row of the Chats list.
export type ChatRow = {
  id: string;
  kind: "dm" | "convoy";
  title: string;
  avatarPath: string | null;
  otherUserId: string | null;
  convoyId: string | null;
  lastKind: "text" | "ride";
  lastBody: string;
  lastSender: string;
  lastMine: boolean;
  lastAt: string;
  unread: number;
};

export type ChatInfo = {
  id: string;
  kind: "dm" | "convoy";
  title: string;
  avatarPath: string | null;
  otherUserId: string | null;
  convoyId: string | null;
};

export type ChatMessage = {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string | null;
  kind: "text" | "ride";
  body: string;
  mine: boolean;
  createdAt: string;
  // Only for ride messages. title is null when the ride is gone.
  ride: { id: string; title: string | null; startsAtUtc: string | null; timeZone: string | null; cancelled: boolean } | null;
};

type Row = Record<string, unknown>;

export async function fetchChats(supabase: SupabaseClient): Promise<{ rows: ChatRow[]; error: boolean }> {
  const { data, error } = await supabase.rpc("my_chats");
  if (error) return { rows: [], error: true };
  return {
    rows: ((data ?? []) as Row[]).map((r) => ({
      id: String(r.id),
      kind: r.kind === "convoy" ? "convoy" : "dm",
      title: String(r.title ?? ""),
      avatarPath: (r.avatar_path as string | null) ?? null,
      otherUserId: (r.other_user_id as string | null) ?? null,
      convoyId: (r.convoy_id as string | null) ?? null,
      lastKind: r.last_kind === "ride" ? "ride" : "text",
      lastBody: String(r.last_body ?? ""),
      lastSender: String(r.last_sender ?? ""),
      lastMine: Boolean(r.last_mine),
      lastAt: new Date(String(r.last_at)).toISOString(),
      unread: Number(r.unread ?? 0),
    })),
    error: false,
  };
}

export async function fetchChatInfo(supabase: SupabaseClient, id: string): Promise<ChatInfo | null> {
  const { data, error } = await supabase.rpc("chat_info", { p_id: id });
  const r = ((data ?? []) as Row[])[0];
  if (error || !r) return null;
  return {
    id: String(r.id),
    kind: r.kind === "convoy" ? "convoy" : "dm",
    title: String(r.title ?? ""),
    avatarPath: (r.avatar_path as string | null) ?? null,
    otherUserId: (r.other_user_id as string | null) ?? null,
    convoyId: (r.convoy_id as string | null) ?? null,
  };
}

function toMessage(r: Row): ChatMessage {
  return {
    id: String(r.id),
    senderId: String(r.sender_id),
    senderName: String(r.sender_name ?? ""),
    senderAvatar: (r.sender_avatar as string | null) ?? null,
    kind: r.kind === "ride" ? "ride" : "text",
    body: String(r.body ?? ""),
    mine: Boolean(r.mine),
    createdAt: new Date(String(r.created_at)).toISOString(),
    ride:
      r.kind === "ride"
        ? {
            id: String(r.ride_id ?? ""),
            title: (r.ride_title as string | null) ?? null,
            startsAtUtc: r.ride_starts_at ? new Date(String(r.ride_starts_at)).toISOString() : null,
            timeZone: (r.ride_time_zone as string | null) ?? null,
            cancelled: r.ride_status === "cancelled",
          }
        : null,
  };
}

// The newest 50 messages (or the 50 before `before`), oldest first.
export async function fetchMessages(
  supabase: SupabaseClient,
  id: string,
  before?: string,
): Promise<{ messages: ChatMessage[]; error: boolean }> {
  const { data, error } = await supabase.rpc("chat_messages", before ? { p_id: id, p_before: before } : { p_id: id });
  if (error) return { messages: [], error: true };
  return { messages: ((data ?? []) as Row[]).map(toMessage).reverse(), error: false };
}

// Opens (or creates) the direct chat with a friend, or a Convoy's chat. Returns the chat id.
export async function openChat(
  supabase: SupabaseClient,
  target: { userId: string } | { convoyId: string },
): Promise<string | null> {
  const { data, error } =
    "userId" in target
      ? await supabase.rpc("open_dm", { p_user: target.userId })
      : await supabase.rpc("convoy_conversation", { p_convoy: target.convoyId });
  if (error || typeof data !== "string") {
    console.error("open chat failed", error);
    return null;
  }
  return data;
}
