"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { MeetPointPicker, type MeetPoint } from "@/components/MeetPointPicker";
import { RouteStopsEditor } from "@/components/RouteStopsEditor";
import { notifyPush } from "@/lib/push-client";
import { createClient } from "@/lib/supabase/client";
import type { RideDetail, Vehicle, Visibility } from "@/lib/rides";
import { t } from "@/lib/i18n";

const quick = [
  { key: "in30", minutes: 30, label: t.createRide.in30 },
  { key: "in1h", minutes: 60, label: t.createRide.in1h },
  { key: "in2h", minutes: 120, label: t.createRide.in2h },
  { key: "tomorrow", minutes: 1440, label: t.createRide.tomorrow },
] as const;

type When = (typeof quick)[number]["key"] | "custom";

type Audience = Visibility | "convoy";

const visibilities: { value: Audience; label: string; hint: string }[] = [
  { value: "public", label: t.createRide.public, hint: t.createRide.publicHint },
  { value: "private", label: t.createRide.private, hint: t.createRide.privateHint },
  { value: "convoy", label: t.createRide.convoy, hint: t.createRide.convoyHint },
];

const vehicles: { value: Vehicle; label: string }[] = [
  { value: "bike", label: t.ride.bikes },
  { value: "car", label: t.ride.cars },
  { value: "both", label: t.welcome.both },
];

function Field({ icon, error, children }: { icon: IconName; error?: boolean; children: React.ReactNode }) {
  return (
    <div
      className={`mb-3 flex items-start gap-3.5 rounded-[18px] border-[1.5px] bg-surface px-4 py-3.5 text-surface-fg ${
        error ? "border-danger" : "border-transparent"
      }`}
    >
      <span className="mt-3 shrink-0">
        <Icon name={icon} />
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

const labelClass = "block text-[11px] font-bold uppercase tracking-[0.06em] text-surface-muted";

// "2026-12-18T09:30" in this phone's time zone, the format a datetime-local input wants.
function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Start a ride: a name, a time, where to meet, who it's for. Times are saved in UTC and shown in
// the ride's time zone (taken from this phone, which is where the ride starts).
// The stops as the server wants them (in order), as text so two lists can be compared.
function stopsJson(stops: MeetPoint[]) {
  return JSON.stringify(
    stops.map((s) => ({
      lat: s.lat,
      lng: s.lng,
      name: s.placeName.trim() || t.createRide.droppedPin,
      address: s.placeAddress,
      place_id: s.placeId,
    })),
  );
}

export function CreateRideForm({
  defaultVehicle,
  edit,
  stops: savedStops = [],
  convoys = [],
  defaultConvoyId,
}: {
  defaultVehicle: Vehicle;
  edit?: RideDetail;
  // The Convoys this rider is in (new rides only), and one to start with (from a Convoy page).
  convoys?: { id: string; name: string }[];
  defaultConvoyId?: string;
  // When editing: the stops after the meetup, as saved.
  stops?: MeetPoint[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState(edit?.title ?? "");
  const [when, setWhen] = useState<When>(edit ? "custom" : "in30");
  const [custom, setCustom] = useState(edit ? toLocalInput(new Date(edit.startsAtUtc)) : "");
  const [point, setPoint] = useState<MeetPoint | null>(
    edit?.spot
      ? {
          lat: edit.spot.lat,
          lng: edit.spot.lng,
          placeName: edit.placeName ?? "",
          placeAddress: edit.placeAddress,
          placeId: null,
          area: edit.area,
        }
      : null,
  );
  const [vehicle, setVehicle] = useState<Vehicle>(edit?.vehicle ?? defaultVehicle);
  const startConvoy = convoys.find((c) => c.id === defaultConvoyId)?.id ?? null;
  const [audience, setAudience] = useState<Audience>(edit?.visibility ?? (startConvoy ? "convoy" : "public"));
  const [convoyId, setConvoyId] = useState<string | null>(startConvoy ?? convoys[0]?.id ?? null);
  // A ride that belongs to a Convoy stays a Convoy ride: who can see it isn't editable.
  const convoyLocked = Boolean(edit?.convoyId);
  const [notes, setNotes] = useState(edit?.notes ?? "");
  const [stops, setStops] = useState<MeetPoint[]>(savedStops);
  // What the server has for the stops, so they are only re-saved when they changed (saving resets
  // the host's Arrived/Departed ticks).
  const [savedJson, setSavedJson] = useState(() => stopsJson(savedStops));
  const [initialStops] = useState(() => stopsJson(savedStops));
  // Set once the ride exists, so pressing save again after a stops error updates it instead of making a second ride.
  const [rideId, setRideId] = useState<string | null>(edit?.id ?? null);
  const [now, setNow] = useState(() => new Date());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  function startsAt(): Date | null {
    if (when === "custom") return custom ? new Date(custom) : null;
    const minutes = quick.find((q) => q.key === when)!.minutes;
    const d = new Date(now.getTime() + minutes * 60_000);
    d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
    return d;
  }

  const start = startsAt();
  const preview = start
    ? new Intl.DateTimeFormat("en", { weekday: "short", hour: "numeric", minute: "2-digit" }).format(start)
    : "";
  const timeZone = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC";

  const nameBad = tried && title.trim().length === 0;
  const meetBad = tried && !point;
  const unchangedTime = Boolean(edit && start && start.getTime() === new Date(edit.startsAtUtc).getTime());
  const timeProblem = unchangedTime
    ? null
    : start && start.getTime() < now.getTime() - 60_000
      ? t.createRide.pastError
      : start && start.getTime() > now.getTime() + 14 * 86_400_000
        ? t.createRide.farError
        : tried && !start
          ? t.createRide.pastError
          : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setProblem(null);
    if (title.trim().length === 0 || !point || !start || timeProblem) return;
    setBusy(true);
    const fields = {
      p_title: title.trim(),
      p_vehicle: vehicle,
      p_starts_at: start.toISOString(),
      p_time_zone: timeZone,
      p_lat: point.lat,
      p_lng: point.lng,
      p_place_name: point.placeName.trim() || t.createRide.droppedPin,
      p_place_address: point.placeAddress,
      p_area_label: point.area,
      p_notes: notes.trim() || null,
      p_place_id: point.placeId,
      p_visibility: audience === "convoy" ? "private" : audience,
    };
    const { data, error } = rideId
      ? await createClient().rpc("update_ride", { p_id: rideId, ...fields })
      : await createClient().rpc("create_ride", { ...fields, p_convoy_id: audience === "convoy" ? convoyId : null });
    const id = rideId ?? (data as string | null);
    if (error || !id) {
      console.error(rideId ? "update_ride failed" : "create_ride failed", error);
      setBusy(false);
      setProblem(
        error?.code === "54000"
          ? t.createRide.tooMany
          : `${rideId ? t.createRide.saveFailed : t.createRide.failed} (${error?.code || error?.message || "unknown"})`,
      );
      return;
    }
    setRideId(id);
    const wanted = stopsJson(stops);
    if (wanted !== savedJson) {
      const { error: stopsError } = await createClient().rpc("set_ride_stops", { p_id: id, p_stops: JSON.parse(wanted) });
      if (stopsError) {
        console.error("set_ride_stops failed", stopsError);
        setBusy(false);
        setProblem(`${t.createRide.stopsFailed} (${stopsError.code || stopsError.message})`);
        return;
      }
      setSavedJson(wanted);
    }
    // Tell the people involved: a new Convoy ride goes to the Convoy; an edit that moved the time, the
    // meeting spot or the route goes to the riders who joined.
    if (!edit && audience === "convoy") notifyPush("convoy_ride", id);
    if (edit) {
      const moved =
        !edit.spot ||
        Math.abs(edit.spot.lat - point.lat) > 0.00005 ||
        Math.abs(edit.spot.lng - point.lng) > 0.00005 ||
        !unchangedTime ||
        wanted !== initialStops;
      if (moved) notifyPush("ride_updated", id);
    }
    router.replace(`/rides/${id}`);
    router.refresh();
  }

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-[calc(1rem+env(safe-area-inset-top))]">
        <Link
          href={edit ? `/rides/${edit.id}` : "/rides"}
          aria-label={t.createRide.back}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
        >
          <Icon name="back" />
        </Link>
        <h1 className="flex-1 text-center text-[17px] font-bold">{edit ? t.createRide.editTitle : t.createRide.title}</h1>
        <span className="w-11" />
      </div>

      <form id="create-ride" onSubmit={submit} noValidate className="flex-1 overflow-y-auto px-5 pb-4 pt-1">
        <Field icon="flag" error={nameBad}>
          <label htmlFor="ride-title" className={labelClass}>
            {t.createRide.name}
          </label>
          <input
            id="ride-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            placeholder={t.createRide.namePlaceholder}
            autoComplete="off"
            className="block w-full bg-transparent py-0.5 text-base font-medium outline-none placeholder:text-surface-muted"
          />
        </Field>
        {nameBad && <p className="-mt-1 mb-3 ml-1 text-[13px] font-semibold">{t.createRide.nameError}</p>}

        <Field icon="clock" error={Boolean(timeProblem)}>
          <span className={labelClass}>{t.createRide.when}</span>
          <b className="mt-0.5 block text-base" suppressHydrationWarning>
            {preview || "\u00a0"}
          </b>
          <span className="block text-[13px] text-surface-muted" suppressHydrationWarning>
            {when === "in30" ? t.createRide.thirtyFromNow : timeZone.split("/").pop()?.replace(/_/g, " ")}
          </span>
          <div role="group" aria-label={t.createRide.when} className="mt-2.5 flex flex-wrap gap-2">
            {[...quick.map((q) => ({ key: q.key as When, label: q.label })), { key: "custom" as When, label: t.createRide.custom }].map(
              (q) => (
                <button
                  key={q.key}
                  type="button"
                  aria-pressed={when === q.key}
                  onClick={() => setWhen(q.key)}
                  className={`h-9 rounded-full border-[1.5px] px-3 text-[13px] font-semibold ${
                    when === q.key ? "border-accent bg-accent text-on-accent" : "border-line"
                  }`}
                >
                  {q.label}
                </button>
              ),
            )}
          </div>
          {when === "custom" && (
            <input
              type="datetime-local"
              aria-label={t.createRide.customLabel}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              className="mt-2.5 block h-11 w-full min-w-0 max-w-full appearance-none rounded-xl border-[1.5px] border-line bg-transparent px-3 text-left text-base [&::-webkit-date-and-time-value]:min-w-0 [&::-webkit-date-and-time-value]:text-left"
            />
          )}
        </Field>
        {timeProblem && <p className="-mt-1 mb-3 ml-1 text-[13px] font-semibold">{timeProblem}</p>}

        <Field icon="pin" error={meetBad}>
          <MeetPointPicker value={point} onChange={setPoint} error={meetBad} />
        </Field>

        <RouteStopsEditor stops={stops} onChange={setStops} />

        <div className="mb-2 mt-1.5 text-xs font-bold uppercase tracking-[0.06em] text-muted">{t.createRide.whoFor}</div>
        <div role="group" aria-label={t.createRide.whoFor} className="mb-3 flex gap-1 rounded-[14px] bg-surface p-1">
          {vehicles.map((v) => (
            <button
              key={v.value}
              type="button"
              aria-pressed={vehicle === v.value}
              onClick={() => setVehicle(v.value)}
              className={`h-10 flex-1 rounded-[10px] text-sm font-bold ${
                vehicle === v.value ? "bg-accent text-on-accent" : "text-surface-muted"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="mb-2 mt-1.5 text-xs font-bold uppercase tracking-[0.06em] text-muted">{t.createRide.visibility}</div>
        {convoyLocked ? (
          <p className="mb-3 ml-1 flex items-start gap-2 text-[13px] leading-[19px] text-muted">
            <Icon name="group" size={18} />
            {t.createRide.convoyFixed(edit?.convoyName ?? "")}
          </p>
        ) : (
          <>
            <div role="group" aria-label={t.createRide.visibility} className="flex gap-1 rounded-[14px] bg-surface p-1">
              {visibilities
                .filter((v) => v.value !== "convoy" || convoys.length > 0)
                .map((v) => (
                  <button
                    key={v.value}
                    type="button"
                    aria-pressed={audience === v.value}
                    onClick={() => setAudience(v.value)}
                    className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[10px] text-sm font-bold ${
                      audience === v.value ? "bg-accent text-on-accent" : "text-surface-muted"
                    }`}
                  >
                    {v.value === "private" && <Icon name="lock" size={15} />}
                    {v.value === "convoy" && <Icon name="group" size={15} />}
                    {v.label}
                  </button>
                ))}
            </div>
            {audience === "convoy" && convoys.length > 1 && (
              <div className="mt-2 rounded-[14px] bg-surface px-3.5 py-2.5 text-surface-fg">
                <label htmlFor="ride-convoy" className={labelClass}>
                  {t.createRide.convoyPick}
                </label>
                <select
                  id="ride-convoy"
                  value={convoyId ?? ""}
                  onChange={(e) => setConvoyId(e.target.value)}
                  className="mt-0.5 block h-9 w-full bg-transparent text-base font-medium outline-none"
                >
                  {convoys.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <p className="mb-3 ml-1 mt-2 text-[13px] leading-[19px] text-muted">
              {audience === "convoy" && convoys.length === 1
                ? t.createRide.convoyFixed(convoys[0].name)
                : visibilities.find((v) => v.value === audience)?.hint}
            </p>
          </>
        )}

        <Field icon="notes">
          <label htmlFor="ride-notes" className={labelClass}>
            {t.createRide.notes}
          </label>
          <textarea
            id="ride-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder={t.createRide.notesPlaceholder}
            className="block w-full resize-none bg-transparent py-0.5 text-base font-medium outline-none placeholder:text-surface-muted"
          />
        </Field>
        {problem && (
          <p role="alert" className="mb-2 text-sm font-semibold text-danger">
            {problem}
          </p>
        )}
      </form>

      <div className="px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <button
          type="submit"
          form="create-ride"
          disabled={busy}
          className="flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98] disabled:opacity-60"
        >
          {busy ? (rideId ? t.createRide.saving : t.createRide.creating) : rideId ? t.createRide.save : t.createRide.create}
        </button>
      </div>
    </main>
  );
}
