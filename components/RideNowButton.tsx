"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";

// Placeholder: Ride Now becomes a real search in build step 6. It never asks for
// location yet.
export function RideNowButton() {
  const [note, setNote] = useState(false);

  return (
    <div>
      <button
        type="button"
        onClick={() => setNote(true)}
        className="flex h-16 w-full items-center justify-center gap-2.5 rounded-[20px] bg-accent font-wordmark text-[22px] font-bold italic uppercase tracking-[0.03em] text-on-accent active:scale-[0.99]"
      >
        {t.home.rideNow}
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          aria-hidden
        >
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </button>
      {note && (
        <p role="status" className="mt-2 text-center text-xs font-semibold text-muted">
          {t.home.rideNowSoon}
        </p>
      )}
    </div>
  );
}
