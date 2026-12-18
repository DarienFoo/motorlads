"use client";

import { useEffect, useRef, useState } from "react";
import { DARK_MAP_STYLE, LIGHT_MAP_STYLE, createHtmlPin, googleMapsConfigured, loadGoogleMaps, useMapsAuthFailed } from "@/lib/google-maps";
import { DEFAULT_CENTER, DEFAULT_ZOOM, type LatLng } from "@/lib/map";
import { formatRideTime, type Ride } from "@/lib/rides";
import { useTheme } from "@/lib/theme";
import { t } from "@/lib/i18n";

type Padding = { top: number; bottom: number; left: number; right: number };

// A real Google map you can drag and pinch. Each ride is a dashed circle (an approximate
// area, never the exact meeting point) with its start time. Your own position, if shared for
// this visit, is a dot. One map load is counted per page view, not per pan or zoom.
export function RideMap({
  rides,
  selectedId,
  onSelect,
  me,
  padding = { top: 150, bottom: 40, left: 40, right: 40 },
}: {
  rides: Ride[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  me?: LatLng | null;
  padding?: Padding;
}) {
  const theme = useTheme();
  const authFailed = useMapsAuthFailed();
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "no-key" | "failed">(
    googleMapsConfigured ? "loading" : "no-key",
  );
  const pins = useRef<google.maps.OverlayView[]>([]);
  const meDot = useRef<google.maps.OverlayView | null>(null);
  const select = useRef(onSelect);
  const pad = useRef(padding);

  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!googleMapsConfigured || !box.current) return;
    let cancelled = false;
    loadGoogleMaps()
      .then(() => google.maps.importLibrary("maps"))
      .then(() => {
        if (cancelled || !box.current) return;
        const m = new google.maps.Map(box.current, {
          center: DEFAULT_CENTER,
          zoom: DEFAULT_ZOOM,
          disableDefaultUI: true,
          gestureHandling: "greedy",
          clickableIcons: false,
          keyboardShortcuts: false,
        });
        setMap(m);
        setStatus("ready");
      })
      .catch(() => !cancelled && setStatus("failed"));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    map?.setOptions({ styles: theme === "dark" ? DARK_MAP_STYLE : LIGHT_MAP_STYLE });
  }, [map, theme]);

  // Fit the map to the rides when the set of rides changes (not when you tap one).
  const key = rides.map((r) => r.id).join(",");
  useEffect(() => {
    if (!map) return;
    const points: google.maps.LatLngLiteral[] = rides.map((r) => ({ lat: r.lat, lng: r.lng }));
    if (me) points.push(me);
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setCenter(points[0]);
      map.setZoom(13);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    points.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, pad.current);
    google.maps.event.addListenerOnce(map, "idle", () => {
      if ((map.getZoom() ?? 0) > 14) map.setZoom(14);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key, me?.lat, me?.lng]);

  useEffect(() => {
    if (!map) return;
    let cancelled = false;
    pins.current.forEach((p) => p.setMap(null));
    pins.current = [];
    rides.forEach(async (ride) => {
      const { time, period } = formatRideTime(ride);
      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", `${ride.title}, ${time} ${period}${ride.area ? `, ${ride.area}` : ""}`);
      el.className = "ride-pin";
      el.dataset.selected = ride.id === selectedId ? "true" : "false";
      el.innerHTML = `<span class="ride-pin-area"></span><span class="ride-pin-dot">${time}</span>`;
      el.addEventListener("click", () => select.current?.(ride.id));
      const pin = await createHtmlPin(map, { lat: ride.lat, lng: ride.lng }, el);
      if (cancelled) pin.setMap(null);
      else pins.current.push(pin);
    });
    return () => {
      cancelled = true;
    };
  }, [map, rides, selectedId]);

  useEffect(() => {
    if (!map) return;
    let cancelled = false;
    meDot.current?.setMap(null);
    meDot.current = null;
    if (!me) return;
    const el = document.createElement("div");
    el.className = "me-dot";
    createHtmlPin(map, me, el).then((pin) => {
      if (cancelled) pin.setMap(null);
      else meDot.current = pin;
    });
    return () => {
      cancelled = true;
    };
  }, [map, me]);

  return (
    <div className="ride-map absolute inset-0">
      <div ref={box} role="region" aria-label={t.home.mapLabel} className={`absolute inset-0 ${authFailed ? "hidden" : ""}`} />
      {(authFailed || status !== "ready") && (
        <p className="absolute inset-x-6 top-1/3 text-center text-sm font-semibold text-muted">
          {authFailed
            ? t.map.unavailable
            : status === "loading"
              ? ""
              : status === "no-key"
                ? t.map.notSetUp
                : t.map.failed}
        </p>
      )}
    </div>
  );
}
