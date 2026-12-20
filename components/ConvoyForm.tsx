"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { createClient } from "@/lib/supabase/client";
import type { ConvoyDetail } from "@/lib/convoys";
import type { Vehicle } from "@/lib/rides";
import { t } from "@/lib/i18n";

const vehicles: { value: Vehicle; label: string }[] = [
  { value: "bike", label: t.ride.bikes },
  { value: "car", label: t.ride.cars },
  { value: "both", label: t.welcome.both },
];

const labelClass = "block text-[11px] font-bold uppercase tracking-[0.06em] text-surface-muted";

// Start a Convoy, or edit one (owner and admins): a name, a short description, bikes/cars/both.
export function ConvoyForm({ defaultVehicle, edit }: { defaultVehicle: Vehicle; edit?: ConvoyDetail }) {
  const router = useRouter();
  const [name, setName] = useState(edit?.name ?? "");
  const [description, setDescription] = useState(edit?.description ?? "");
  const [vehicle, setVehicle] = useState<Vehicle>(edit?.vehicle ?? defaultVehicle);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const nameBad = tried && name.trim().length < 2;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setProblem(null);
    if (name.trim().length < 2) return;
    setBusy(true);
    const supabase = createClient();
    const fields = { p_name: name.trim(), p_description: description.trim() || null, p_vehicle: vehicle };
    const { data, error } = edit
      ? await supabase.rpc("update_convoy", { p_id: edit.id, ...fields })
      : await supabase.rpc("create_convoy", fields);
    const id = edit?.id ?? (data as string | null);
    if (error || !id) {
      console.error(edit ? "update_convoy failed" : "create_convoy failed", error);
      setBusy(false);
      setProblem(
        error?.code === "54000"
          ? t.convoy.tooMany
          : `${edit ? t.convoy.saveFailed : t.convoy.createFailed} (${error?.code || error?.message || "unknown"})`,
      );
      return;
    }
    router.replace(`/convoys/${id}`);
    router.refresh();
  }

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-[calc(1rem+env(safe-area-inset-top))]">
        <Link
          href={edit ? `/convoys/${edit.id}` : "/social?tab=convoys"}
          aria-label={t.createRide.back}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
        >
          <Icon name="back" />
        </Link>
        <h1 className="flex-1 text-center text-[17px] font-bold">{edit ? t.convoy.editTitle : t.convoy.newTitle}</h1>
        <span className="w-11" />
      </div>

      <form id="convoy-form" onSubmit={submit} noValidate className="flex-1 overflow-y-auto px-5 pb-4 pt-1">
        <div
          className={`mb-3 rounded-[18px] border-[1.5px] bg-surface px-4 py-3.5 text-surface-fg ${nameBad ? "border-danger" : "border-transparent"}`}
        >
          <label htmlFor="convoy-name" className={labelClass}>
            {t.convoy.name}
          </label>
          <input
            id="convoy-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder={t.convoy.namePlaceholder}
            autoComplete="off"
            className="block w-full bg-transparent py-0.5 text-base font-medium outline-none placeholder:text-surface-muted"
          />
        </div>
        {nameBad && <p className="-mt-1 mb-3 ml-1 text-[13px] font-semibold">{t.convoy.nameError}</p>}

        <div className="mb-3 rounded-[18px] border-[1.5px] border-transparent bg-surface px-4 py-3.5 text-surface-fg">
          <label htmlFor="convoy-about" className={labelClass}>
            {t.convoy.description}
          </label>
          <textarea
            id="convoy-about"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={300}
            placeholder={t.convoy.descriptionPlaceholder}
            className="block w-full resize-none bg-transparent py-0.5 text-base font-medium outline-none placeholder:text-surface-muted"
          />
        </div>

        <div className="mb-2 mt-1.5 text-xs font-bold uppercase tracking-[0.06em] text-muted">{t.convoy.vehicle}</div>
        <div role="group" aria-label={t.convoy.vehicle} className="mb-3 flex gap-1 rounded-[14px] bg-surface p-1">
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
        <p className="ml-1 text-[13px] leading-[19px] text-muted">{t.convoy.inviteHint}</p>
        {problem && (
          <p role="alert" className="mt-3 text-sm font-semibold text-danger">
            {problem}
          </p>
        )}
      </form>

      <div className="px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <button
          type="submit"
          form="convoy-form"
          disabled={busy}
          className="flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98] disabled:opacity-60"
        >
          {busy ? (edit ? t.convoy.saving : t.convoy.creating) : edit ? t.convoy.save : t.convoy.create}
        </button>
      </div>
    </main>
  );
}
