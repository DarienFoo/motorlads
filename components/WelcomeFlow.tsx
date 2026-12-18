"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Wordmark } from "@/components/Wordmark";
import { createClient } from "@/lib/supabase/client";
import type { VehicleType } from "@/lib/session";
import { t } from "@/lib/i18n";

const choices: { value: VehicleType; label: string; hint: string }[] = [
  { value: "bike", label: t.welcome.bikes, hint: t.welcome.bikesHint },
  { value: "car", label: t.welcome.cars, hint: t.welcome.carsHint },
  { value: "both", label: t.welcome.both, hint: t.welcome.bothHint },
];

// Whether the browser would still show its location prompt. If the rider already
// allowed or blocked location, or the browser can't tell us, there is nothing to prime.
async function shouldPrimeLocation() {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) return false;
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state === "prompt";
  } catch {
    return true;
  }
}

// First sign-in: "What do you ride?", then a short location primer.
export function WelcomeFlow({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"ride" | "location">("ride");
  const [saving, setSaving] = useState<VehicleType | null>(null);
  const [failed, setFailed] = useState(false);

  function finish() {
    router.replace("/");
  }

  async function choose(value: VehicleType) {
    setSaving(value);
    setFailed(false);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("profiles")
      .update({ vehicle_type: value })
      .eq("id", userId)
      .select("id");
    let ok = !error && (data?.length ?? 0) > 0;
    if (!error && !ok) {
      // No profile row yet (the signup trigger hasn't run for this account): create it.
      const res = await supabase.from("profiles").insert({ id: userId, display_name: name, vehicle_type: value });
      ok = !res.error;
    }
    if (!ok) {
      setSaving(null);
      setFailed(true);
      return;
    }
    if (await shouldPrimeLocation()) setStep("location");
    else finish();
  }

  function allowLocation() {
    // This only makes the browser show its permission prompt. The position is discarded:
    // we never store where riders are (see Location in CLAUDE.md).
    const done = () => finish();
    navigator.geolocation.getCurrentPosition(done, done, { timeout: 10_000, maximumAge: Infinity });
  }

  return (
    <main className="flex h-dvh flex-col bg-bg px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 text-fg">
      <Wordmark size="sm" />

      {step === "ride" ? (
        <>
          <div className="mt-10">
            <h1 className="font-display text-[30px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
              {t.welcome.title}
            </h1>
            <p className="mt-2 text-[15px] text-muted">{t.welcome.body}</p>
          </div>
          <div className="mt-auto flex flex-col gap-3">
            {failed && (
              <p role="alert" className="text-center text-sm font-semibold text-danger">
                {t.welcome.failed}
              </p>
            )}
            {choices.map((c) => (
              <button
                key={c.value}
                type="button"
                disabled={saving !== null}
                onClick={() => choose(c.value)}
                className={`flex min-h-[72px] flex-col items-start justify-center rounded-[20px] px-5 text-left active:scale-[0.99] ${
                  saving === c.value ? "bg-accent text-on-accent" : "bg-surface text-surface-fg"
                } disabled:opacity-70`}
              >
                <span className="font-display text-xl font-extrabold">
                  {saving === c.value ? t.welcome.saving : c.label}
                </span>
                <span className="text-[13px] opacity-70">{c.hint}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="mt-10">
            <h1 className="font-display text-[30px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
              {t.locationPrimer.title}
            </h1>
            <p className="mt-3 text-[15px]">{t.locationPrimer.body}</p>
            <p className="mt-3 text-sm text-muted">{t.locationPrimer.privacy}</p>
          </div>
          <div className="mt-auto flex flex-col gap-3">
            <button
              type="button"
              onClick={allowLocation}
              className="h-16 rounded-[20px] bg-accent font-wordmark text-[20px] font-bold italic uppercase tracking-[0.03em] text-on-accent active:scale-[0.99]"
            >
              {t.locationPrimer.allow}
            </button>
            <button
              type="button"
              onClick={finish}
              className="h-12 rounded-[16px] text-[15px] font-bold text-fg"
            >
              {t.locationPrimer.notNow}
            </button>
          </div>
        </>
      )}
    </main>
  );
}
