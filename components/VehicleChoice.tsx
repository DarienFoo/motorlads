"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { VehicleType } from "@/lib/session";
import { t } from "@/lib/i18n";

const options: { value: VehicleType; label: string }[] = [
  { value: "bike", label: t.ride.bikes },
  { value: "car", label: t.ride.cars },
  { value: "both", label: t.welcome.both },
];

// "What you ride" switch in Settings. Saved to the rider's profile.
export function VehicleChoice({ userId, current }: { userId: string; current: VehicleType | null }) {
  const router = useRouter();
  const [value, setValue] = useState<VehicleType | null>(current);
  const [failed, setFailed] = useState(false);

  async function choose(next: VehicleType) {
    const before = value;
    setValue(next);
    setFailed(false);
    const { error } = await createClient().from("profiles").update({ vehicle_type: next }).eq("id", userId);
    if (error) {
      setValue(before);
      setFailed(true);
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <div role="group" aria-label={t.settings.youRide} className="flex gap-1 rounded-[14px] bg-surface p-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => choose(o.value)}
            className={`h-10 flex-1 rounded-[10px] text-sm font-bold ${
              value === o.value ? "bg-accent text-on-accent" : "text-surface-muted"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      {failed && (
        <p role="alert" className="mt-2 text-sm font-semibold text-danger">
          {t.settings.saveFailed}
        </p>
      )}
    </div>
  );
}
