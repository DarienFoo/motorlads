"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Icon, type IconName } from "@/components/Icon";
import { PlaceMap } from "@/components/PlaceMap";
import { ReportSheet } from "@/components/ReportSheet";
import { RouteCard } from "@/components/RouteCard";
import { createClient } from "@/lib/supabase/client";
import { notifyPush } from "@/lib/push-client";
import { rideLink, shareLink } from "@/lib/share";
import { dayLabel, formatRideTime, mapLinks, timeZoneCity, type Attendee, type RideDetail, type RouteStop } from "@/lib/rides";
import { t } from "@/lib/i18n";

const vehicleLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;

function InfoRow({ icon, title, hint }: { icon: IconName; title: string; hint?: string }) {
  return (
    <div className="mt-3.5 flex items-start gap-3">
      <span className="mt-0.5 shrink-0">
        <Icon name={icon} />
      </span>
      <span>
        <b className="block text-base font-semibold">{title}</b>
        {hint && <span className="block text-[13px] leading-[19px] text-muted">{hint}</span>}
      </span>
    </div>
  );
}

// One ride. Everyone sees the approximate area. The exact meeting spot, with buttons that open it
// in Google Maps, Waze or Apple Maps, is only shown to the organiser and riders who joined.
export function RideDetailScreen({
  ride,
  attendees = [],
  route = [],
  autoJoin = false,
}: {
  ride: RideDetail;
  attendees?: Attendee[];
  // Every stop in order. Names and points only for the organiser and riders who joined.
  route?: RouteStop[];
  autoJoin?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const autoJoined = useRef(false);

  const inRide = ride.joined || ride.mine;
  const { time, period } = formatRideTime(ride);
  const links = ride.spot ? mapLinks(ride.spot, ride.placeName ?? ride.title) : null;
  const routeVisible = inRide && route.length > 0 && route.every((s) => s.name && s.point);
  const routePoints = routeVisible && route.length > 1 ? route.map((s) => s.point!) : undefined;

  async function run(fn: "join_ride" | "leave_ride" | "cancel_ride") {
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().rpc(fn, { p_id: ride.id });
    setBusy(false);
    if (err) {
      console.error(fn, err);
      setError(`${t.rideDetail.actionFailed} (${err.code || err.message})`);
      return;
    }
    setConfirmCancel(false);
    if (fn === "join_ride") notifyPush("ride_joined", ride.id);
    if (fn === "cancel_ride") notifyPush("ride_cancelled", ride.id);
    router.refresh();
  }

  async function share() {
    const when = `${dayLabel(ride)}, ${time} ${period}`;
    const res = await shareLink({ url: rideLink(ride.id), title: ride.title, text: t.share.rideText(ride.title, when) });
    setShareNote(res === "copied" ? t.share.copied : res === "failed" ? t.share.failed : null);
    if (res !== "shared") setTimeout(() => setShareNote(null), 3000);
  }

  // While a ride with a route is under way, pick up the host's Arrived/Departed taps. A light refresh
  // every 30 seconds, only while this screen is open and visible.
  const hasRoute = routeVisible && route.length > 1;
  useEffect(() => {
    if (!hasRoute || ride.cancelled) return;
    const start = new Date(ride.startsAtUtc).getTime();
    const id = setInterval(() => {
      const now = Date.now();
      if (document.visibilityState === "visible" && now > start - 3 * 3600_000 && now < start + 12 * 3600_000) router.refresh();
    }, 30_000);
    return () => clearInterval(id);
  }, [hasRoute, ride.cancelled, ride.startsAtUtc, router]);

  // Coming back from a shared link and signing in: join the ride for them, once.
  useEffect(() => {
    if (!autoJoin || autoJoined.current || inRide || ride.cancelled) return;
    autoJoined.current = true;
    createClient()
      .rpc("join_ride", { p_id: ride.id })
      .then(({ error: err }) => {
        if (!err) notifyPush("ride_joined", ride.id);
        router.replace(`/rides/${ride.id}`);
      });
  }, [autoJoin, inRide, ride.cancelled, ride.id, router]);

  const primary = "flex h-14 flex-1 items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98] disabled:opacity-60";
  const outline = "flex h-14 flex-1 items-center justify-center rounded-2xl border-[1.5px] border-line text-base font-bold active:scale-[0.98] disabled:opacity-60";

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-[calc(1rem+env(safe-area-inset-top))]">
        <Link
          href="/rides"
          aria-label={t.createRide.back}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
        >
          <Icon name="back" />
        </Link>
        <h1 className="flex-1 text-center text-[17px] font-bold">{t.rideDetail.title}</h1>
        {ride.convoyId ? (
          // Convoy rides open only for members, so there is no ride link to share.
          <span className="w-11" />
        ) : (
          <button
            type="button"
            onClick={share}
            aria-label={t.share.button}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
          >
            <Icon name="share" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="h-[180px]">
          <PlaceMap
            point={ride.spot ?? { lat: ride.lat, lng: ride.lng }}
            exact={Boolean(ride.spot)}
            label={
              routePoints
                ? t.route.mapLabel
                : ride.spot
                  ? (ride.placeName ?? ride.title)
                  : ride.area
                    ? t.rideDetail.areaLabel(ride.area)
                    : ride.title
            }
            route={routePoints}
          />
        </div>
        <div className="px-5 pb-6 pt-[18px]">
          {ride.cancelled ? (
            <span className="inline-flex h-7 items-center rounded-full bg-danger px-2.5 text-xs font-bold text-white">
              {t.rideDetail.cancelled}
            </span>
          ) : inRide ? (
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-surface px-2.5 text-xs font-bold text-surface-fg">
              <span className="text-ok">
                <Icon name="check" size={14} strokeWidth={3} />
              </span>
              {ride.mine ? t.rideDetail.organising : t.rideDetail.youreIn}
            </span>
          ) : (
            <span className="inline-flex h-[26px] items-center rounded-full bg-accent px-2.5 text-xs font-bold text-on-accent">
              {vehicleLabel[ride.vehicle]}
            </span>
          )}
          <h2 className="mt-3 font-display text-[28px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
            {ride.title}
          </h2>

          {routeVisible && (
            <RouteCard
              rideId={ride.id}
              timeZone={ride.timeZone}
              startsAtUtc={ride.startsAtUtc}
              route={route}
              mine={ride.mine}
              cancelled={ride.cancelled}
            />
          )}
          {!routeVisible && links && (
            <div className="mt-4 rounded-[18px] bg-surface p-4 text-surface-fg">
              <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-surface-muted">{t.rideDetail.meetingSpot}</div>
              <b className="mt-1.5 block text-base">{ride.placeName}</b>
              {ride.placeAddress && <span className="block text-[13px] text-surface-muted">{ride.placeAddress}</span>}
              <div className="mt-3 grid grid-cols-3 gap-2">
                {(
                  [
                    [t.rideDetail.googleMaps, links.google],
                    [t.rideDetail.waze, links.waze],
                    [t.rideDetail.appleMaps, links.apple],
                  ] as const
                ).map(([label, href]) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-12 items-center justify-center rounded-[14px] border-[1.5px] border-line px-1 text-center text-[13px] font-bold"
                  >
                    {label}
                  </a>
                ))}
              </div>
            </div>
          )}

          <InfoRow icon="cal" title={`${dayLabel(ride)}, ${time} ${period}`} hint={t.rideDetail.kmTime(timeZoneCity(ride.timeZone))} />
          {!ride.spot && (
            <InfoRow
              icon="pin"
              title={[ride.area ? t.rideDetail.areaLabel(ride.area) : null, ride.distanceKm != null ? t.ride.km(ride.distanceKm) : null]
                .filter(Boolean)
                .join(" · ") || t.rideDetail.exactLater}
              hint={ride.area || ride.distanceKm != null ? t.rideDetail.exactLater : undefined}
            />
          )}
          {!inRide && route.length > 1 && (
            <InfoRow icon="flag" title={t.route.stopsCount(route.length)} hint={t.route.joinToSee} />
          )}
          {ride.organiserId ? (
            <Link href={`/u/${ride.organiserId}`} className="mt-3.5 flex items-center gap-3 active:opacity-70">
              <Avatar name={ride.organiserName} path={ride.organiserAvatar} size={36} />
              <span className="min-w-0 flex-1">
                <b className="block text-base font-semibold">
                  {t.rideDetail.organisedBy(ride.mine ? t.rideDetail.you : ride.organiserName)}
                </b>
                <span className="block text-[13px] leading-[19px] text-muted">{t.rideDetail.viewProfile}</span>
              </span>
              <Icon name="chev" size={20} />
            </Link>
          ) : (
            <InfoRow
              icon="user"
              title={t.rideDetail.organisedBy(ride.mine ? t.rideDetail.you : ride.organiserName)}
              hint={vehicleLabel[ride.vehicle]}
            />
          )}
          {ride.notes && (
            <div className="mt-3.5 flex items-start gap-3">
              <span className="mt-0.5 shrink-0">
                <Icon name="notes" />
              </span>
              <span className="text-[15px] text-muted">{ride.notes}</span>
            </div>
          )}
          {ride.convoyId && (
            <Link href={`/convoys/${ride.convoyId}`} className="mt-3.5 flex items-start gap-3 active:opacity-70">
              <span className="mt-0.5 shrink-0">
                <Icon name="group" />
              </span>
              <span className="min-w-0 flex-1">
                <b className="block text-base font-semibold">{t.rideDetail.convoyRide(ride.convoyName ?? "")}</b>
                <span className="block text-[13px] leading-[19px] text-muted">{t.rideDetail.convoyOnly}</span>
              </span>
              <span className="mt-0.5 shrink-0 text-muted">
                <Icon name="chev" size={20} />
              </span>
            </Link>
          )}
          {ride.visibility === "private" && !ride.convoyId && (
            <div className="mt-3.5 flex items-start gap-3">
              <span className="mt-0.5 shrink-0">
                <Icon name="lock" />
              </span>
              <span>
                <b className="block text-base font-semibold">{t.rideDetail.privateBadge}</b>
                <span className="block text-[13px] leading-[19px] text-muted">
                  {ride.mine ? t.rideDetail.privateOrganiser : t.rideDetail.privateRider}
                </span>
              </span>
            </div>
          )}
          <section aria-label={t.rideDetail.whosGoing} className="mt-[18px]">
            <div className="flex items-center gap-2 text-sm text-muted">
              <Icon name="group" size={18} />
              <span>{t.rideDetail.going(ride.going)}</span>
            </div>
            {inRide ? (
              attendees.length > 0 && (
                <ul className="mt-2.5 flex flex-col gap-1.5">
                  {attendees.map((a, i) => {
                    const row = (
                      <>
                        <Avatar name={a.name} path={a.avatarPath} size={32} />
                        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                          {a.name}
                          {a.isMe && <span className="font-normal text-surface-muted"> ({t.rideDetail.youTag})</span>}
                        </span>
                        {a.kind !== "rider" && (
                          <span className="shrink-0 text-xs font-bold text-surface-muted">
                            {a.kind === "organiser" ? t.rideDetail.organiserTag : t.rideDetail.guestTag}
                          </span>
                        )}
                      </>
                    );
                    const cls = "flex items-center gap-3 rounded-[14px] bg-surface px-3.5 py-2.5 text-surface-fg";
                    return (
                      <li key={`${a.kind}-${i}`}>
                        {a.userId ? (
                          <Link href={`/u/${a.userId}`} className={`${cls} active:scale-[0.99]`}>
                            {row}
                          </Link>
                        ) : (
                          <div className={cls}>{row}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )
            ) : (
              <p className="mt-1 text-[13px] font-semibold">{t.rideDetail.joinToSee}</p>
            )}
          </section>
          {error && (
            <p role="alert" className="mt-3 text-sm font-semibold text-danger">
              {error}
            </p>
          )}
          {shareNote && (
            <p role="status" className="mt-3 text-sm font-semibold">
              {shareNote}
            </p>
          )}
          {!ride.mine && (
            <button
              type="button"
              onClick={() => setReporting(true)}
              className="mt-5 flex min-h-11 items-center text-[13px] font-semibold text-muted underline underline-offset-[3px]"
            >
              {t.rideDetail.reportRide}
            </button>
          )}
        </div>
      </div>

      {!ride.cancelled && (
        <div className="flex gap-3 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          {ride.mine ? (
            <>
              <Link href={`/rides/${ride.id}/edit`} className={primary}>
                {t.rideDetail.editRide}
              </Link>
              <button type="button" disabled={busy} onClick={() => setConfirmCancel(true)} className={outline}>
                {t.rideDetail.cancelRide}
              </button>
            </>
          ) : ride.joined ? (
            <button type="button" disabled={busy} onClick={() => run("leave_ride")} className={outline}>
              {busy ? t.rideDetail.working : t.rideDetail.cantMake}
            </button>
          ) : (
            <button type="button" disabled={busy} onClick={() => run("join_ride")} className={primary}>
              {busy ? t.rideDetail.working : t.rideDetail.imIn}
            </button>
          )}
        </div>
      )}

      {reporting && <ReportSheet type="ride" id={ride.id} title={t.report.rideTitle} onClose={() => setReporting(false)} />}

      {confirmCancel && (
        <ConfirmDialog
          title={t.rideDetail.cancelTitle}
          body={t.rideDetail.cancelBody}
          confirmLabel={busy ? t.rideDetail.working : t.rideDetail.cancelRide}
          cancelLabel={t.rideDetail.keep}
          busy={busy}
          error={error}
          onConfirm={() => run("cancel_ride")}
          onCancel={() => setConfirmCancel(false)}
        />
      )}
    </main>
  );
}
