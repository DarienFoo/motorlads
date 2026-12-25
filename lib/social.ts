import type { SupabaseClient } from "@supabase/supabase-js";
import type { Vehicle } from "@/lib/rides";

// Fired on the window after a friend request is sent, accepted or declined, so the number on the
// Social tab updates without waiting for a tab change.
export const FRIENDS_CHANGED = "ml-friends-changed";

export type ReportReason = "spam" | "harassment" | "fake" | "unsafe" | "inappropriate" | "other";
export const REPORT_REASONS: ReportReason[] = ["harassment", "spam", "fake", "unsafe", "inappropriate", "other"];

// How you and one other rider stand.
export type FriendStatus = "self" | "none" | "friends" | "sent" | "received";

export type FriendRow = {
  userId: string;
  name: string;
  vehicle: Vehicle | null;
  avatarPath: string | null;
  status: "friend" | "incoming" | "outgoing";
};

type Row = Record<string, unknown>;

export async function fetchFriendStatus(supabase: SupabaseClient, id: string): Promise<FriendStatus> {
  const { data, error } = await supabase.rpc("friend_status", { p_id: id });
  if (error) return "none";
  return data === "friends" || data === "sent" || data === "received" || data === "self" ? data : "none";
}

export async function fetchFriends(supabase: SupabaseClient): Promise<{ rows: FriendRow[]; error: boolean }> {
  const { data, error } = await supabase.rpc("list_friends");
  if (error) return { rows: [], error: true };
  return {
    rows: ((data ?? []) as Row[]).map((r) => ({
      userId: String(r.user_id),
      name: String(r.name),
      vehicle: (r.vehicle_type as Vehicle | null) ?? null,
      avatarPath: (r.avatar_path as string | null) ?? null,
      status: r.status === "incoming" ? "incoming" : r.status === "outgoing" ? "outgoing" : "friend",
    })),
    error: false,
  };
}

export type BlockedRider = { userId: string; name: string; avatarPath: string | null };

export async function fetchBlocked(supabase: SupabaseClient): Promise<BlockedRider[]> {
  const { data, error } = await supabase.rpc("my_blocks");
  if (error) return [];
  return ((data ?? []) as Row[]).map((r) => ({
    userId: String(r.user_id),
    name: String(r.name),
    avatarPath: (r.avatar_path as string | null) ?? null,
  }));
}

export type FoundRider = {
  userId: string;
  name: string;
  vehicle: Vehicle | null;
  avatarPath: string | null;
  memberSince: string;
  status: FriendStatus;
};

// Riders whose first name starts with what you typed. At least 2 characters; the server limits searches.
export async function findRiders(
  supabase: SupabaseClient,
  query: string,
): Promise<{ rows: FoundRider[]; error: "limit" | "failed" | null }> {
  const { data, error } = await supabase.rpc("find_riders", { p_query: query });
  if (error) return { rows: [], error: error.code === "54000" ? "limit" : "failed" };
  return {
    rows: ((data ?? []) as Row[]).map((r) => ({
      userId: String(r.user_id),
      name: String(r.name),
      vehicle: (r.vehicle_type as Vehicle | null) ?? null,
      avatarPath: (r.avatar_path as string | null) ?? null,
      memberSince: new Date(String(r.member_since)).toISOString(),
      status: r.status === "friends" || r.status === "sent" || r.status === "received" ? r.status : "none",
    })),
    error: null,
  };
}
