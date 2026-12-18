import { MapPicture } from "@/components/MapPicture";
import { RideCard } from "@/components/RideCard";
import { RideNowButton } from "@/components/RideNowButton";
import { Wordmark } from "@/components/Wordmark";
import { currentFirstName } from "@/lib/user";
import { mockRides } from "@/lib/mock-rides";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const name = user ? await currentFirstName(user) : null;
  const rides = mockRides();
  const nearest = rides[0];

  return (
    <div className="absolute inset-0 overflow-hidden">
      <MapPicture rides={rides} selectedId={nearest.id} />

      {/* Fade so the header stays readable over the map */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-36"
        style={{ background: "linear-gradient(180deg, var(--bg) 0%, color-mix(in srgb, var(--bg) 85%, transparent) 45%, transparent 100%)" }}
      />
      <header className="absolute inset-x-5 top-6 flex items-center justify-between">
        <Wordmark size="sm" />
        <div
          aria-hidden
          className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-base font-bold text-surface-fg"
        >
          {(name ?? "R").charAt(0).toUpperCase()}
        </div>
      </header>
      <div className="absolute left-5 top-[84px] flex gap-2">
        <span className="h-9 rounded-full bg-accent px-3.5 text-[13px] font-bold leading-9 text-on-accent">
          {t.home.chipTime}
        </span>
        <span className="h-9 rounded-full bg-surface px-3.5 text-[13px] font-semibold leading-9 text-surface-fg">
          {t.home.chipVehicles}
        </span>
      </div>

      <p className="absolute bottom-[300px] left-5 rounded-full bg-bg/90 px-3 text-xs font-semibold leading-[30px] text-fg">
        {t.home.mapNote}
      </p>

      <section className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-bg shadow-[0_-8px_24px_rgba(0,0,0,0.25)]">
        <div className="mx-auto mb-3 mt-2.5 h-1 w-10 rounded-full bg-line" />
        <div className="flex flex-col gap-3 px-5">
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="text-[17px] font-bold">
              {name ? t.home.greeting(name, rides.length) : t.home.greetingNoName(rides.length)}
            </h1>
            <span className="text-sm font-semibold text-muted">{t.home.mockNote}</span>
          </div>
          <RideCard ride={nearest} highlight />
        </div>
        <div className="px-5 pb-4 pt-3.5">
          <RideNowButton />
        </div>
      </section>
    </div>
  );
}
