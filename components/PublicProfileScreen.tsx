import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { BackButton } from "@/components/BackButton";
import { Icon } from "@/components/Icon";
import { JoinMotorladsButton } from "@/components/JoinMotorladsButton";
import { ProfileShareButton } from "@/components/ProfileShareButton";
import { Wordmark } from "@/components/Wordmark";
import { COVER_COLORS } from "@/lib/profile-style";
import { dayLabel, formatRideTime, type PastRide, type ProfileRide, type PublicProfile } from "@/lib/rides";
import { vehicleLabel } from "@/lib/vehicles";
import { t } from "@/lib/i18n";

const rideLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;

const section = "mb-2 mt-6 text-xs font-bold uppercase tracking-[0.06em] text-muted";
const rowBase = "flex min-h-14 items-center gap-3 rounded-[18px] bg-surface px-3.5 py-3 text-surface-fg";

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex-1 text-center">
      <div className="font-display text-[26px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
        {value}
      </div>
      <div className="mt-0.5 text-xs text-surface-muted">{label}</div>
    </div>
  );
}

// A rider's profile. Anyone with the link can open it, so it only holds what the rider chose to share:
// photo, cover, name, bio, riding style, garage and a summary of their past rides (name, date, rider count,
// public rides only, no places). Never a location. Their upcoming rides and past rides list are for signed-in
// riders; guests get a prompt to join instead.
export function PublicProfileScreen({
  userId,
  profile,
  signedIn,
  isMe,
  rides,
  pastRides,
}: {
  userId: string;
  profile: PublicProfile;
  signedIn: boolean;
  isMe: boolean;
  rides: ProfileRide[];
  pastRides: PastRide[];
}) {
  const sinceDate = new Date(profile.memberSince);
  const since = new Intl.DateTimeFormat("en", { month: "short", year: "2-digit", timeZone: "UTC" }).format(sinceDate);
  const sinceLong = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(sinceDate);
  const cover = COVER_COLORS[profile.cover];
  const main = profile.garage.find((v) => v.main);
  const showCounts = profile.ridesHosted != null && profile.ridesJoined != null;
  const brandNew =
    !profile.bio && profile.tags.length === 0 && profile.garage.length === 0 && (profile.ridesHosted ?? 0) + (profile.ridesJoined ?? 0) === 0;
  const dateFmt = (iso: string) => ({
    day: new Intl.DateTimeFormat("en", { day: "2-digit", timeZone: "UTC" }).format(new Date(iso)),
    month: new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(new Date(iso)).toUpperCase(),
    weekday: new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" }).format(new Date(iso)),
  });

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-[calc(1rem+env(safe-area-inset-top))]">
        {signedIn ? <BackButton /> : <span className="w-11" />}
        <Wordmark size="sm" />
        <ProfileShareButton userId={userId} name={profile.name} />
      </div>

      <div className="flex-1 overflow-y-auto pb-6">
        <div className="relative mx-5 h-[116px] overflow-hidden rounded-3xl" style={{ background: cover.bg }}>
          <svg width="100%" height="116" viewBox="0 0 390 116" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0">
            <path d="M-10 92 C 80 30, 150 112, 230 62 S 340 14, 400 52" stroke={cover.line} strokeWidth="3" fill="none" opacity=".55" />
            <path d="M-10 108 C 90 54, 160 120, 240 76 S 350 38, 400 72" stroke={cover.line} strokeWidth="2" fill="none" opacity=".35" strokeDasharray="10 9" />
          </svg>
        </div>
        <div className="-mt-12 px-5">
          <Avatar name={profile.name} path={profile.avatarPath} size={96} className="relative border-4 border-bg" />
          <h1 className="mt-3 font-display text-[32px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
            {profile.name}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {profile.vehicle && (
              <span className="inline-flex h-[26px] items-center rounded-full bg-accent px-2.5 text-xs font-bold text-on-accent">
                {rideLabel[profile.vehicle]}
              </span>
            )}
            <span className="text-[13px] text-muted">{t.publicProfile.memberSince(sinceLong)}</span>
          </div>

          {profile.tags.length > 0 && (
            <ul className="mt-3.5 flex flex-wrap gap-2">
              {profile.tags.map((tag) => (
                <li key={tag} className="inline-flex h-7 items-center rounded-full border-[1.5px] border-fg px-3 text-[13px] font-semibold">
                  {t.profileStyle.tagNames[tag] ?? tag}
                </li>
              ))}
            </ul>
          )}

          {profile.bio && <p className="mt-4 whitespace-pre-line break-words text-[15px] leading-[22px]">{profile.bio}</p>}

          <div className="mt-[18px] flex rounded-[18px] bg-surface px-2 py-4 text-surface-fg">
            {showCounts && (
              <>
                <Stat value={String(profile.ridesHosted)} label={t.publicProfile.hosted} />
                <div className="w-px bg-line opacity-30" />
                <Stat value={String(profile.ridesJoined)} label={t.publicProfile.joined} />
                <div className="w-px bg-line opacity-30" />
              </>
            )}
            <Stat value={since} label={t.publicProfile.since} />
          </div>

          {brandNew && (
            <div className="mt-3.5 rounded-[18px] bg-surface p-4 text-surface-fg">
              <b className="block text-[15px]">{t.publicProfile.newRider(profile.name)}</b>
              <span className="mt-1 block text-[13px] leading-[19px] text-surface-muted">
                {isMe ? t.profile.noBio : t.publicProfile.newRiderBody}
              </span>
            </div>
          )}

          {main && (
            <div className="mt-3.5 flex items-center gap-3.5 rounded-[18px] bg-accent p-4 text-on-accent">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-bg text-fg">
                <Icon name={main.kind === "car" ? "car" : "bike"} size={30} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-bold uppercase tracking-[0.06em] opacity-80">{t.publicProfile.mainRide}</span>
                <span className="block truncate font-display text-[22px] font-extrabold" style={{ fontStretch: "112%" }}>
                  {vehicleLabel(main)}
                </span>
              </span>
            </div>
          )}

          {profile.garage.length > 0 && (
            <>
              <h2 className={section}>{t.publicProfile.garage}</h2>
              <ul className="flex flex-col gap-1.5">
                {profile.garage.map((v, i) => (
                  <li key={`${v.brand}-${i}`} className="flex items-center gap-3 rounded-[14px] bg-surface px-3.5 py-3 text-surface-fg">
                    <Icon name={v.kind === "car" ? "car" : "bike"} size={20} />
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{vehicleLabel(v)}</span>
                    {v.main && <Icon name="star" size={16} />}
                  </li>
                ))}
              </ul>
            </>
          )}

          <h2 className={section}>{t.publicProfile.rides}</h2>
          {signedIn ? (
            rides.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {rides.map((r) => {
                  const { time, period } = formatRideTime(r);
                  return (
                    <Link key={r.id} href={`/rides/${r.id}`} className={`${rowBase} active:scale-[0.99]`}>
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

          <h2 className={section}>{t.publicProfile.pastRides}</h2>
          {signedIn ? (
            pastRides.length > 0 ? (
              <>
                <div className="flex flex-col gap-2.5">
                  {pastRides.map((r, i) => {
                    const d = dateFmt(r.startedAtUtc);
                    return (
                      <div key={`${r.title}-${r.startedAtUtc}-${i}`} className={rowBase}>
                        <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[14px] bg-accent text-[11px] font-bold leading-[14px] text-on-accent">
                          <span className="font-display text-base">{d.day}</span>
                          {d.month}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[15px] font-bold">{r.title}</div>
                          <div className="mt-0.5 truncate text-[13px] text-surface-muted">
                            {[d.weekday, rideLabel[r.vehicle], t.publicProfile.pastRiders(r.riders)].join(" · ")}
                          </div>
                        </div>
                        <span className="rounded-[10px] bg-bg/10 px-2 py-1 text-xs font-bold">
                          {r.role === "hosted" ? t.publicProfile.pastHosted : t.publicProfile.pastJoined}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-3 text-center text-xs text-muted">{t.publicProfile.pastNote}</p>
              </>
            ) : (
              <p className="text-sm text-muted">
                {profile.showPast || isMe ? t.publicProfile.pastNone(profile.name) : t.publicProfile.pastHidden(profile.name)}
              </p>
            )
          ) : (
            <p className="text-sm text-muted">{t.publicProfile.joinToSeePast}</p>
          )}
        </div>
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
