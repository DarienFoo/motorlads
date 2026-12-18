"use client";

import { useState } from "react";
import { GuestJoinSheet } from "@/components/GuestJoinSheet";
import { Icon, type IconName } from "@/components/Icon";
import { Wordmark } from "@/components/Wordmark";
import { signInWithGoogle } from "@/lib/auth-client";
import { dayLabel, formatRideTime, timeZoneCity, type PublicRide } from "@/lib/rides";
import { t } from "@/lib/i18n";

const vehicleLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;

function Row({ icon, title, hint }: { icon: IconName; title: string; hint?: string }) {
  return (
    <div className="mt-3.5 flex items-start gap-3">
      <span className="mt-0.5 shrink-0">
        <Icon name={icon} />
      </span>
      <span>
        <b className="block text-base font-semibold">{title}</b>
        {hint && <span className="block text-[13px] leading-[19px] text-muted">{hint}</span>}
      </span>
    </div>
  );
}

// The page behind a shared ride link, for people who aren't signed in. It shows the same basics
// as a link preview and never the exact meeting spot.
export function PublicRideScreen({ ride }: { ride: PublicRide }) {
  const [sheet, setSheet] = useState(false);
  const [guest, setGuest] = useState<string | null>(null);
  const [going, setGoing] = useState(ride.going);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { time, period } = formatRideTime(ride);

  async function signIn() {
    setBusy(true);
    setFailed(false);
    if (!(await signInWithGoogle(`/rides/${ride.id}?join=1`))) {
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
        {ride.cancelled ? (
          <span className="inline-flex h-7 items-center rounded-full bg-danger px-2.5 text-xs font-bold text-white">
            {t.publicRide.cancelled}
          </span>
        ) : (
          <span className="inline-flex h-[26px] items-center rounded-full bg-accent px-2.5 text-xs font-bold text-on-accent">
            {vehicleLabel[ride.vehicle]}
          </span>
        )}
        <h1 className="mt-3 font-display text-[30px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
          {ride.title}
        </h1>
        <Row
          icon="cal"
          title={`${dayLabel(ride)}, ${time} ${period}`}
          hint={t.rideDetail.kmTime(timeZoneCity(ride.timeZone))}
        />
        {ride.area && <Row icon="pin" title={t.rideDetail.areaLabel(ride.area)} hint={t.publicRide.exactAfter} />}
        <Row icon="user" title={t.publicRide.organisedBy(ride.organiserName)} hint={vehicleLabel[ride.vehicle]} />
        <div className="mt-[18px] flex items-center gap-2 text-sm text-muted">
          <Icon name="group" size={18} />
          <span>
            {t.rideDetail.going(going)} · <b className="font-semibold text-fg">{t.publicRide.joinToSee}</b>
          </span>
        </div>

        {guest && (
          <div className="mt-5 rounded-[18px] bg-surface p-4 text-surface-fg">
            <b className="flex items-center gap-2 text-base">
              <span className="text-ok">
                <Icon name="check" size={18} strokeWidth={3} />
              </span>
              {t.publicRide.guestDone(guest)}
            </b>
            <p className="mt-1.5 text-[13px] leading-[19px] text-surface-muted">{t.publicRide.guestDoneBody}</p>
            {failed && (
              <p role="alert" className="mt-2 text-sm font-semibold text-danger">
                {t.publicRide.signInFailed}
              </p>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={signIn}
              className="mt-3 flex h-12 w-full items-center justify-center rounded-2xl bg-accent text-sm font-bold text-on-accent active:scale-[0.99] disabled:opacity-60"
            >
              {busy ? t.signIn.working : t.publicRide.signInSpot}
            </button>
          </div>
        )}
      </div>

      {!ride.cancelled && !guest && (
        <div className="px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <button
            type="button"
            onClick={() => setSheet(true)}
            className="flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98]"
          >
            {t.publicRide.joinThis}
          </button>
        </div>
      )}

      {sheet && (
        <GuestJoinSheet
          rideId={ride.id}
          onClose={() => setSheet(false)}
          onGuestJoined={(name) => {
            setGuest(name);
            setGoing((n) => n + 1);
            setSheet(false);
          }}
        />
      )}
    </main>
  );
}
