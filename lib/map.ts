// Shared map settings. Maps and place search come from Google (see CLAUDE.md).
// Where an empty map starts when there is no ride and no position to centre on (Kuala Lumpur).
export const DEFAULT_CENTER = { lat: 3.139, lng: 101.6869 };
export const DEFAULT_ZOOM = 11;

export type LatLng = { lat: number; lng: number };

// Reads the phone's position ONCE, only if the rider has already allowed location. The result is
// used on screen for this visit and is never stored or sent anywhere except as a parameter to a
// nearby-rides query (see Location in CLAUDE.md).
export async function readPositionIfAllowed(): Promise<LatLng | null> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator) || !navigator.permissions) return null;
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    if (status.state !== "granted") return null;
  } catch {
    return null;
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { timeout: 8_000, maximumAge: 60_000 },
    );
  });
}

// Reads the phone's position ONCE because the rider tapped "Use my current location" or opened the
// map picker. It only sets where this ride meets; it is never stored on the rider. Asks for
// permission if needed. null if it was refused or timed out.
export async function readPositionNow(timeout = 8_000): Promise<LatLng | null> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout, maximumAge: 0 },
    );
  });
}
