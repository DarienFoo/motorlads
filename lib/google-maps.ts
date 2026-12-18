import { useSyncExternalStore } from "react";

// Loads the Google Maps JavaScript API once, in the browser. The key is a browser key: lock it
// to our domains in Google Cloud (see README) and cap daily usage there.
const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

export const googleMapsConfigured = Boolean(KEY);

let loading: Promise<void> | null = null;

// Google calls window.gm_authFailure when the key is rejected (wrong website restriction, API not
// enabled, billing off). It then draws its own "Oops! Something went wrong" over the map, so we
// remember it and let each map swap that for our own message instead.
let authFailed = false;
const authListeners = new Set<() => void>();
export function subscribeMapsAuthFailure(cb: () => void) {
  authListeners.add(cb);
  return () => authListeners.delete(cb);
}
export const mapsAuthFailed = () => authFailed;
export function useMapsAuthFailed() {
  return useSyncExternalStore(subscribeMapsAuthFailure, mapsAuthFailed, () => false);
}

export function loadGoogleMaps(): Promise<void> {
  if (!KEY) return Promise.reject(new Error("no-key"));
  if (typeof window === "undefined") return Promise.reject(new Error("server"));
  if (typeof window.google?.maps?.importLibrary === "function") return Promise.resolve();
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(KEY)}&v=weekly&loading=async&callback=__mlMapsReady`;
      s.async = true;
      (window as unknown as Record<string, unknown>).__mlMapsReady = () => resolve();
      (window as unknown as Record<string, unknown>).gm_authFailure = () => {
        authFailed = true;
        console.error("Google Maps rejected the key. Check its website restrictions, enabled APIs and billing (see README).");
        authListeners.forEach((cb) => cb());
      };
      s.onerror = () => {
        loading = null;
        reject(new Error("load-failed"));
      };
      document.head.appendChild(s);
    });
  }
  return loading;
}

// A map pin drawn as plain HTML (so it can look like our design), placed by Google's overlay.
export async function createHtmlPin(
  map: google.maps.Map,
  position: google.maps.LatLngLiteral,
  element: HTMLElement,
) {
  await google.maps.importLibrary("maps");
  class HtmlPin extends google.maps.OverlayView {
    onAdd() {
      this.getPanes()?.overlayMouseTarget.appendChild(element);
    }
    draw() {
      const p = this.getProjection()?.fromLatLngToDivPixel(new google.maps.LatLng(position));
      if (p) {
        element.style.left = `${p.x}px`;
        element.style.top = `${p.y}px`;
      }
    }
    onRemove() {
      element.remove();
    }
  }
  const pin = new HtmlPin();
  pin.setMap(map);
  return pin;
}

// A quiet dark look for dark mode (Google's own "night" palette, trimmed).
export const DARK_MAP_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#1a1e23" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#1a1e23" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8d949c" }] },
  { featureType: "administrative", elementType: "geometry", stylers: [{ color: "#2a2e35" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#323843" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#252a31" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#3d4450" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#14212b" }] },
  { featureType: "landscape.natural", elementType: "geometry", stylers: [{ color: "#15231d" }] },
];

// Keep shop and venue icons off the map so our ride pins stand out.
export const LIGHT_MAP_STYLE: google.maps.MapTypeStyle[] = [
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
];
