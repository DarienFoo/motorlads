"use client";

import { useEffect, useRef, useState } from "react";
import { DARK_MAP_STYLE, googleMapsConfigured, loadGoogleMaps, useMapsAuthFailed } from "@/lib/google-maps";
import { DEFAULT_CENTER, readPositionIfAllowed, readPositionNow, type LatLng } from "@/lib/map";
import { useTheme } from "@/lib/theme";
import { Icon } from "@/components/Icon";
import { t } from "@/lib/i18n";

export type MeetPoint = {
  lat: number;
  lng: number;
  placeName: string;
  placeAddress: string | null;
  placeId: string | null;
  area: string | null;
};

type Suggestion = { id: string; main: string; secondary: string; prediction: google.maps.places.PlacePrediction };

function areaFrom(components: google.maps.places.AddressComponent[] | undefined) {
  const find = (type: string) => components?.find((c) => c.types.includes(type))?.longText ?? null;
  return (
    find("sublocality_level_1") ?? find("sublocality") ?? find("neighborhood") ?? find("locality") ?? find("administrative_area_level_2")
  );
}

// "Where do we meet?": search Google Places, then move the map so the pin sits on the exact
// spot. If the place isn't listed, skip the search, move the map and type a name instead.
// The map is only for choosing the spot: where the rider IS is never read here beyond centring
// the map (and only if location is already allowed).
export function MeetPointPicker({
  value,
  onChange,
  error,
  label = t.createRide.meetPoint,
  idPrefix = "meet",
}: {
  value: MeetPoint | null;
  onChange: (v: MeetPoint | null) => void;
  error: boolean;
  label?: string;
  idPrefix?: string;
}) {
  const theme = useTheme();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locFailed, setLocFailed] = useState(false);
  // Where the map opens when the rider chose "on the map" or "my current location" (kept in memory only).
  const startRef = useRef<LatLng | null>(null);
  const [manual, setManual] = useState(false);
  // The pin is locked once a spot is chosen: the map ignores touches (so the page scrolls normally and
  // the spot can't be nudged by accident) until the rider taps "Adjust pin". Editing a ride starts locked.
  const [locked, setLocked] = useState(Boolean(value));
  const lockedRef = useRef(locked);
  const [manualName, setManualName] = useState("");
  const [bias, setBias] = useState<LatLng>(DEFAULT_CENTER);
  const authFailed = useMapsAuthFailed();
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const token = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const valueRef = useRef(value);
  // When editing, start from the ride's saved spot so the first map "idle" doesn't blank its name.
  const placeRef = useRef<{ placeId: string | null; name: string; address: string | null; area: string | null }>({
    placeId: value?.placeId ?? null,
    name: value?.placeName ?? "",
    address: value?.placeAddress ?? null,
    area: value?.area ?? null,
  });

  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
    valueRef.current = value;
    lockedRef.current = locked;
  }, [onChange, value, locked]);

  // Centre searches and the empty map on the rider if location is already allowed.
  useEffect(() => {
    readPositionIfAllowed().then((p) => p && setBias(p));
  }, []);

  const showMap = Boolean(value) || manual;

  // Create the map when it's first needed.
  useEffect(() => {
    if (!showMap || !googleMapsConfigured || !box.current || map) return;
    let cancelled = false;
    loadGoogleMaps()
      .then(() => google.maps.importLibrary("maps"))
      .then(() => {
        if (cancelled || !box.current) return;
        const start = valueRef.current ?? startRef.current ?? bias;
        const m = new google.maps.Map(box.current, {
          center: { lat: start.lat, lng: start.lng },
          zoom: valueRef.current || startRef.current ? 17 : 15,
          disableDefaultUI: true,
          zoomControl: true,
          gestureHandling: "greedy",
          clickableIcons: false,
        });
        // The pin is fixed in the middle; the rider moves the map under it.
        m.addListener("idle", () => {
          const c = m.getCenter();
          // While locked the spot never changes, whatever the map does (resize, zoom, re-centre).
          if (!c || lockedRef.current) return;
          const p = placeRef.current;
          onChangeRef.current({
            lat: c.lat(),
            lng: c.lng(),
            placeName: p.name,
            placeAddress: p.address,
            placeId: p.placeId,
            area: p.area,
          });
        });
        setMap(m);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showMap]);

  useEffect(() => {
    map?.setOptions({ styles: theme === "dark" ? DARK_MAP_STYLE : [] });
  }, [map, theme]);

  useEffect(() => {
    map?.setOptions({ gestureHandling: locked ? "none" : "greedy", zoomControl: !locked });
  }, [map, locked]);

  // Search as the rider types (a short pause between keystrokes keeps usage low).
  const searchable = googleMapsConfigured && query.trim().length >= 2;
  useEffect(() => {
    if (!searchable) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        await loadGoogleMaps();
        const lib = (await google.maps.importLibrary("places")) as google.maps.PlacesLibrary;
        token.current ??= new lib.AutocompleteSessionToken();
        const { suggestions: found } = await lib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: query.trim(),
          sessionToken: token.current,
          locationBias: { center: { lat: bias.lat, lng: bias.lng }, radius: 50_000 },
        });
        if (cancelled) return;
        setSuggestions(
          found
            .map((s) => s.placePrediction)
            .filter((p): p is google.maps.places.PlacePrediction => Boolean(p))
            .slice(0, 5)
            .map((p) => ({
              id: p.placeId,
              main: p.mainText?.text ?? p.text.text,
              secondary: p.secondaryText?.text ?? "",
              prediction: p,
            })),
        );
      } catch (e) {
        // Don't hide this: "no matches" would look like the place doesn't exist.
        console.error("Places search failed", e);
        if (!cancelled) {
          setSuggestions([]);
          setSearchError(e instanceof Error ? e.message.slice(0, 120) : "unknown");
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, bias, searchable]);
  const shown = searchable ? suggestions : [];

  async function pick(s: Suggestion) {
    setSuggestions([]);
    const place = s.prediction.toPlace();
    await place.fetchFields({ fields: ["id", "formattedAddress", "location", "addressComponents"] });
    token.current = null; // a pick ends the search session
    if (!place.location) return;
    placeRef.current = {
      placeId: place.id ?? s.id,
      name: s.main,
      address: place.formattedAddress ?? (s.secondary || null),
      area: areaFrom(place.addressComponents),
    };
    setQuery("");
    setManual(false);
    const next: MeetPoint = {
      lat: place.location.lat(),
      lng: place.location.lng(),
      placeName: s.main,
      placeAddress: placeRef.current.address,
      placeId: placeRef.current.placeId,
      area: placeRef.current.area,
    };
    valueRef.current = next;
    onChange(next);
    lockedRef.current = true;
    setLocked(true);
    if (map) {
      map.setCenter({ lat: next.lat, lng: next.lng });
      map.setZoom(17);
    }
  }

  function startManual(center: LatLng | null) {
    startRef.current = center;
    placeRef.current = { placeId: null, name: "", address: null, area: null };
    setManual(true);
    setManualName("");
    setLocked(false); // the rider still has to put the pin on the spot
    // With a known position the spot is set straight away; the rider can still drag the map.
    onChange(
      center ? { lat: center.lat, lng: center.lng, placeName: "", placeAddress: null, placeId: null, area: null } : null,
    );
  }

  // Both buttons read the phone's position once. "Use my current location" needs it; "Choose on
  // the map" opens there if it can and otherwise at the default area.
  async function openMap(needPosition: boolean) {
    setLocFailed(false);
    setLocating(true);
    const pos = await readPositionNow(needPosition ? 10_000 : 6_000);
    setLocating(false);
    if (!pos && needPosition) {
      setLocFailed(true);
      return;
    }
    startManual(pos ?? (needPosition ? null : bias === DEFAULT_CENTER ? null : bias));
  }

  function clear() {
    startRef.current = null;
    placeRef.current = { placeId: null, name: "", address: null, area: null };
    setManual(false);
    setMap(null);
    setLocked(false);
    onChange(null);
  }

  function rename(name: string) {
    setManualName(name);
    placeRef.current = { ...placeRef.current, name };
    if (value) onChange({ ...value, placeName: name });
  }

  if (!googleMapsConfigured) {
    return <p className="text-sm font-semibold text-danger">{t.createRide.mapNeeded}</p>;
  }
  if (authFailed) {
    return <p className="text-sm font-semibold text-danger">{t.map.unavailable}</p>;
  }

  return (
    <div>
      {!showMap && (
        <>
          <label htmlFor={`${idPrefix}-search`} className="block text-[11px] font-bold uppercase tracking-[0.06em] text-surface-muted">
            {label}
          </label>
          <input
            id={`${idPrefix}-search`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.createRide.searchPlace}
            autoComplete="off"
            className="block w-full bg-transparent py-0.5 text-base font-medium outline-none placeholder:text-surface-muted"
          />
          {shown.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => pick(s)}
              className="flex min-h-11 w-full flex-col items-start border-t border-surface-fg/10 py-2.5 text-left"
            >
              <b className="font-semibold">{s.main}</b>
              {s.secondary && <span className="text-[13px] text-surface-muted">{s.secondary}</span>}
            </button>
          ))}
          {searchable && !searching && searchError && (
            <p role="alert" className="border-t border-surface-fg/10 pt-2.5 text-[13px] font-semibold text-danger">
              {t.createRide.searchFailed} <span className="font-normal opacity-70">({searchError})</span>
            </p>
          )}
          {searchable && !searching && !searchError && shown.length === 0 && (
            <p className="border-t border-surface-fg/10 pt-2.5 text-[13px] text-surface-muted">{t.createRide.noResults}</p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={locating}
              onClick={() => openMap(true)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[13px] font-bold text-on-accent disabled:opacity-60"
            >
              <Icon name="pin" size={16} />
              {locating ? t.createRide.locating : t.createRide.useCurrent}
            </button>
            <button
              type="button"
              disabled={locating}
              onClick={() => openMap(false)}
              className="inline-flex min-h-10 items-center rounded-full border-[1.5px] border-line px-3 text-[13px] font-semibold disabled:opacity-60"
            >
              {t.createRide.useMyPlace}
            </button>
          </div>
          {locFailed && (
            <p role="alert" className="mt-2 text-[13px] font-semibold text-danger">
              {t.createRide.locationFailed}
            </p>
          )}
        </>
      )}

      {showMap && (
        <>
          <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-surface-muted">{label}</div>
          {manual ? (
            <input
              aria-label={t.createRide.placeName}
              value={manualName}
              onChange={(e) => rename(e.target.value)}
              placeholder={t.createRide.placeNamePlaceholder}
              maxLength={120}
              className="mt-1 block w-full bg-transparent py-0.5 text-base font-medium outline-none placeholder:text-surface-muted"
            />
          ) : (
            <>
              <b className="mt-1 block text-base">{value?.placeName}</b>
              <span className="block text-[13px] text-surface-muted">
                {[value?.area, t.createRide.onlyJoiners].filter(Boolean).join(" · ")}
              </span>
            </>
          )}
          <p className="mt-2 text-[13px] text-surface-muted">{locked ? t.createRide.pinLockedHint : t.createRide.pinHint}</p>
          <div className="relative mt-2 h-[220px] overflow-hidden rounded-[14px]">
            <div ref={box} role="region" aria-label={label} className="absolute inset-0" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full text-accent drop-shadow">
              <Icon name="pin" size={40} />
            </div>
            {/* While locked this sits over the map so touches never reach it and the page scrolls normally. */}
            {locked && <div aria-hidden data-testid="pin-lock" className="absolute inset-0" />}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {locked ? (
              <button
                type="button"
                onClick={() => setLocked(false)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border-[1.5px] border-line px-3.5 text-[13px] font-semibold"
              >
                <Icon name="lock" size={15} />
                {t.createRide.adjustPin}
              </button>
            ) : (
              <button
                type="button"
                disabled={!value}
                onClick={() => setLocked(true)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[13px] font-bold text-on-accent disabled:opacity-60"
              >
                <Icon name="check" size={15} strokeWidth={3} />
                {t.createRide.lockPin}
              </button>
            )}
            <button
              type="button"
              onClick={clear}
              className="inline-flex min-h-10 items-center rounded-full border-[1.5px] border-line px-3 text-[13px] font-semibold"
            >
              {t.createRide.change}
            </button>
          </div>
        </>
      )}
      {error && <p className="mt-2 text-[13px] font-semibold text-danger">{t.createRide.meetError}</p>}
    </div>
  );
}
