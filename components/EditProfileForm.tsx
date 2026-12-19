"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { removePhoto, replacePhoto } from "@/lib/avatar";
import type { PublicProfile } from "@/lib/rides";
import { createClient } from "@/lib/supabase/client";
import { COVERS, COVER_COLORS, MAX_TAGS, STYLE_TAGS, type Cover } from "@/lib/profile-style";
import { brandsFor, MAX_GARAGE, vehicleLabel, type GarageKind, type GarageVehicle } from "@/lib/vehicles";
import { t } from "@/lib/i18n";

type Ride = "bike" | "car" | "both";
const rideOptions: { value: Ride; label: string }[] = [
  { value: "bike", label: t.ride.bikes },
  { value: "car", label: t.ride.cars },
  { value: "both", label: t.welcome.both },
];
const BIO_MAX = 300;
const OTHER = "__other__";

const label = "mb-2 mt-5 block text-xs font-bold uppercase tracking-[0.06em] text-muted";
const input =
  "block h-12 w-full rounded-xl border-[1.5px] border-line bg-transparent px-3 text-base outline-none placeholder:text-muted";

export function EditProfileForm({ userId, profile }: { userId: string; profile: PublicProfile }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(profile.name);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [ride, setRide] = useState<Ride | null>(profile.vehicle);
  const [garage, setGarage] = useState<GarageVehicle[]>(profile.garage);
  const [cover, setCover] = useState<Cover>(profile.cover);
  const [tags, setTags] = useState<string[]>(profile.tags);
  const [showPast, setShowPast] = useState(profile.showPast);
  const [showGarage, setShowGarage] = useState(profile.showGarage);
  const [photo, setPhoto] = useState<string | null>(profile.avatarPath);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [tried, setTried] = useState(false);

  // The "add a vehicle" row.
  const [kind, setKind] = useState<GarageKind>("bike");
  const [brand, setBrand] = useState("");
  const [otherBrand, setOtherBrand] = useState("");
  const [model, setModel] = useState("");

  const chosenBrand = brand === OTHER ? otherBrand.trim() : brand;
  const full = garage.length >= MAX_GARAGE;

  function addVehicle() {
    if (!chosenBrand || full) return;
    setGarage((g) => [...g, { kind, brand: chosenBrand.slice(0, 40), model: model.trim().slice(0, 40) }]);
    setBrand("");
    setOtherBrand("");
    setModel("");
  }

  async function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoBusy(true);
    setPhotoFailed(false);
    try {
      setPhoto(await replacePhoto(createClient(), userId, file, photo));
      router.refresh();
    } catch (err) {
      console.error("photo upload failed", err);
      setPhotoFailed(true);
    }
    setPhotoBusy(false);
  }

  async function dropPhoto() {
    setPhotoBusy(true);
    setPhotoFailed(false);
    try {
      await removePhoto(createClient(), photo);
      setPhoto(null);
      router.refresh();
    } catch (err) {
      console.error("photo remove failed", err);
      setPhotoFailed(true);
    }
    setPhotoBusy(false);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setProblem(null);
    if (name.trim().length === 0) return;
    setBusy(true);
    // A vehicle typed into the add row but not added yet is added for them.
    const list =
      chosenBrand && !full ? [...garage, { kind, brand: chosenBrand.slice(0, 40), model: model.trim().slice(0, 40) }] : garage;
    const { error } = await createClient().rpc("update_profile", {
      p_name: name.trim(),
      p_bio: bio.trim() || null,
      p_vehicle: ride,
      p_garage: list,
      p_cover: cover,
      p_tags: tags,
      p_show_past: showPast,
      p_show_garage: showGarage,
    });
    if (error) {
      console.error("update_profile failed", error);
      setBusy(false);
      setProblem(`${t.editProfile.saveFailed} (${error.code || error.message})`);
      return;
    }
    router.replace("/profile");
    router.refresh();
  }

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-[calc(1rem+env(safe-area-inset-top))]">
        <Link
          href="/profile"
          aria-label={t.editProfile.back}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
        >
          <Icon name="back" />
        </Link>
        <h1 className="flex-1 text-center text-[17px] font-bold">{t.editProfile.title}</h1>
        <span className="w-11" />
      </div>

      <form id="edit-profile" onSubmit={save} noValidate className="flex-1 overflow-y-auto px-5 pb-4">
        <div className="mt-2 flex items-center gap-4">
          <Avatar name={name} path={photo} size={88} />
          <div className="flex flex-col items-start gap-1.5">
            <input ref={fileRef} type="file" accept="image/*" onChange={pickPhoto} className="hidden" aria-label={t.editProfile.photo} />
            <button
              type="button"
              disabled={photoBusy}
              onClick={() => fileRef.current?.click()}
              className="inline-flex h-11 items-center rounded-full bg-accent px-4 text-sm font-bold text-on-accent active:scale-[0.98] disabled:opacity-60"
            >
              {photoBusy ? t.editProfile.photoWorking : photo ? t.editProfile.changePhoto : t.editProfile.addPhoto}
            </button>
            {photo && !photoBusy && (
              <button type="button" onClick={dropPhoto} className="min-h-11 text-sm font-semibold underline underline-offset-[3px]">
                {t.editProfile.removePhoto}
              </button>
            )}
          </div>
        </div>
        <p className="mt-2 text-[13px] leading-[19px] text-muted">{t.editProfile.photoHint}</p>
        {photoFailed && (
          <p role="alert" className="mt-1 text-sm font-semibold text-danger">
            {t.editProfile.photoFailed}
          </p>
        )}

        <label htmlFor="profile-name" className={label}>
          {t.editProfile.name}
        </label>
        <input
          id="profile-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          autoComplete="off"
          className={`${input} ${tried && !name.trim() ? "border-danger" : ""}`}
        />
        {tried && !name.trim() && <p className="mt-1.5 text-[13px] font-semibold">{t.editProfile.nameError}</p>}

        <label htmlFor="profile-bio" className={label}>
          {t.editProfile.bio}
        </label>
        <textarea
          id="profile-bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          maxLength={BIO_MAX}
          rows={4}
          placeholder={t.editProfile.bioPlaceholder}
          className="block w-full resize-none rounded-xl border-[1.5px] border-line bg-transparent p-3 text-base outline-none placeholder:text-muted"
        />
        <div className="mt-1 text-right text-xs text-muted">{t.editProfile.bioCount(bio.length, BIO_MAX)}</div>

        <span className={label}>{t.editProfile.youRide}</span>
        <div role="group" aria-label={t.editProfile.youRide} className="flex gap-1 rounded-[14px] bg-surface p-1">
          {rideOptions.map((o) => (
            <button
              key={o.value}
              type="button"
              aria-pressed={ride === o.value}
              onClick={() => setRide(o.value)}
              className={`h-10 flex-1 rounded-[10px] text-sm font-bold ${
                ride === o.value ? "bg-accent text-on-accent" : "text-surface-muted"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>

        <span className={label}>{t.profileStyle.cover}</span>
        <div role="group" aria-label={t.profileStyle.cover} className="flex gap-3">
          {COVERS.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cover === c}
              onClick={() => setCover(c)}
              className="flex-1 text-center"
            >
              <span
                className={`relative block h-16 overflow-hidden rounded-2xl border-[1.5px] border-line ${
                  cover === c ? "outline outline-[3px] outline-offset-[3px] outline-accent" : ""
                }`}
                style={{ background: COVER_COLORS[c].bg }}
              >
                <svg width="100%" height="64" viewBox="0 0 100 64" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M-5 50 C 20 15, 40 60, 60 30 S 90 10, 105 25" stroke={COVER_COLORS[c].line} strokeWidth="2.5" fill="none" />
                </svg>
              </span>
              <span className={`mt-2 block text-[13px] ${cover === c ? "font-bold" : "font-semibold"}`}>
                {t.profileStyle.coverNames[c]}
              </span>
            </button>
          ))}
        </div>

        <span className={label}>
          {t.profileStyle.tags} <span className="font-normal normal-case tracking-normal">· {t.profileStyle.tagsHint}</span>
        </span>
        <div role="group" aria-label={t.profileStyle.tags} className="flex flex-wrap gap-2">
          {STYLE_TAGS.map((tag) => {
            const on = tags.includes(tag);
            const locked = !on && tags.length >= MAX_TAGS;
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={on}
                disabled={locked}
                onClick={() => setTags((cur) => (on ? cur.filter((x) => x !== tag) : [...cur, tag]))}
                className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold disabled:opacity-40 ${
                  on ? "bg-accent text-on-accent" : "bg-surface text-surface-fg"
                }`}
              >
                {t.profileStyle.tagNames[tag]}
                {on && <Icon name="check" size={14} strokeWidth={3} />}
              </button>
            );
          })}
        </div>

        <span className={label}>{t.profileStyle.privacy}</span>
        {(
          [
            [t.profileStyle.showPast, t.profileStyle.showPastHint, showPast, setShowPast],
            [t.profileStyle.showGarage, null, showGarage, setShowGarage],
          ] as const
        ).map(([title, hint, on, set]) => (
          <button
            key={title}
            type="button"
            role="switch"
            aria-checked={on}
            onClick={() => set(!on)}
            className="mb-2 flex min-h-[60px] w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-left text-surface-fg"
          >
            <span className="flex-1">
              <span className="block font-semibold">{title}</span>
              {hint && <span className="block text-[13px] leading-[18px] text-surface-muted">{hint}</span>}
            </span>
            <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full ${on ? "bg-accent" : "bg-line"}`}>
              <span className={`absolute top-[3px] h-[22px] w-[22px] rounded-full bg-on-accent ${on ? "right-[3px]" : "left-[3px]"}`} />
            </span>
          </button>
        ))}

        <span className={label}>{t.editProfile.garage}</span>
        <p className="-mt-1 mb-2 text-[13px] leading-[19px] text-muted">{t.editProfile.garageHint} {t.profileStyle.mainHint}</p>
        {garage.length > 0 && (
          <ul className="mb-3 flex flex-col gap-1.5">
            {garage.map((v, i) => (
              <li key={`${v.brand}-${v.model}-${i}`} className="flex items-center gap-3 rounded-[14px] bg-surface px-3.5 py-2.5 text-surface-fg">
                <Icon name={v.kind === "car" ? "car" : "bike"} size={20} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{vehicleLabel(v)}</span>
                <button
                  type="button"
                  aria-pressed={Boolean(v.main)}
                  aria-label={v.main ? t.profileStyle.isMain(vehicleLabel(v)) : t.profileStyle.makeMain(vehicleLabel(v))}
                  onClick={() => setGarage((g) => g.map((x, j) => ({ ...x, main: j === i ? !x.main : false })))}
                  className={`flex h-9 w-9 items-center justify-center rounded-full active:scale-95 ${v.main ? "bg-accent text-on-accent" : "text-surface-muted"}`}
                >
                  <Icon name="star" size={20} />
                </button>
                <button
                  type="button"
                  aria-label={t.editProfile.remove(vehicleLabel(v))}
                  onClick={() => setGarage((g) => g.filter((_, j) => j !== i))}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-surface-muted active:scale-95"
                >
                  <span aria-hidden className="text-xl leading-none">
                    ×
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {full ? (
          <p className="text-[13px] font-semibold">{t.editProfile.garageFull}</p>
        ) : (
          <div className="rounded-[18px] border-[1.5px] border-line p-3">
            <div role="group" aria-label={t.editProfile.garage} className="mb-2.5 flex gap-1 rounded-[14px] bg-surface p-1">
              {(["bike", "car"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => {
                    setKind(k);
                    setBrand("");
                    setOtherBrand("");
                  }}
                  className={`h-10 flex-1 rounded-[10px] text-sm font-bold ${kind === k ? "bg-accent text-on-accent" : "text-surface-muted"}`}
                >
                  {k === "bike" ? t.editProfile.kindBike : t.editProfile.kindCar}
                </button>
              ))}
            </div>
            <div className="relative mb-2.5">
            <select
              aria-label={t.editProfile.brand}
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className={`${input} appearance-none bg-bg pr-10`}
            >
              <option value="">{t.editProfile.brandPlaceholder}</option>
              {brandsFor(kind).map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
              <option value={OTHER}>{t.editProfile.other}</option>
            </select>
              <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-muted">
                <Icon name="chev" size={18} />
              </span>
            </div>
            {brand === OTHER && (
              <input
                aria-label={t.editProfile.otherPlaceholder}
                value={otherBrand}
                onChange={(e) => setOtherBrand(e.target.value)}
                maxLength={40}
                placeholder={t.editProfile.otherPlaceholder}
                className={`${input} mb-2.5`}
              />
            )}
            <input
              aria-label={t.editProfile.model}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              maxLength={40}
              placeholder={t.editProfile.modelPlaceholder}
              className={`${input} mb-2.5`}
            />
            <button
              type="button"
              disabled={!chosenBrand}
              onClick={addVehicle}
              className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-line text-sm font-bold disabled:opacity-50"
            >
              <Icon name="plus" size={16} strokeWidth={3} />
              {t.editProfile.add}
            </button>
          </div>
        )}
        {problem && (
          <p role="alert" className="mt-4 text-sm font-semibold text-danger">
            {problem}
          </p>
        )}
      </form>

      <div className="px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <button
          type="submit"
          form="edit-profile"
          disabled={busy}
          className="flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98] disabled:opacity-60"
        >
          {busy ? t.editProfile.saving : t.editProfile.save}
        </button>
      </div>
    </main>
  );
}
