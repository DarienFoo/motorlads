"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { MeetPointPicker, type MeetPoint } from "@/components/MeetPointPicker";
import { t } from "@/lib/i18n";

export const MAX_EXTRA_STOPS = 6;

const small =
  "flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-line active:scale-95 disabled:opacity-30";

// The stops after the meetup, in order. The last one is the destination. Each stop is picked in a
// sheet with the same search-and-pin picker the meet point uses.
export function RouteStopsEditor({ stops, onChange }: { stops: MeetPoint[]; onChange: (s: MeetPoint[]) => void }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<MeetPoint | null>(null);
  const [needSpot, setNeedSpot] = useState(false);

  function move(i: number, by: -1 | 1) {
    const next = [...stops];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  }

  function close() {
    setAdding(false);
    setDraft(null);
    setNeedSpot(false);
  }

  function confirm() {
    if (!draft) {
      setNeedSpot(true);
      return;
    }
    onChange([...stops, { ...draft, placeName: draft.placeName.trim() || t.createRide.droppedPin }]);
    close();
  }

  return (
    <div className="mb-3 rounded-[18px] bg-surface p-4 text-surface-fg">
      <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-surface-muted">{t.createRide.stopsTitle}</div>
      <p className="mt-1 text-[13px] leading-[19px] text-surface-muted">{t.createRide.stopsHint}</p>

      {stops.length > 0 && (
        <ol className="mt-3 flex flex-col gap-2">
          {stops.map((s, i) => (
            <li key={`${i}-${s.lat}-${s.lng}`} className="flex items-center gap-2.5 rounded-[14px] border-[1.5px] border-line px-3 py-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-extrabold text-on-accent">
                {i + 2}
              </span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[15px]">{s.placeName}</b>
                <span className="block truncate text-xs text-surface-muted">
                  {i === stops.length - 1 ? t.route.destination : (s.area ?? t.route.stopN(i + 2))}
                </span>
              </span>
              <button type="button" aria-label={t.createRide.moveUp} disabled={i === 0} onClick={() => move(i, -1)} className={small}>
                <span className="rotate-90">
                  <Icon name="back" size={18} />
                </span>
              </button>
              <button
                type="button"
                aria-label={t.createRide.moveDown}
                disabled={i === stops.length - 1}
                onClick={() => move(i, 1)}
                className={small}
              >
                <span className="-rotate-90">
                  <Icon name="back" size={18} />
                </span>
              </button>
              <button
                type="button"
                aria-label={`${t.createRide.removeStop}: ${s.placeName}`}
                onClick={() => onChange(stops.filter((_, j) => j !== i))}
                className={small}
              >
                <span className="rotate-45">
                  <Icon name="plus" size={18} />
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}

      {stops.length < MAX_EXTRA_STOPS ? (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-full border-[1.5px] border-line px-4 text-sm font-bold active:scale-[0.98]"
        >
          <Icon name="plus" size={18} />
          {t.createRide.addStop}
        </button>
      ) : (
        <p className="mt-3 text-[13px] text-surface-muted">{t.createRide.stopsFull}</p>
      )}

      {adding && (
        <div className="fixed inset-0 z-50 flex items-end" style={{ background: "var(--scrim)" }} onClick={close}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.createRide.stopSheetTitle}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-bg px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 text-fg shadow-[0_-8px_24px_rgba(0,0,0,0.3)]"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
            <h2 className="mb-3 font-display text-2xl font-extrabold" style={{ fontStretch: "112%" }}>
              {t.createRide.stopSheetTitle}
            </h2>
            <div className="rounded-[18px] bg-surface px-4 py-3.5 text-surface-fg">
              <MeetPointPicker
                value={draft}
                onChange={setDraft}
                error={false}
                label={t.createRide.stopLabel}
                idPrefix="stop"
              />
            </div>
            {needSpot && !draft && <p className="mt-2 text-[13px] font-semibold text-danger">{t.createRide.stopNeedsSpot}</p>}
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={close}
                className="flex h-14 flex-1 items-center justify-center rounded-2xl border-[1.5px] border-line text-base font-bold active:scale-[0.98]"
              >
                {t.createRide.cancelStop}
              </button>
              <button
                type="button"
                onClick={confirm}
                className="flex h-14 flex-[1.4] items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98]"
              >
                {t.createRide.addToRoute}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
