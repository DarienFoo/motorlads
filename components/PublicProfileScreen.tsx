import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { BackButton } from "@/components/BackButton";
import { Icon } from "@/components/Icon";
import { JoinMotorladsButton } from "@/components/JoinMotorladsButton";
import { Wordmark } from "@/components/Wordmark";
import { dayLabel, formatRideTime, type ProfileRide, type PublicProfile } from "@/lib/rides";
import { vehicleLabel } from "@/lib/vehicles";
import { t } from "@/lib/i18n";

const rideLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;

const section = "mb-2 mt-6 text-xs font-bold uppercase tracking-[0.06em] text-muted";

// A rider's profile. Anyone with the link can open it, so it only holds what the rider chose to share:
// photo, name, bio, what they ride and their garage. Never a location. Their upcoming public rides
// are for signed-in riders; guests get a prompt to join instead.
export function PublicProfileScreen({
  profile,
  signedIn,
  isMe,
  rides,
}: {
  profile: PublicProfile;
  signedIn: boolean;
  isMe: boolean;
  rides: ProfileRide[];
}) {
  const since = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(profile.memberSince),
  );
  const hasAbout = Boolean(profile.bio) || profile.garage.length > 0;

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-[calc(1rem+env(safe-area-inset-top))]">
        {signedIn ? <BackButton /> : <span className="w-11" />}
        <Wordmark size="sm" />
        <span className="w-11" />
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-6">
        <div className="mt-2 flex flex-col items-center gap-3 text-center">
          <Avatar name={profile.name} path={profile.avatarPath} size={104} />
          <h1 className="font-display text-[32px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
            {profile.name}
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {profile.vehicle && (
              <span className="inline-flex h-[26px] items-center rounded-full bg-surface px-2.5 text-xs font-bold text-surface-fg">
                {rideLabel[profile.vehicle]}
              </span>
            )}
            <span className="text-[13px] text-muted">{t.publicProfile.memberSince(since)}</span>
          </div>
        </div>

        {profile.bio && <p className="mt-5 whitespace-pre-line break-words text-center text-[15px] leading-[22px]">{profile.bio}</p>}

        {profile.garage.length > 0 && (
          <>
            <h2 className={section}>{t.publicProfile.garage}</h2>
            <ul className="flex flex-col gap-1.5">
              {profile.garage.map((v, i) => (
                <li key={`${v.brand}-${i}`} className="flex items-center gap-3 rounded-[14px] bg-surface px-3.5 py-3 text-surface-fg">
                  <Icon name={v.kind === "car" ? "car" : "bike"} size={20} />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{vehicleLabel(v)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {!hasAbout && isMe && <p className="mt-5 text-center text-sm text-muted">{t.profile.noBio}</p>}

        <h2 className={section}>{t.publicProfile.rides}</h2>
        {signedIn ? (
          rides.length > 0 ? (
            <div className="flex flex-col gap-2.5">
              {rides.map((r) => {
                const { time, period } = formatRideTime(r);
                return (
                  <Link
                    key={r.id}
                    href={`/rides/${r.id}`}
                    className="flex min-h-14 items-center gap-3 rounded-[18px] bg-surface px-3.5 py-3 text-surface-fg active:scale-[0.99]"
                  >
                    <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[14px] bg-accent text-sm font-extrabold leading-[15px] text-on-accent">
                      {time}
                      <span className="text-[10px]">{period}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-bold">{r.title}</div>
                      <div className="mt-0.5 truncate text-[13px] text-surface-muted">
                        {[dayLabel(r), rideLabel[r.vehicle], r.area, t.ride.going(r.going)].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    <span className="text-surface-muted">
                      <Icon name="chev" size={20} />
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-muted">{t.publicProfile.noRides}</p>
          )
        ) : (
          <p className="text-sm text-muted">{t.publicProfile.joinToSeeRides}</p>
        )}
      </div>

      <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
        {isMe ? (
          <Link
            href="/profile/edit"
            className="flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98]"
          >
            {t.publicProfile.editMine}
          </Link>
        ) : signedIn ? null : (
          <JoinMotorladsButton />
        )}
      </div>
    </main>
  );
}
