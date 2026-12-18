"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { RideCard } from "@/components/RideCard";
import type { Ride } from "@/lib/rides";
import { t } from "@/lib/i18n";

const buttonClass =
  "flex h-16 w-full items-center justify-center gap-2.5 rounded-[20px] bg-accent font-wordmark text-[22px] font-bold italic uppercase tracking-[0.03em] text-on-accent active:scale-[0.99]";

// Ride now is not a matching algorithm. It lists open rides starting in the next 2 hours near
// you; if there are none it opens "New ride" set for 30 minutes from now.
export function RideNowButton({ soon }: { soon: Ride[] }) {
  const [open, setOpen] = useState(false);
  const others = soon.filter((r) => !r.mine);

  const label = (
    <>
      {t.home.rideNow}
      <Icon name="arrow" size={22} strokeWidth={3} />
    </>
  );

  if (others.length === 0) {
    return (
      <Link href="/rides/new?now=1" className={buttonClass}>
        {label}
      </Link>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass}>
        {label}
      </button>
      {open && (
        <div className="fixed inset-0 z-40" style={{ background: "var(--scrim)" }} onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.home.rideNowSheetTitle}
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 max-h-[85%] overflow-y-auto rounded-t-3xl bg-bg px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.35)]"
          >
            <div className="mx-auto mb-3 mt-2.5 h-1 w-10 rounded-full bg-line" />
            <h3 className="mb-3.5 text-[17px] font-bold">{t.home.rideNowSheetTitle}</h3>
            <div className="flex max-h-[38vh] flex-col gap-2.5 overflow-y-auto">
              {others.map((r) => (
                <RideCard key={r.id} ride={r} />
              ))}
            </div>
            <p className="mb-2.5 mt-3.5 text-center text-sm text-muted">{t.home.rideNowNone}</p>
            <Link
              href="/rides/new?now=1"
              className="flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent"
            >
              {t.home.startOwn}
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
