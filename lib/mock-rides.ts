// Sample rides for Home and the Rides tab. Real rides arrive with the rides feature (build step 3).
// Times are stored in UTC and shown in the ride's own time zone, as the real data will be.
export type MockRide = {
  id: string;
  title: string;
  vehicle: "bike" | "car" | "both";
  startsAtUtc: string;
  timeZone: string;
  area: string;
  distanceKm: number;
  going: number;
  // Starts within the next 2 hours (shown on the Home map).
  soon: boolean;
  // The rider has joined this ride (sample data).
  joined?: boolean;
  // Heading for the Rides tab list ("Today", "Saturday"...), worked out in the ride's time zone.
  dayLabel: string;
  // Approximate position on the static map picture (390 x 600 canvas).
  pin: { x: number; y: number };
};

const TZ = "Asia/Kuala_Lumpur";
const KL_OFFSET_MS = 8 * 3600_000; // Kuala Lumpur has no daylight saving.

// The next given weekday (0 = Sunday) at hh:mm Kuala Lumpur time, as a UTC date.
function nextKl(now: Date, weekday: number, hour: number, minute: number) {
  const kl = new Date(now.getTime() + KL_OFFSET_MS);
  let days = (weekday - kl.getUTCDay() + 7) % 7;
  const at = (d: number) =>
    new Date(Date.UTC(kl.getUTCFullYear(), kl.getUTCMonth(), kl.getUTCDate() + d, hour, minute) - KL_OFFSET_MS);
  if (days === 0 && at(0) <= now) days = 7;
  return at(days);
}

function dayLabelFor(date: Date, now: Date, timeZone: string) {
  const key = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(d);
  if (key(date) === key(now)) return "Today";
  if (key(date) === key(new Date(now.getTime() + 86_400_000))) return "Tomorrow";
  return new Intl.DateTimeFormat("en", { weekday: "long", timeZone }).format(date);
}

export function mockRides(now = new Date()): MockRide[] {
  const inMinutes = (m: number) => new Date(now.getTime() + m * 60_000);
  const base = { timeZone: TZ } as const;
  const make = (
    id: string,
    title: string,
    vehicle: MockRide["vehicle"],
    when: Date,
    area: string,
    distanceKm: number,
    going: number,
    soon: boolean,
    pin: MockRide["pin"],
    joined = false,
  ): MockRide => ({
    id,
    title,
    vehicle,
    startsAtUtc: when.toISOString(),
    ...base,
    area,
    distanceKm,
    going,
    soon,
    joined,
    dayLabel: dayLabelFor(when, now, TZ),
    pin,
  });
  return [
    make("m1", "Sunset run to Bukit Tinggi", "bike", inMinutes(40), "Ampang", 4, 6, true, { x: 120, y: 205 }),
    make("m2", "Mamak meet and night cruise", "car", inMinutes(85), "Bangsar", 7, 11, true, { x: 272, y: 255 }),
    make("m3", "Late loop round the city", "both", inMinutes(100), "Bukit Bintang", 3, 3, true, { x: 236, y: 400 }),
    make("m4", "Coffee and cars", "car", inMinutes(115), "Shah Alam", 9, 5, true, { x: 70, y: 438 }),
    make("m5", "Genting breakfast run", "both", nextKl(now, 6, 7, 0), "Gombak", 12, 9, false, { x: 330, y: 120 }, true),
    make("m6", "Port Dickson coast ride", "bike", nextKl(now, 0, 6, 45), "Puchong", 15, 14, false, { x: 40, y: 560 }),
  ];
}

export function formatRideTime(ride: Pick<MockRide, "startsAtUtc" | "timeZone">) {
  const parts = new Intl.DateTimeFormat("en", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: ride.timeZone,
  }).formatToParts(new Date(ride.startsAtUtc));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { time: `${get("hour")}:${get("minute")}`, period: get("dayPeriod").toUpperCase() };
}
