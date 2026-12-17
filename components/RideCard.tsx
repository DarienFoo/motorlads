import { formatRideTime, type MockRide } from "@/lib/mock-rides";
import { t } from "@/lib/i18n";

const vehicleLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;

export function RideCard({ ride, highlight = false }: { ride: MockRide; highlight?: boolean }) {
  const { time, period } = formatRideTime(ride);
  return (
    <div
      className={`flex items-center gap-3 rounded-[18px] bg-surface px-3.5 py-3 text-surface-fg ${
        highlight ? "border-[1.5px] border-accent" : "border-[1.5px] border-transparent"
      }`}
    >
      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[14px] bg-accent text-sm font-extrabold leading-[15px] text-on-accent">
        {time}
        <span className="text-[10px]">{period}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-bold">{ride.title}</div>
        <div className="mt-0.5 truncate text-[13px] text-surface-muted">
          {vehicleLabel[ride.vehicle]} · {t.ride.km(ride.distanceKm)} · {t.ride.going(ride.going)}
        </div>
      </div>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        className="text-surface-muted"
        aria-hidden
      >
        <path d="M9 6l6 6-6 6" />
      </svg>
    </div>
  );
}
