import Link from "next/link";
import { Icon } from "@/components/Icon";
import { formatRideTime, type Ride } from "@/lib/rides";
import { t } from "@/lib/i18n";

const vehicleLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;

// One ride in a list. Tapping opens its details.
export function RideCard({ ride, highlight = false }: { ride: Ride; highlight?: boolean }) {
  const { time, period } = formatRideTime(ride);
  const where = ride.distanceKm != null ? t.ride.km(ride.distanceKm) : ride.area;
  const status = ride.mine ? t.ride.organising : ride.joined ? t.ride.youreIn : t.ride.going(ride.going);
  return (
    <Link
      href={`/rides/${ride.id}`}
      className={`flex min-h-14 items-center gap-3 rounded-[18px] bg-surface px-3.5 py-3 text-surface-fg active:scale-[0.99] ${
        highlight ? "border-[1.5px] border-accent" : "border-[1.5px] border-transparent"
      }`}
    >
      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[14px] bg-accent text-sm font-extrabold leading-[15px] text-on-accent">
        {time}
        <span className="text-[10px]">{period}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[15px] font-bold">
          {ride.convoyName ? (
            <span className="shrink-0 text-surface-muted" role="img" aria-label={t.home.convoyRide(ride.convoyName)}>
              <Icon name="group" size={14} />
            </span>
          ) : (
            ride.visibility === "private" && (
              <span className="shrink-0 text-surface-muted" role="img" aria-label={t.home.lockedRide}>
                <Icon name="lock" size={14} />
              </span>
            )
          )}
          <span className="truncate">{ride.title}</span>
        </div>
        <div className="mt-0.5 truncate text-[13px] text-surface-muted">
          {[ride.convoyName, vehicleLabel[ride.vehicle], where, status].filter(Boolean).join(" · ")}
        </div>
      </div>
      {ride.joined || ride.mine ? (
        <span className="text-ok">
          <Icon name="check" size={20} strokeWidth={3} />
        </span>
      ) : (
        <span className="text-surface-muted">
          <Icon name="chev" size={20} />
        </span>
      )}
    </Link>
  );
}
