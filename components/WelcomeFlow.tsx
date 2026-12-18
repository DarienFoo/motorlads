"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { MapPicture } from "@/components/MapPicture";
import { createClient } from "@/lib/supabase/client";
import type { MockRide } from "@/lib/mock-rides";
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
export function WelcomeFlow({ userId, name, rides }: { userId: string; name: string; rides: MockRide[] }) {
  const router = useRouter();
  const [step, setStep] = useState<"ride" | "location">("ride");
  const [pick, setPick] = useState<VehicleType>("bike");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  function finish() {
    router.replace("/");
  }

  async function save(value: VehicleType) {
    setSaving(true);
    setFailed(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("profiles")
      .update({ vehicle_type: value })
      .eq("id", userId)
      .select("id");
    let ok = !error && (data?.length ?? 0) > 0;
    let problem = error;
    if (!error && !ok) {
      // No profile row yet (the signup trigger hasn't run for this account): create it.
      const res = await supabase.from("profiles").insert({ id: userId, display_name: name, vehicle_type: value });
      ok = !res.error;
      problem = res.error;
    }
    if (!ok) {
      console.error("Saving what you ride failed", problem);
      setSaving(false);
      // The error code helps us find the cause quickly (for example PGRST205 = table missing).
      setFailed(problem?.code || problem?.message || "unknown");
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

  if (step === "location") {
    return (
      <main className="relative flex h-dvh flex-col overflow-hidden bg-bg text-fg">
        <div className="absolute inset-x-0 top-0 bottom-[40%]">
          <MapPicture rides={rides.filter((r) => r.soon).slice(0, 3)} />
        </div>
        <div className="absolute inset-0 bg-[rgba(18,20,23,0.7)]" />
        <section className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-bg px-5 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.3)]">
          <div className="mx-auto mb-3 mt-2.5 h-1 w-10 rounded-full bg-line" />
          <div className="mb-7 mt-1.5 flex flex-col items-start gap-3.5">
            <span className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-accent text-on-accent">
              <Icon name="pin" size={30} />
            </span>
            <h1 className="font-display text-[28px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
              {t.locationPrimer.title}
            </h1>
            <p className="text-[15px] leading-[22px] text-muted">{t.locationPrimer.body}</p>
          </div>
          <button
            type="button"
            onClick={allowLocation}
            className="flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98]"
          >
            {t.locationPrimer.allow}
          </button>
          <button
            type="button"
            onClick={finish}
            className="mt-1 flex h-11 w-full items-center justify-center text-base font-semibold text-muted"
          >
            {t.locationPrimer.notNow}
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="flex-1 overflow-y-auto px-5 pt-[max(4rem,env(safe-area-inset-top))]">
        <div className="text-sm font-bold">{t.welcome.step}</div>
        <h1 className="mb-2.5 mt-2.5 font-display text-[34px] font-extrabold leading-[1.1]" style={{ fontStretch: "112%" }}>
          {t.welcome.title(name)}
        </h1>
        <p className="mb-9 text-[15px] leading-[22px] text-muted">{t.welcome.body}</p>
        <div role="radiogroup" aria-label={t.welcome.step}>
          {choices.map((c) => {
            const on = pick === c.value;
            return (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPick(c.value)}
                className={`mb-3.5 flex w-full items-center gap-4 rounded-[20px] border-2 bg-surface p-[18px] text-left text-surface-fg ${
                  on ? "border-accent" : "border-transparent"
                }`}
              >
                <span className="flex gap-1 text-surface-fg">
                  {c.value !== "car" && <Icon name="bike" size={c.value === "both" ? 28 : 34} />}
                  {c.value !== "bike" && <Icon name="car" size={c.value === "both" ? 28 : 34} />}
                </span>
                <span className="flex-1">
                  <b className="block text-lg">{c.label}</b>
                  <span className="text-[13px] leading-[19px] text-surface-muted">{c.hint}</span>
                </span>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
                    on ? "border-accent bg-accent text-on-accent" : "border-line"
                  }`}
                >
                  {on && <Icon name="check" size={16} strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col gap-1 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {failed && (
          <p role="alert" className="mb-1 text-center text-sm font-semibold text-danger">
            {t.welcome.failed} <span className="font-normal opacity-70">({failed})</span>
          </p>
        )}
        <button
          type="button"
          disabled={saving}
          onClick={() => save(pick)}
          className="flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98] disabled:opacity-70"
        >
          {saving ? t.welcome.saving : t.welcome.cont}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => save("both")}
          className="flex h-11 w-full items-center justify-center text-base font-semibold text-muted disabled:opacity-70"
        >
          {t.welcome.skip}
        </button>
      </div>
    </main>
  );
}
