"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { signInWithGoogle } from "@/lib/auth-client";
import { t } from "@/lib/i18n";

const SEEN = "ml-guest-choice";

// Shown when someone without an account taps "Join this ride". The big button signs them in (and
// they land back on the ride, already joined); a smaller, still readable link lets them join as a
// guest with just a name. If they chose guest earlier in this visit, we go straight to the name.
export function GuestJoinSheet({
  rideId,
  onClose,
  onGuestJoined,
}: {
  rideId: string;
  onClose: () => void;
  onGuestJoined: (name: string) => void;
}) {
  const [step, setStep] = useState<"choose" | "guest">(() =>
    typeof window !== "undefined" && sessionStorage.getItem(SEEN) === "guest" ? "guest" : "choose",
  );
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setBusy(true);
    setError(null);
    const ok = await signInWithGoogle(`/rides/${rideId}?join=1`);
    if (!ok) {
      setBusy(false);
      setError(t.publicRide.signInFailed);
    }
  }

  async function joinAsGuest(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError(t.publicRide.nameError);
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().rpc("guest_rsvp", { p_ride_id: rideId, p_name: clean });
    setBusy(false);
    if (err) {
      console.error("guest_rsvp failed", err);
      setError(err.code === "54000" ? t.publicRide.tooMany : `${t.publicRide.guestFailed} (${err.code || err.message})`);
      return;
    }
    sessionStorage.setItem(SEEN, "guest");
    onGuestJoined(clean);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end" style={{ background: "var(--scrim)" }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full rounded-t-3xl bg-bg px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 text-fg shadow-[0_-8px_24px_rgba(0,0,0,0.3)]"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
        {step === "choose" ? (
          <>
            <h2 id="join-title" className="font-display text-2xl font-extrabold" style={{ fontStretch: "112%" }}>
              {t.publicRide.sheetTitle}
            </h2>
            <p className="mt-1.5 text-sm leading-[21px] text-muted">{t.publicRide.sheetBody}</p>
            {error && (
              <p role="alert" className="mt-3 text-sm font-semibold text-danger">
                {error}
              </p>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={signIn}
              className="mt-4 flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-[#121417] text-base font-bold text-[#f6f5f1] active:scale-[0.99] disabled:opacity-60"
            >
              <span
                aria-hidden
                className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-sm font-extrabold text-[#4285f4]"
              >
                G
              </span>
              {busy ? t.signIn.working : t.publicRide.joinNow}
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep("guest");
              }}
              className="mx-auto mt-1 flex min-h-11 items-center px-4 text-[13px] font-semibold underline underline-offset-[3px]"
            >
              {t.publicRide.asGuest}
            </button>
          </>
        ) : (
          <form onSubmit={joinAsGuest} noValidate>
            <h2 id="join-title" className="font-display text-2xl font-extrabold" style={{ fontStretch: "112%" }}>
              {t.publicRide.guestTitle}
            </h2>
            <p className="mt-1.5 text-sm leading-[21px] text-muted">{t.publicRide.guestBody}</p>
            <label htmlFor="guest-name" className="mt-4 block text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
              {t.publicRide.nameLabel}
            </label>
            <input
              id="guest-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              autoComplete="given-name"
              autoFocus
              placeholder={t.publicRide.namePlaceholder}
              className="mt-1 block h-12 w-full rounded-xl border-[1.5px] border-line bg-transparent px-3 text-base font-medium outline-none placeholder:text-muted"
            />
            {error && (
              <p role="alert" className="mt-2 text-sm font-semibold text-danger">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="mt-4 flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.99] disabled:opacity-60"
            >
              {busy ? t.rideDetail.working : t.publicRide.joinGuest}
            </button>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem(SEEN);
                setError(null);
                setStep("choose");
              }}
              className="mx-auto mt-1 flex min-h-11 items-center px-4 text-[13px] font-semibold underline underline-offset-[3px]"
            >
              {t.publicRide.back}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
