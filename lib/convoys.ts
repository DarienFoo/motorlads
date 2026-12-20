import type { SupabaseClient } from "@supabase/supabase-js";
import type { Ride, Vehicle } from "@/lib/rides";
import { toRide } from "@/lib/rides";

export type ConvoyRole = "owner" | "admin" | "member";

// A Convoy in the Social tab list.
export type ConvoyRow = {
  id: string;
  name: string;
  vehicle: Vehicle;
  members: number;
  role: ConvoyRole;
  upcomingRides: number;
};

// One Convoy page. myRole is null for a signed-in rider who isn't a member yet (they came by the invite link).
export type ConvoyDetail = {
  id: string;
  name: string;
  description: string | null;
  vehicle: Vehicle;
  ownerId: string;
  ownerName: string;
  members: number;
  myRole: ConvoyRole | null;
};

export type ConvoyMember = {
  userId: string;
  name: string;
  avatarPath: string | null;
  role: ConvoyRole;
  isMe: boolean;
};

// What guests see on /c/<id>.
export type PublicConvoy = {
  id: string;
  name: string;
  description: string | null;
  vehicle: Vehicle;
  members: number;
  ownerName: string;
};

type Row = Record<string, unknown>;

const role = (v: unknown): ConvoyRole => (v === "owner" ? "owner" : v === "admin" ? "admin" : "member");

export async function fetchMyConvoys(supabase: SupabaseClient): Promise<{ rows: ConvoyRow[]; error: boolean }> {
  const { data, error } = await supabase.rpc("my_convoys");
  if (error) return { rows: [], error: true };
  return {
    rows: ((data ?? []) as Row[]).map((r) => ({
      id: String(r.id),
      name: String(r.name),
      vehicle: r.vehicle_type as Vehicle,
      members: Number(r.members),
      role: role(r.role),
      upcomingRides: Number(r.upcoming_rides),
    })),
    error: false,
  };
}

export async function fetchConvoy(supabase: SupabaseClient, id: string): Promise<ConvoyDetail | null> {
  const { data, error } = await supabase.rpc("convoy_detail", { p_id: id });
  const r = ((data ?? []) as Row[])[0];
  if (error || !r) return null;
  return {
    id: String(r.id),
    name: String(r.name),
    description: (r.description as string | null) ?? null,
    vehicle: r.vehicle_type as Vehicle,
    ownerId: String(r.owner_id),
    ownerName: String(r.owner_name ?? ""),
    members: Number(r.members),
    myRole: r.my_role ? role(r.my_role) : null,
  };
}

export async function fetchConvoyMembers(supabase: SupabaseClient, id: string): Promise<ConvoyMember[]> {
  const { data, error } = await supabase.rpc("convoy_members_list", { p_id: id });
  if (error) return [];
  return ((data ?? []) as Row[]).map((r) => ({
    userId: String(r.user_id),
    name: String(r.name),
    avatarPath: (r.avatar_path as string | null) ?? null,
    role: role(r.role),
    isMe: Boolean(r.is_me),
  }));
}

export async function fetchConvoyRides(supabase: SupabaseClient, id: string): Promise<Ride[]> {
  const { data, error } = await supabase.rpc("convoy_rides", { p_id: id });
  if (error) return [];
  return ((data ?? []) as Row[]).map(toRide);
}

export async function fetchPublicConvoy(supabase: SupabaseClient, id: string): Promise<PublicConvoy | null> {
  const { data, error } = await supabase.rpc("public_convoy", { p_id: id });
  const r = ((data ?? []) as Row[])[0];
  if (error || !r) return null;
  return {
    id: String(r.id),
    name: String(r.name),
    description: (r.description as string | null) ?? null,
    vehicle: r.vehicle_type as Vehicle,
    members: Number(r.members),
    ownerName: String(r.owner_name ?? ""),
  };
}
