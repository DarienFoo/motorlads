"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { PastRide } from "@/lib/rides";
import { t } from "@/lib/i18n";

const rideLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;
const rowBase = "flex min-h-14 items-center gap-3 rounded-[18px] bg-surface px-3.5 py-3 text-surface-fg";

const ACTION_W = 92; // width of the Hide/Show button revealed behind a row
const LONG_PRESS_MS = 450;

const dateFmt = (iso: string) => ({
  day: new Intl.DateTimeFormat("en", { day: "2-digit", timeZone: "UTC" }).format(new Date(iso)),
  month: new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(new Date(iso)).toUpperCase(),
  weekday: new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" }).format(new Date(iso)),
});

function RideRow({ r, dim = false }: { r: PastRide; dim?: boolean }) {
  const d = dateFmt(r.startedAtUtc);
  const fade = dim ? " opacity-60" : "";
  return (
    <>
      <div className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[14px] bg-accent text-[11px] font-bold leading-[14px] text-on-accent${fade}`}>
        <span className="font-display text-base">{d.day}</span>
        {d.month}
      </div>
      <div className={`min-w-0 flex-1${fade}`}>
        <div className="truncate text-[15px] font-bold">{r.title}</div>
        <div className="mt-0.5 truncate text-[13px] text-surface-muted">
          {[d.weekday, r.place, rideLabel[r.vehicle], t.publicProfile.pastRiders(r.riders)].filter(Boolean).join(" · ")}
        </div>
      </div>
      <span className={`rounded-[10px] bg-bg/10 px-2 py-1 text-xs font-bold${fade}`}>
        {r.role === "hosted" ? t.publicProfile.pastHosted : t.publicProfile.pastJoined}
      </span>
    </>
  );
}

// Your own ride: swipe left (or press and hold, or tap the dots) to reveal Hide / Show.
function OwnRow({ r, busy, onToggle }: { r: PastRide; busy: boolean; onToggle: () => void }) {
  const [open, setOpen] = useState(false);
  const [drag, setDrag] = useState<number | null>(null); // live offset while a finger is down
  const start = useRef<{ x: number; y: number; open: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moved = useRef(false);
  const longPressed = useRef(false);
  const onButton = useRef(false); // the gesture began on the dots button: its own click does the toggling

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  function down(e: React.PointerEvent) {
    onButton.current = Boolean((e.target as HTMLElement).closest("button"));
    start.current = { x: e.clientX, y: e.clientY, open };
    moved.current = false;
    longPressed.current = false;
    clear();
    timer.current = setTimeout(() => {
      longPressed.current = true;
      setOpen((o) => !o);
    }, LONG_PRESS_MS);
  }

  function move(e: React.PointerEvent) {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!moved.current && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      clear();
      // A mostly vertical move is the page scrolling: leave it alone.
      if (Math.abs(dy) > Math.abs(dx)) {
        start.current = null;
        return;
      }
      moved.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (moved.current) setDrag(Math.max(-ACTION_W, Math.min(0, (s.open ? -ACTION_W : 0) + dx)));
  }

  function up() {
    clear();
    if (moved.current && drag != null) setOpen(drag < -ACTION_W / 2);
    else if (!longPressed.current && !onButton.current && start.current?.open) setOpen(false); // a tap on an open row closes it
    start.current = null;
    moved.current = false;
    setDrag(null);
  }

  const offset = drag ?? (open ? -ACTION_W : 0);
  const label = r.hidden ? t.publicProfile.pastShow : t.publicProfile.pastHide;

  return (
    <div className="relative overflow-hidden rounded-[18px]">
      <div className="absolute inset-y-0 right-0 flex items-stretch" style={{ width: ACTION_W }}>
        <button
          type="button"
          tabIndex={open ? 0 : -1}
          disabled={busy}
          onClick={() => {
            setOpen(false);
            onToggle();
          }}
          className="w-full bg-fg text-sm font-bold text-bg active:opacity-80 disabled:opacity-60"
        >
          {label}
        </button>
      </div>
      <div
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()}
        className={`${rowBase} relative select-none ${
          drag == null ? "transition-transform duration-200" : ""
        }`}
        style={{ transform: `translateX(${offset}px)`, touchAction: "pan-y" }}
      >
        <RideRow r={r} dim={r.hidden} />
        <button
          type="button"
          aria-label={`${t.publicProfile.pastOptions}: ${r.title}`}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="-mr-1.5 flex h-10 w-8 shrink-0 items-center justify-center rounded-full active:bg-bg/10"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <circle cx="12" cy="5" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="12" cy="19" r="1.8" />
          </svg>
        </button>
      </div>
    </div>
  );
}

// The Past rides list. Other riders just see the rides (the server already left out hidden ones). The
// rider themself can hide single rides; hidden ones move to a "Hidden" group only they can see.
export function PastRidesList({ rides, isMe }: { rides: PastRide[]; isMe: boolean }) {
  const router = useRouter();
  const [hiddenKeys, setHiddenKeys] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);

  if (!isMe) {
    return (
      <div className="flex flex-col gap-2.5">
        {rides.map((r) => (
          <div key={r.key} className={rowBase}>
            <RideRow r={r} />
          </div>
        ))}
      </div>
    );
  }

  const isHidden = (r: PastRide) => hiddenKeys[r.key] ?? r.hidden;
  const visible = rides.filter((r) => !isHidden(r));
  const hidden = rides.filter(isHidden);

  async function toggle(r: PastRide) {
    const next = !isHidden(r);
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().rpc("set_past_ride_hidden", { p_key: r.key, p_hidden: next });
    setBusy(false);
    if (err) {
      console.error("set_past_ride_hidden failed", err);
      setError(`${t.publicProfile.pastFailed} (${err.code || err.message})`);
      return;
    }
    setHiddenKeys((k) => ({ ...k, [r.key]: next }));
    router.refresh(); // the Hosted/Joined totals leave out hidden rides
  }

  return (
    <>
      <div className="flex flex-col gap-2.5">
        {visible.map((r) => (
          <OwnRow key={r.key} r={r} busy={busy} onToggle={() => toggle(r)} />
        ))}
        {visible.length === 0 && <p className="text-sm text-muted">{t.publicProfile.pastAllHidden}</p>}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      {hidden.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={showHidden}
            onClick={() => setShowHidden((v) => !v)}
            className="mt-4 flex min-h-11 w-full items-center text-left text-sm font-bold"
          >
            {t.publicProfile.pastHiddenTitle(hidden.length)}
            <span className={`ml-1.5 inline-block transition-transform ${showHidden ? "rotate-90" : ""}`}>›</span>
          </button>
          {showHidden && (
            <div className="mt-1 flex flex-col gap-2.5">
              {hidden.map((r) => (
                <OwnRow key={r.key} r={r} busy={busy} onToggle={() => toggle(r)} />
              ))}
            </div>
          )}
        </>
      )}
      <p className="mt-3 text-center text-xs text-muted">{t.publicProfile.pastSwipeHint}</p>
    </>
  );
}
