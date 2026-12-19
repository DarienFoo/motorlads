"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { createClient } from "@/lib/supabase/client";
import { mapLinks, routeStates, type RouteStop } from "@/lib/rides";
import { t } from "@/lib/i18n";

const nav = "flex h-10 items-center justify-center rounded-[12px] border-[1.5px] border-line px-1 text-center text-[12px] font-bold";

// The ride's stops in order (meetup first, destination last), with where the group is right now.
// Only shown to the organiser and riders who joined. The host taps Arrived and Departed; nothing
// here reads anyone's position. Riders see the ticks update.
export function RouteCard({
  rideId,
  timeZone,
  startsAtUtc,
  route,
  mine,
  cancelled,
}: {
  rideId: string;
  timeZone: string;
  startsAtUtc: string;
  route: RouteStop[];
  mine: boolean;
  cancelled: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opened] = useState(() => Date.now());

  const states = routeStates(route);
  const single = route.length === 1;
  // Taps open 3 hours before the start (the server enforces the same).
  const hostCanTap = mine && !cancelled && opened >= new Date(startsAtUtc).getTime() - 3 * 3600_000;

  let lastArrived = -1;
  route.forEach((s, i) => {
    if (s.arrivedAt) lastArrived = i;
  });

  const clock = (iso: string) =>
    new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(iso));

  const here = states.indexOf("here");
  let summary: string;
  if (lastArrived < 0) summary = t.route.notStarted;
  else if (here >= 0) summary = t.route.at(route[here].name ?? "");
  else if (lastArrived === route.length - 1) summary = t.route.complete;
  else summary = t.route.heading(route[lastArrived].name ?? "", route[lastArrived + 1].name ?? "");

  async function tap(seq: number, action: "arrived" | "departed" | "reset") {
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().rpc("ride_stop_status", { p_id: rideId, p_seq: seq, p_action: action });
    setBusy(false);
    if (err) {
      console.error("ride_stop_status failed", err);
      setError(`${t.route.failed} (${err.code || err.message})`);
      return;
    }
    router.refresh();
  }

  return (
    <div className="mt-4 rounded-[18px] bg-surface p-4 text-surface-fg">
      <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-surface-muted">
        {single ? t.rideDetail.meetingSpot : t.route.title}
      </div>
      {!single && (
        <p role="status" aria-live="polite" className="mt-1 text-[15px] font-bold">
          {summary}
        </p>
      )}
      {hostCanTap && <p className="mt-1 text-[13px] leading-[19px] text-surface-muted">{t.route.hostHint}</p>}

      <ol className="mt-3">
        {route.map((s, i) => {
          const state = states[i];
          const last = i === route.length - 1;
          const label = single ? null : i === 0 ? t.route.meetup : last ? t.route.destination : t.route.stopN(i + 1);
          const links = s.point ? mapLinks(s.point, s.name ?? "") : null;
          return (
            <li key={s.seq} className={`relative ${single ? "" : "pl-11"} ${last ? "" : "pb-5"}`}>
              {!single && (
                <>
                  {!last && <span aria-hidden className="absolute bottom-0 left-[13px] top-8 w-0.5 bg-line" />}
                  <span
                    aria-hidden
                    className={`absolute left-0 top-0 flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold ${
                      state === "done"
                        ? "bg-ok text-white"
                        : state === "here"
                          ? "bg-accent text-on-accent"
                          : state === "next"
                            ? "border-2 border-accent"
                            : "border-2 border-line text-surface-muted"
                    }`}
                  >
                    {state === "done" ? <Icon name="check" size={14} strokeWidth={3} /> : i + 1}
                  </span>
                </>
              )}
              {label && <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-surface-muted">{label}</div>}
              <b className="block text-base">{s.name}</b>
              {s.address && <span className="block text-[13px] text-surface-muted">{s.address}</span>}
              {(s.arrivedAt || s.departedAt) && (
                <span className="mt-0.5 block text-[13px] font-semibold">
                  {[s.arrivedAt && t.route.arrivedAt(clock(s.arrivedAt)), s.departedAt && t.route.leftAt(clock(s.departedAt))]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              )}
              {links && (
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {(
                    [
                      [t.rideDetail.googleMaps, links.google],
                      [t.rideDetail.waze, links.waze],
                      [t.rideDetail.appleMaps, links.apple],
                    ] as const
                  ).map(([name, href]) => (
                    <a key={name} href={href} target="_blank" rel="noopener noreferrer" className={nav}>
                      {name}
                    </a>
                  ))}
                </div>
              )}
              {hostCanTap && (
                <div className="mt-2.5 flex gap-2">
                  {state === "here" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => tap(s.seq, "departed")}
                      className="flex h-11 flex-1 items-center justify-center rounded-[12px] bg-accent text-sm font-bold text-on-accent active:scale-[0.98] disabled:opacity-60"
                    >
                      {t.route.departed}
                    </button>
                  ) : (
                    !s.arrivedAt && state !== "done" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => tap(s.seq, "arrived")}
                        className={`flex h-11 flex-1 items-center justify-center rounded-[12px] text-sm font-bold active:scale-[0.98] disabled:opacity-60 ${
                          state === "next" ? "bg-accent text-on-accent" : "border-[1.5px] border-line"
                        }`}
                      >
                        {t.route.arrived}
                      </button>
                    )
                  )}
                  {i === lastArrived && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => tap(s.seq, "reset")}
                      className="flex h-11 items-center justify-center rounded-[12px] border-[1.5px] border-line px-4 text-sm font-bold active:scale-[0.98] disabled:opacity-60"
                    >
                      {t.route.undo}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {error && (
        <p role="alert" className="mt-2 text-[13px] font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
