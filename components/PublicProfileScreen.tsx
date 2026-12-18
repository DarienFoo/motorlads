import Link from "next/link";
import { Wordmark } from "@/components/Wordmark";
import { JoinMotorladsButton } from "@/components/JoinMotorladsButton";
import type { Vehicle } from "@/lib/rides";
import { t } from "@/lib/i18n";

const vehicleLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;

// A shared profile: first name and what they ride. Nothing else is public.
export function PublicProfileScreen({
  name,
  vehicle,
  signedIn,
}: {
  name: string;
  vehicle: Vehicle | null;
  signedIn: boolean;
}) {
  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="px-5 pb-3 pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <Wordmark size="sm" />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <div
          aria-hidden
          className="flex h-24 w-24 items-center justify-center rounded-full bg-surface text-[38px] font-bold text-surface-fg"
        >
          {name.charAt(0).toUpperCase()}
        </div>
        <h1 className="font-display text-[34px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
          {name}
        </h1>
        {vehicle && (
          <span className="inline-flex h-[26px] items-center rounded-full bg-surface px-2.5 text-xs font-bold text-surface-fg">
            {vehicleLabel[vehicle]}
          </span>
        )}
        <p className="max-w-xs text-sm leading-[21px] text-muted">{t.publicProfile.body(name)}</p>
      </div>
      <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
        {signedIn ? (
          <Link href="/" className="flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent">
            {t.publicRide.openApp}
          </Link>
        ) : (
          <JoinMotorladsButton />
        )}
      </div>
    </main>
  );
}
