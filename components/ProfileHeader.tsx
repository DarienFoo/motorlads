"use client";

import { Avatar } from "@/components/Avatar";
import { useSession } from "@/components/SessionProvider";
import { t } from "@/lib/i18n";

const vehicleLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;

export function ProfileHeader({ bio }: { bio: string | null }) {
  const { name: rawName, vehicleType, avatarPath } = useSession();
  const name = rawName || t.profile.fallbackName;
  return (
    <div className="mb-6 mt-2 flex items-center gap-4">
      <Avatar name={name} path={avatarPath} size={72} />
      <div className="flex min-w-0 flex-col items-start gap-1.5">
        <div className="font-display text-[28px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
          {name}
        </div>
        {vehicleType && (
          <span className="inline-flex h-[26px] items-center rounded-full bg-surface px-2.5 text-xs font-bold text-surface-fg">
            {vehicleLabel[vehicleType]}
          </span>
        )}
        {bio && <p className="line-clamp-3 text-sm leading-[19px] text-muted">{bio}</p>}
      </div>
    </div>
  );
}
