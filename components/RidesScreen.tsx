"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { RideCard } from "@/components/RideCard";
import { createClient } from "@/lib/supabase/client";
import { readPositionIfAllowed } from "@/lib/map";
import { dayLabel, fetchRides, type Ride } from "@/lib/rides";
import { t } from "@/lib/i18n";

type Tab = "nearby" | "going" | "mine";
const tabs: Tab[] = ["nearby", "going", "mine"];

// Rides tab. Nearby = every upcoming public ride (yours and ones you joined included, with a tick),
// soonest first. If location is already allowed, the phone's position is read once to show distances;
// it is never stored. Going = rides you joined, Mine = rides you started (private ones show up here).
export function RidesScreen({ rides: initialRides, loadError }: { rides: Ride[]; loadError: string | null }) {
  const [tab, setTab] = useState<Tab>("nearby");
  const [rides, setRides] = useState(initialRides);

  useEffect(() => {
    let cancelled = false;
    readPositionIfAllowed().then(async (pos) => {
      if (!pos || cancelled) return;
      const res = await fetchRides(createClient(), pos);
      if (!cancelled && !res.error) setRides(res.rides);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const list =
    tab === "nearby"
      ? rides.filter((r) => r.visibility === "public")
      : tab === "going"
        ? rides.filter((r) => r.joined && !r.mine)
        : rides.filter((r) => r.mine);
  const labelled = list.map((r) => ({ ride: r, day: dayLabel(r) }));
  const days = [...new Set(labelled.map((x) => x.day))];
  const [emptyTitle, emptyBody] = t.rides.empty[tab];

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pb-4 pt-[calc(1.5rem+env(safe-area-inset-top))]">
        <h1 className="font-display text-[30px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
          {t.rides.title}
        </h1>
        <Link
          href="/rides/new"
          className="inline-flex h-11 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-bold text-on-accent active:scale-[0.98]"
        >
          <Icon name="plus" size={18} strokeWidth={3} />
          {t.rides.newRide}
        </Link>
      </div>
      {loadError && (
        <p role="alert" className="px-5 pb-2 text-sm font-semibold text-danger">
          {t.home.loadFailed} <span className="font-normal opacity-70">({loadError})</span>
        </p>
      )}
      <div className="px-5">
        <div role="group" aria-label={t.rides.tabsLabel} className="flex gap-1 rounded-[14px] bg-surface p-1">
          {tabs.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={tab === k}
              onClick={() => setTab(k)}
              className={`h-10 flex-1 rounded-[10px] text-sm font-bold ${
                tab === k ? "bg-accent text-on-accent" : "text-surface-muted"
              }`}
            >
              {t.rides[k]}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-5 pb-5 pt-2">
        {list.length > 0 ? (
          <>
            {days.map((day) => (
              <section key={day}>
                <h2 className="mb-2 mt-[18px] text-xs font-bold uppercase tracking-[0.06em] text-muted">{day}</h2>
                <div className="flex flex-col gap-2.5">
                  {labelled
                    .filter((x) => x.day === day)
                    .map((x) => (
                      <RideCard key={x.ride.id} ride={x.ride} />
                    ))}
                </div>
              </section>
            ))}
          </>
        ) : (
          <div className="mt-6 flex flex-col items-start gap-2">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-surface-fg">
              <Icon name={tab === "mine" ? "flag" : "bike"} size={26} />
            </span>
            <h2 className="font-display text-2xl font-extrabold" style={{ fontStretch: "112%" }}>
              {emptyTitle}
            </h2>
            <p className="mb-3 text-sm leading-[21px] text-muted">{emptyBody}</p>
            {tab === "going" && (
              <button
                type="button"
                onClick={() => setTab("nearby")}
                className="h-12 rounded-2xl border-[1.5px] border-line px-5 text-sm font-bold"
              >
                {t.rides.seeNearby}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
