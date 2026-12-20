"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Wordmark } from "@/components/Wordmark";
import { signInWithGoogle } from "@/lib/auth-client";
import type { PublicConvoy } from "@/lib/convoys";
import { t } from "@/lib/i18n";

const vehicleLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;

// The page behind a Convoy invite link, for people who aren't signed in: what the Convoy is, how many
// riders, who started it. Rides and riders are for members only.
export function PublicConvoyScreen({ convoy }: { convoy: PublicConvoy }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signIn() {
    setBusy(true);
    setFailed(false);
    if (!(await signInWithGoogle(`/convoys/${convoy.id}?join=1`))) {
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="px-5 pb-3 pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <Wordmark size="sm" />
      </div>
      <div className="flex-1 overflow-y-auto px-5 pb-6 pt-2">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-fg text-bg">
          <Icon name="group" size={36} />
        </div>
        <h1 className="mt-3 font-display text-[30px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
          {convoy.name}
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          {[t.convoy.riders(convoy.members), vehicleLabel[convoy.vehicle], t.convoy.inviteOnly].join(" · ")}
        </p>
        {convoy.description && <p className="mt-2 text-sm leading-5">{convoy.description}</p>}
        <p className="mt-3 text-[13px] text-muted">{t.convoy.startedBy(convoy.ownerName)}</p>
        <div className="mt-5 rounded-[18px] bg-surface p-4 text-surface-fg">
          <p className="text-[15px] font-semibold">{t.convoy.guestBody}</p>
        </div>
      </div>
      <div className="px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {failed && (
          <p role="alert" className="mb-2 text-center text-sm font-semibold text-danger">
            {t.publicRide.signInFailed}
          </p>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={signIn}
          className="flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98] disabled:opacity-60"
        >
          {busy ? t.signIn.working : t.convoy.guestJoin}
        </button>
      </div>
    </main>
  );
}
