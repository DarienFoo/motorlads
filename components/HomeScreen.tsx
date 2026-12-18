"use client";

import { useEffect, useState } from "react";
import { AvatarLink } from "@/components/AvatarLink";
import { HomeGreeting } from "@/components/HomeGreeting";
import { Icon } from "@/components/Icon";
import { RideCard } from "@/components/RideCard";
import { RideMap } from "@/components/RideMap";
import { RideNowButton } from "@/components/RideNowButton";
import { SheetHandle } from "@/components/SheetHandle";
import { Wordmark } from "@/components/Wordmark";
import { createClient } from "@/lib/supabase/client";
import { readPositionIfAllowed, type LatLng } from "@/lib/map";
import { fetchRides, startsSoon, type Ride } from "@/lib/rides";
import { t } from "@/lib/i18n";

type Filter = "all" | "bike" | "car";
const nextFilter: Record<Filter, Filter> = {
  all: "bike",
  bike: "car",
  car: "all",
};
const filterLabel: Record<Filter, string> = {
  all: t.home.chipVehicles,
  bike: t.ride.bikes,
  car: t.ride.cars,
};

// Home: a map of rides starting in the next 2 hours, with the nearest one in the sheet below.
// Each ride is drawn as an approximate area, never the exact spot.
export function HomeScreen({
  initialRides,
  loadError,
}: {
  initialRides: Ride[];
  loadError: string | null;
}) {
  const [rides, setRides] = useState(initialRides);
  const [me, setMe] = useState<LatLng | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [showList, setShowList] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(true);

  // If location is already allowed, read the position once for this visit and ask for rides with
  // distances. The position is used for this one query and the dot on the map, never stored.
  useEffect(() => {
    let cancelled = false;
    readPositionIfAllowed().then(async (pos) => {
      if (!pos || cancelled) return;
      setMe(pos);
      const res = await fetchRides(createClient(), pos);
      if (!cancelled && !res.error) setRides(res.rides);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const now = new Date();
  const soon = rides.filter(
    (r) =>
      startsSoon(r, now) &&
      (filter === "all" || r.vehicle === filter || r.vehicle === "both"),
  );
  const selected = soon.find((r) => r.id === picked) ?? soon[0];

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden">
      <div className="relative flex-1">
        <RideMap
          rides={soon}
          selectedId={selected?.id}
          onSelect={setPicked}
          me={me}
          padding={{ top: 160, bottom: 50, left: 50, right: 50 }}
        />
        {/* Fade so the header stays readable over the map */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[calc(150px+env(safe-area-inset-top))]"
          style={{
            background:
              "linear-gradient(180deg, var(--bg) 0%, color-mix(in srgb, var(--bg) 80%, transparent) 45%, transparent 100%)",
          }}
        />
        <header className="pointer-events-none absolute inset-x-5 top-[calc(1.5rem+env(safe-area-inset-top))] flex items-center justify-between">
          <Wordmark size="sm" />
          <span className="pointer-events-auto">
            <AvatarLink />
          </span>
        </header>
        <div className="absolute left-5 top-[calc(84px+env(safe-area-inset-top))] flex gap-2">
          <span className="inline-flex h-9 items-center rounded-full bg-accent px-3.5 text-[13px] font-bold text-on-accent">
            {t.home.chipTime}
          </span>
          <button
            type="button"
            onClick={() => setFilter(nextFilter[filter])}
            aria-label={t.home.filterLabel(filterLabel[filter])}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-[13px] font-semibold text-surface-fg"
          >
            <Icon name={filter === "car" ? "car" : "bike"} size={16} />
            {filterLabel[filter]}
          </button>
        </div>
      </div>

      <section className="relative z-10 rounded-t-3xl bg-bg px-5 pb-3.5 shadow-[0_-8px_24px_rgba(0,0,0,0.3)]">
        <SheetHandle open={sheetOpen} onChange={setSheetOpen} />
        {/* Collapsing hides the ride info and leaves the handle and Ride Now, so the map gets the room */}
        <div
          inert={!sheetOpen}
          className={`grid transition-[grid-template-rows,opacity] duration-200 ${sheetOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
        >
          <div className="min-h-0 overflow-hidden">
            {loadError ? (
              <p
                role="alert"
                className="pb-2 text-sm font-semibold text-danger"
              >
                {t.home.loadFailed}{" "}
                <span className="font-normal opacity-70">({loadError})</span>
              </p>
            ) : soon.length > 0 ? (
              <>
                <div className="mb-3 flex items-baseline justify-between gap-3">
                  <HomeGreeting count={soon.length} />
                  <button
                    type="button"
                    onClick={() => setShowList((v) => !v)}
                    className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-[3px]"
                  >
                    {showList ? t.home.seeMap : t.home.seeList}
                  </button>
                </div>
                {showList ? (
                  <div className="flex max-h-[30vh] flex-col gap-2.5 overflow-y-auto">
                    {soon.map((r) => (
                      <RideCard key={r.id} ride={r} />
                    ))}
                  </div>
                ) : (
                  <RideCard ride={selected} highlight />
                )}
              </>
            ) : (
              <div className="flex flex-col items-start gap-2 pb-1.5">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-surface-fg">
                  <Icon name="flag" size={26} />
                </span>
                <h2
                  className="font-display text-2xl font-extrabold"
                  style={{ fontStretch: "112%" }}
                >
                  {t.home.quiet}
                </h2>
                <p className="text-sm leading-[21px] text-muted">
                  {t.home.quietBody}
                </p>
              </div>
            )}
          </div>
        </div>
        <div className={sheetOpen ? "pt-3.5" : "pt-1"}>
          <RideNowButton soon={soon} />
        </div>
      </section>
    </div>
  );
}
