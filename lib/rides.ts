import type { SupabaseClient } from "@supabase/supabase-js";
import type { Cover } from "@/lib/profile-style";
import type { GarageVehicle } from "@/lib/vehicles";

export type Vehicle = "bike" | "car" | "both";
export type Visibility = "public" | "private";

// A ride as shown in lists and on the map. The position is the APPROXIMATE one (a ~1 km grid);
// the exact meet point only comes back from ride_detail for the organiser and riders who joined.
export type Ride = {
  id: string;
  title: string;
  vehicle: Vehicle;
  startsAtUtc: string;
  timeZone: string;
  area: string | null;
  lat: number;
  lng: number;
  // Whole km from the rider's position for this one request. null when no position was shared.
  distanceKm: number | null;
  going: number;
  joined: boolean;
  mine: boolean;
  // Private rides are hidden from Home, the map and Ride Now; people reach them by share link.
  visibility: Visibility;
  // Set for Convoy rides: only that Convoy's members can see them.
  convoyName?: string | null;
};

export type RideDetail = Ride & {
  notes: string | null;
  cancelled: boolean;
  organiserName: string;
  organiserId: string | null;
  organiserAvatar: string | null;
  placeName: string | null;
  placeAddress: string | null;
  spot: { lat: number; lng: number } | null;
  convoyId: string | null;
};

type Row = Record<string, unknown>;

// Rides that belong in Home, the map and the Nearby list: public rides, and Convoy rides (the server only
// returns those to the Convoy's members). Other private rides show only under "Mine" and "Going".
export const isBrowsable = (r: Ride) => r.visibility === "public" || Boolean(r.convoyName);

export function toRide(r: Row): Ride {
  return {
    id: String(r.id),
    title: String(r.title),
    vehicle: r.vehicle_type as Vehicle,
    startsAtUtc: new Date(String(r.starts_at)).toISOString(),
    timeZone: String(r.time_zone),
    area: (r.area_label as string | null) ?? null,
    lat: Number(r.approx_lat),
    lng: Number(r.approx_lng),
    distanceKm: r.distance_km == null ? null : Number(r.distance_km),
    going: Number(r.going),
    joined: Boolean(r.joined),
    mine: Boolean(r.mine),
    visibility: r.visibility === "private" ? "private" : "public",
    convoyName: (r.convoy_name as string | null) ?? null,
  };
}

function toDetail(r: Row): RideDetail {
  return {
    ...toRide(r),
    notes: (r.notes as string | null) ?? null,
    cancelled: r.status === "cancelled",
    organiserName: String(r.organiser_name ?? ""),
    organiserId: (r.organiser_id as string | null) ?? null,
    organiserAvatar: (r.organiser_avatar as string | null) ?? null,
    placeName: (r.place_name as string | null) ?? null,
    placeAddress: (r.place_address as string | null) ?? null,
    spot: r.spot_lat == null || r.spot_lng == null ? null : { lat: Number(r.spot_lat), lng: Number(r.spot_lng) },
    convoyId: (r.convoy_id as string | null) ?? null,
  };
}

// Upcoming open rides, soonest first. Pass the rider's position to get distances; it is used
// for this call only and never saved.
export async function fetchRides(
  supabase: SupabaseClient,
  position?: { lat: number; lng: number },
): Promise<{ rides: Ride[]; error: string | null }> {
  const { data, error } = await supabase.rpc("list_rides", position ? { p_lat: position.lat, p_lng: position.lng } : {});
  if (error) return { rides: [], error: error.code || error.message };
  return { rides: ((data ?? []) as Row[]).map(toRide), error: null };
}

export async function fetchRide(
  supabase: SupabaseClient,
  id: string,
): Promise<{ ride: RideDetail | null; error: string | null }> {
  const { data, error } = await supabase.rpc("ride_detail", { p_id: id });
  if (error) return { ride: null, error: error.code || error.message };
  const row = ((data ?? []) as Row[])[0];
  return { ride: row ? toDetail(row) : null, error: null };
}

// Who is going. Only the organiser and riders who joined get the list; for anyone else it is empty.
export type Attendee = {
  name: string;
  kind: "organiser" | "rider" | "guest";
  isMe: boolean;
  userId: string | null; // null for guests
  avatarPath: string | null;
};

export async function fetchAttendees(supabase: SupabaseClient, id: string): Promise<Attendee[]> {
  const { data, error } = await supabase.rpc("ride_attendees", { p_id: id });
  if (error) return [];
  return ((data ?? []) as Row[]).map((r) => ({
    name: String(r.name),
    kind: r.kind === "organiser" ? "organiser" : r.kind === "guest" ? "guest" : "rider",
    isMe: Boolean(r.is_me),
    userId: (r.user_id as string | null) ?? null,
    avatarPath: (r.avatar_path as string | null) ?? null,
  }));
}

// One stop on a ride's route. Stop 0 is the meet point. Name, address and point are only filled in
// for the organiser and riders who joined; everyone else just gets the stop numbers.
export type RouteStop = {
  seq: number;
  name: string | null;
  address: string | null;
  point: { lat: number; lng: number } | null;
  arrivedAt: string | null; // UTC; set when the host taps Arrived
  departedAt: string | null; // UTC; set when the host taps Departed
};

export async function fetchRoute(supabase: SupabaseClient, id: string): Promise<RouteStop[]> {
  const { data, error } = await supabase.rpc("ride_route", { p_id: id });
  if (error) return [];
  return ((data ?? []) as Row[]).map((r) => ({
    seq: Number(r.seq),
    name: (r.place_name as string | null) ?? null,
    address: (r.place_address as string | null) ?? null,
    point: r.stop_lat == null || r.stop_lng == null ? null : { lat: Number(r.stop_lat), lng: Number(r.stop_lng) },
    arrivedAt: r.arrived_at ? new Date(String(r.arrived_at)).toISOString() : null,
    departedAt: r.departed_at ? new Date(String(r.departed_at)).toISOString() : null,
  }));
}

// Where the group is, worked out from the host's Arrived/Departed taps.
//  done  = the group has left it (or moved on to a later stop)
//  here  = the group is there now
//  next  = the stop they are heading to
//  later = further down the route
export type StopState = "done" | "here" | "next" | "later";

export function routeStates(stops: Pick<RouteStop, "arrivedAt" | "departedAt">[]): StopState[] {
  let lastArrived = -1;
  stops.forEach((s, i) => {
    if (s.arrivedAt) lastArrived = i;
  });
  let nextTaken = false;
  return stops.map((s, i) => {
    if (s.departedAt || i < lastArrived) return "done";
    if (s.arrivedAt) return "here";
    if (!nextTaken && i > lastArrived) {
      nextTaken = true;
      return "next";
    }
    return "later";
  });
}

// What a guest (no account) may see of a ride. No exact spot, no notes.
export type PublicRide = Pick<Ride, "id" | "title" | "vehicle" | "startsAtUtc" | "timeZone" | "area" | "going"> & {
  organiserName: string;
  cancelled: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function fetchPublicRide(supabase: SupabaseClient, id: string): Promise<PublicRide | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await supabase.rpc("public_ride", { p_id: id });
  const r = ((data ?? []) as Row[])[0];
  if (error || !r) return null;
  return {
    id: String(r.id),
    title: String(r.title),
    vehicle: r.vehicle_type as Vehicle,
    startsAtUtc: new Date(String(r.starts_at)).toISOString(),
    timeZone: String(r.time_zone),
    area: (r.area_label as string | null) ?? null,
    going: Number(r.going),
    organiserName: String(r.organiser_name ?? ""),
    cancelled: r.status === "cancelled",
  };
}

// What anyone with a profile link may see. All of it is chosen by the rider; never a location.
export type PublicProfile = {
  name: string;
  vehicle: Vehicle | null;
  bio: string | null;
  memberSince: string; // UTC timestamp
  avatarPath: string | null;
  garage: GarageVehicle[];
  cover: Cover;
  tags: string[];
  showPast: boolean;
  showGarage: boolean;
  // null when the rider hid their past rides
  ridesHosted: number | null;
  ridesJoined: number | null;
};

export async function fetchPublicProfile(supabase: SupabaseClient, id: string): Promise<PublicProfile | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await supabase.rpc("public_profile", { p_id: id });
  const r = ((data ?? []) as Row[])[0];
  if (error || !r) return null;
  const garage = Array.isArray(r.garage) ? (r.garage as Row[]) : [];
  return {
    name: String(r.display_name ?? ""),
    vehicle: (r.vehicle_type as Vehicle | null) ?? null,
    bio: (r.bio as string | null) ?? null,
    memberSince: new Date(String(r.member_since)).toISOString(),
    avatarPath: (r.avatar_path as string | null) ?? null,
    garage: garage.map((g) => ({
      kind: g.kind === "car" ? "car" : "bike",
      brand: String(g.brand ?? ""),
      model: String(g.model ?? ""),
      main: g.main === true,
    })),
    cover: r.cover === "charcoal" || r.cover === "offwhite" ? r.cover : "orange",
    tags: Array.isArray(r.style_tags) ? (r.style_tags as string[]) : [],
    showPast: r.show_past_rides !== false,
    showGarage: r.show_garage !== false,
    ridesHosted: r.rides_hosted == null ? null : Number(r.rides_hosted),
    ridesJoined: r.rides_joined == null ? null : Number(r.rides_joined),
  };
}

// A finished ride from someone's history: name, date, vehicle type, role and rider count. The place name is
// only sent for your own rides (never coordinates or an address).
export type PastRide = {
  key: string; // identifies the ride for hide/show (the ride's id, or a history row's id)
  hidden: boolean; // hidden from the rider's profile (others never get these; the rider sees them flagged)
  title: string;
  vehicle: Vehicle;
  startedAtUtc: string;
  role: "hosted" | "joined";
  riders: number;
  place: string | null;
};

// Signed-in riders only; empty when the rider hid their past rides.
export async function fetchPastRides(supabase: SupabaseClient, id: string): Promise<PastRide[]> {
  if (!UUID.test(id)) return [];
  const { data, error } = await supabase.rpc("profile_past_rides", { p_id: id });
  if (error) return [];
  return ((data ?? []) as Row[]).map((r) => ({
    key: String(r.ride_key),
    hidden: Boolean(r.hidden),
    title: String(r.title),
    vehicle: r.vehicle_type as Vehicle,
    startedAtUtc: new Date(String(r.started_at)).toISOString(),
    role: r.role === "joined" ? "joined" : "hosted",
    riders: Number(r.riders),
    place: (r.place_name as string | null) ?? null,
  }));
}

// A rider's upcoming public rides (signed-in riders only; empty for guests).
export type ProfileRide = Pick<Ride, "id" | "title" | "vehicle" | "startsAtUtc" | "timeZone" | "area" | "going">;

export async function fetchProfileRides(supabase: SupabaseClient, id: string): Promise<ProfileRide[]> {
  if (!UUID.test(id)) return [];
  const { data, error } = await supabase.rpc("profile_rides", { p_id: id });
  if (error) return [];
  return ((data ?? []) as Row[]).map((r) => ({
    id: String(r.id),
    title: String(r.title),
    vehicle: r.vehicle_type as Vehicle,
    startsAtUtc: new Date(String(r.starts_at)).toISOString(),
    timeZone: String(r.time_zone),
    area: (r.area_label as string | null) ?? null,
    going: Number(r.going),
  }));
}

// "Sat 20 Dec" in the ride's own time zone (used in link previews).
export function shortDate(ride: Pick<Ride, "startsAtUtc" | "timeZone">) {
  return new Intl.DateTimeFormat("en", { weekday: "short", day: "numeric", month: "short", timeZone: ride.timeZone }).format(
    new Date(ride.startsAtUtc),
  );
}

export function formatRideTime(ride: Pick<Ride, "startsAtUtc" | "timeZone">) {
  const parts = new Intl.DateTimeFormat("en", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: ride.timeZone,
  }).formatToParts(new Date(ride.startsAtUtc));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { time: `${get("hour")}:${get("minute")}`, period: get("dayPeriod").toUpperCase() };
}

// "Today", "Tomorrow" or the weekday, worked out in the ride's own time zone.
export function dayLabel(ride: Pick<Ride, "startsAtUtc" | "timeZone">, now = new Date()) {
  const key = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: ride.timeZone }).format(d);
  const date = new Date(ride.startsAtUtc);
  if (key(date) === key(now)) return "Today";
  if (key(date) === key(new Date(now.getTime() + 86_400_000))) return "Tomorrow";
  return new Intl.DateTimeFormat("en", { weekday: "long", timeZone: ride.timeZone }).format(date);
}

// "Asia/Kuala_Lumpur" -> "Kuala Lumpur"
export function timeZoneCity(timeZone: string) {
  return (timeZone.split("/").pop() ?? timeZone).replace(/_/g, " ");
}

// Starting within the next 2 hours (or began in the last 30 minutes): what Home shows.
export function startsSoon(ride: Pick<Ride, "startsAtUtc">, now = new Date()) {
  const ms = new Date(ride.startsAtUtc).getTime() - now.getTime();
  return ms <= 2 * 3600_000 && ms > -30 * 60_000;
}

// Home's time filter. "soon" is the same 2-hour window Ride Now uses.
export type TimeWindow = "soon" | "today" | "week" | "all";

export function inWindow(ride: Pick<Ride, "startsAtUtc">, window: TimeWindow, now = new Date()) {
  const start = new Date(ride.startsAtUtc).getTime();
  if (start <= now.getTime() - 30 * 60_000) return false; // already well under way
  if (window === "soon") return startsSoon(ride, now);
  if (window === "today") {
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0); // end of today on this phone
    return start < midnight.getTime();
  }
  if (window === "week") return start < now.getTime() + 7 * 86_400_000;
  return true;
}

export function mapLinks(spot: { lat: number; lng: number }, name: string) {
  const ll = `${spot.lat},${spot.lng}`;
  return {
    google: `https://www.google.com/maps/search/?api=1&query=${ll}`,
    waze: `https://waze.com/ul?ll=${ll}&navigate=yes`,
    apple: `https://maps.apple.com/?ll=${ll}&q=${encodeURIComponent(name)}`,
  };
}
