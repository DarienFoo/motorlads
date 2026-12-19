"use client";

import { useEffect, useRef, useState } from "react";
import { DARK_MAP_STYLE, createHtmlPin, googleMapsConfigured, loadGoogleMaps, useMapsAuthFailed } from "@/lib/google-maps";
import type { LatLng } from "@/lib/map";
import { useTheme } from "@/lib/theme";
import { t } from "@/lib/i18n";

// A small map of one ride. Before you've joined it shows the approximate area (a dashed circle);
// afterwards it shows the exact meeting spot. With a route (2 or more stops, joined riders only) it
// shows every stop as a numbered pin joined by a dashed line (a straight line, not the road).
export function PlaceMap({
  point,
  exact,
  label,
  route,
}: {
  point: LatLng;
  exact: boolean;
  label: string;
  route?: LatLng[];
}) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const authFailed = useMapsAuthFailed();
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "no-key" | "failed">(
    googleMapsConfigured ? "loading" : "no-key",
  );

  useEffect(() => {
    if (!googleMapsConfigured || !box.current) return;
    let cancelled = false;
    loadGoogleMaps()
      .then(() => google.maps.importLibrary("maps"))
      .then(() => {
        if (cancelled || !box.current) return;
        setMap(
          new google.maps.Map(box.current, {
            center: point,
            zoom: exact ? 15 : 13,
            disableDefaultUI: true,
            zoomControl: true,
            gestureHandling: "cooperative",
            clickableIcons: false,
          }),
        );
        setStatus("ready");
      })
      .catch(() => !cancelled && setStatus("failed"));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    map?.setOptions({ styles: theme === "dark" ? DARK_MAP_STYLE : [] });
  }, [map, theme]);

  // Pins for every stop. The key makes the effect run again only when the stops really change.
  const routeKey = route && route.length > 1 ? route.map((p) => `${p.lat},${p.lng}`).join("|") : "";
  useEffect(() => {
    if (!map || !routeKey) return;
    const pts = routeKey.split("|").map((s) => {
      const [lat, lng] = s.split(",").map(Number);
      return { lat, lng };
    });
    let cancelled = false;
    const pins: google.maps.OverlayView[] = [];
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#ff6b1a";
    const line = new google.maps.Polyline({
      path: pts,
      map,
      strokeOpacity: 0,
      icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 0.9, strokeColor: accent, scale: 3 }, offset: "0", repeat: "12px" }],
    });
    const bounds = new google.maps.LatLngBounds();
    pts.forEach((p, i) => {
      bounds.extend(p);
      const el = document.createElement("div");
      el.className = "route-pin";
      el.textContent = String(i + 1);
      createHtmlPin(map, p, el).then((pin) => {
        if (cancelled) pin.setMap(null);
        else pins.push(pin);
      });
    });
    map.fitBounds(bounds, 48);
    return () => {
      cancelled = true;
      line.setMap(null);
      pins.forEach((p) => p.setMap(null));
    };
  }, [map, routeKey]);

  useEffect(() => {
    if (!map || routeKey) return;
    let cancelled = false;
    let pin: google.maps.OverlayView | null = null;
    const el = document.createElement("div");
    el.className = exact ? "spot-pin" : "ride-pin";
    el.innerHTML = exact ? "" : `<span class="ride-pin-area"></span>`;
    map.setCenter(point);
    createHtmlPin(map, point, el).then((p) => {
      if (cancelled) p.setMap(null);
      else pin = p;
    });
    return () => {
      cancelled = true;
      pin?.setMap(null);
    };
  }, [map, point, exact, routeKey]);

  return (
    <div className="ride-map relative h-full w-full">
      <div ref={box} role="region" aria-label={label} className={`absolute inset-0 ${authFailed ? "hidden" : ""}`} />
      {(authFailed || (status !== "ready" && status !== "loading")) && (
        <p className="absolute inset-x-6 top-1/3 text-center text-sm font-semibold text-muted">
          {authFailed ? t.map.unavailable : status === "no-key" ? t.map.notSetUp : t.map.failed}
        </p>
      )}
    </div>
  );
}
