"use client";

import { useSession } from "@/components/SessionProvider";
import { t } from "@/lib/i18n";

const vehicleLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;

export function ProfileHeader() {
  const { name: rawName, vehicleType } = useSession();
  const name = rawName || t.profile.fallbackName;
  return (
    <div className="mb-6 mt-2 flex items-center gap-4">
      <div
        aria-hidden
        className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-surface text-[28px] font-bold text-surface-fg"
      >
        {name.charAt(0).toUpperCase()}
      </div>
      <div className="flex flex-col items-start gap-1.5">
        <div className="font-display text-[28px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
          {name}
        </div>
        {vehicleType && (
          <span className="inline-flex h-[26px] items-center rounded-full bg-surface px-2.5 text-xs font-bold text-surface-fg">
            {vehicleLabel[vehicleType]}
          </span>
        )}
      </div>
    </div>
  );
}
