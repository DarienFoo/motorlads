// Sample rides for the Home screen. Real rides arrive with the rides feature (build step 3).
// Times are stored in UTC and shown in the ride's own time zone, as the real data will be.
export type MockRide = {
  id: string;
  title: string;
  vehicle: "bike" | "car" | "both";
  startsAtUtc: string;
  timeZone: string;
  distanceKm: number;
  going: number;
  // Approximate position on the static map picture (390 x 600 canvas).
  pin: { x: number; y: number };
};

export function mockRides(now = new Date()): MockRide[] {
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
  return [
    { id: "m1", title: "Sunset run to Bukit Tinggi", vehicle: "bike", startsAtUtc: at(40), timeZone: "Asia/Kuala_Lumpur", distanceKm: 4, going: 6, pin: { x: 120, y: 205 } },
    { id: "m2", title: "Mamak meet and night cruise", vehicle: "car", startsAtUtc: at(85), timeZone: "Asia/Kuala_Lumpur", distanceKm: 7, going: 11, pin: { x: 272, y: 255 } },
    { id: "m3", title: "Cameron Highlands weekend", vehicle: "both", startsAtUtc: at(100), timeZone: "Asia/Kuala_Lumpur", distanceKm: 9, going: 3, pin: { x: 236, y: 400 } },
    { id: "m4", title: "Coffee and chat at the dam", vehicle: "bike", startsAtUtc: at(115), timeZone: "Asia/Kuala_Lumpur", distanceKm: 11, going: 5, pin: { x: 70, y: 438 } },
  ];
}

export function formatRideTime(ride: MockRide) {
  const parts = new Intl.DateTimeFormat("en", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: ride.timeZone,
  }).formatToParts(new Date(ride.startsAtUtc));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { time: `${get("hour")}:${get("minute")}`, period: get("dayPeriod").toUpperCase() };
}
