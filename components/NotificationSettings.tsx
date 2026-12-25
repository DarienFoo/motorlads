"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { currentSubscription, pushSupport, subscribeDevice, vapidPublicKey, type PushSupport } from "@/lib/push-client";
import { t } from "@/lib/i18n";

type Settings = { chats: boolean; rides: boolean; friends: boolean; announcements: boolean };
type State = "loading" | "off" | "on" | "denied";

const categories: { key: keyof Settings; label: string; hint: string }[] = [
  { key: "chats", label: t.notifications.chats, hint: t.notifications.chatsHint },
  { key: "rides", label: t.notifications.rides, hint: t.notifications.ridesHint },
  { key: "friends", label: t.notifications.friends, hint: t.notifications.friendsHint },
  { key: "announcements", label: t.notifications.announcements, hint: t.notifications.announcementsHint },
];

// Settings > Notifications: turn push on for this device (the browser asks permission only when the
// rider taps), choose what to hear about, and send a test.
export function NotificationSettings({ isAdmin = false }: { isAdmin?: boolean }) {
  const [support, setSupport] = useState<PushSupport>("ready");
  const [state, setState] = useState<State>("loading");
  const [settings, setSettings] = useState<Settings>({ chats: true, rides: true, friends: true, announcements: true });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const configured = Boolean(vapidPublicKey());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const s = pushSupport();
      setSupport(s);
      const { data } = await createClient().rpc("my_notification_settings");
      const row = (data as Settings[] | null)?.[0];
      if (!cancelled && row) setSettings(row);
      if (s !== "ready") return;
      if (Notification.permission === "denied") {
        if (!cancelled) setState("denied");
        return;
      }
      const sub = await currentSubscription().catch(() => null);
      if (!cancelled) setState(sub && Notification.permission === "granted" ? "on" : "off");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function turnOn() {
    setBusy(true);
    setError(null);
    setNote(null);
    const res = await subscribeDevice();
    if (!res.ok) {
      setBusy(false);
      if (res.reason === "denied") setState("denied");
      else setError(res.detail ? `${t.notifications.failed} (${res.detail})` : t.notifications.failed);
      return;
    }
    const { error: err } = await createClient().rpc("save_push_subscription", {
      p_endpoint: res.endpoint,
      p_p256dh: res.p256dh,
      p_auth: res.auth,
    });
    setBusy(false);
    if (err) {
      console.error("save_push_subscription failed", err);
      setError(t.notifications.failed);
      return;
    }
    setState("on");
  }

  async function turnOff() {
    setBusy(true);
    setError(null);
    setNote(null);
    const sub = await currentSubscription().catch(() => null);
    if (sub) {
      await createClient().rpc("remove_push_subscription", { p_endpoint: sub.endpoint });
      await sub.unsubscribe().catch(() => {});
    }
    setBusy(false);
    setState("off");
  }

  async function toggle(key: keyof Settings) {
    const next = { ...settings, [key]: !settings[key] };
    setSettings(next);
    const { error: err } = await createClient().rpc("set_notification_settings", {
      p_chats: next.chats,
      p_rides: next.rides,
      p_friends: next.friends,
      p_announcements: next.announcements,
    });
    if (err) {
      setSettings(settings);
      setError(t.notifications.failed);
    }
  }

  async function test() {
    setNote(null);
    setError(null);
    const res = await fetch("/api/push/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "test" }),
    }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as { sent?: number } | null;
    if (json && (json.sent ?? 0) > 0) setNote(t.notifications.testSent);
    else setError(t.notifications.testFailed);
  }

  const statusText = !configured
    ? t.notifications.notReady
    : support === "needs-install"
      ? t.notifications.needsInstall
      : support === "unsupported"
        ? t.notifications.unsupported
        : state === "denied"
          ? t.notifications.denied
          : null;

  return (
    <div>
      <div className="rounded-[18px] bg-surface p-4 text-surface-fg">
        <div className="flex items-center justify-between gap-3">
          <span>
            <b className="block text-base">{t.notifications.deviceTitle}</b>
            <span className="block text-[13px] text-surface-muted">
              {state === "on" ? t.notifications.deviceOn : t.notifications.deviceOff}
            </span>
          </span>
          {!statusText && state !== "loading" && (
            <button
              type="button"
              disabled={busy}
              onClick={state === "on" ? turnOff : turnOn}
              className={`h-11 shrink-0 rounded-xl px-4 text-sm font-bold active:scale-95 disabled:opacity-60 ${
                state === "on" ? "border-[1.5px] border-line" : "bg-accent text-on-accent"
              }`}
            >
              {busy ? t.notifications.working : state === "on" ? t.notifications.turnOff : t.notifications.turnOn}
            </button>
          )}
        </div>
        {statusText && <p className="mt-2 text-[13px] leading-[19px] text-surface-muted">{statusText}</p>}
        {!configured && isAdmin && (
          <Link href="/admin" className="mt-2 inline-block text-[13px] font-bold underline">
            {t.notifications.setupKeys}
          </Link>
        )}
        {!statusText && <p className="mt-2 text-[13px] leading-[19px] text-surface-muted">{t.notifications.hint}</p>}
      </div>

      <h3 className="mb-2 mt-4 text-xs font-bold uppercase tracking-[0.06em] text-muted">{t.notifications.categories}</h3>
      <ul className="rounded-[18px] bg-surface px-4 text-surface-fg">
        {categories.map((c, i) => (
          <li key={c.key} className={`flex items-center justify-between gap-3 py-3 ${i > 0 ? "border-t border-line" : ""}`}>
            <span className="min-w-0">
              <b className="block text-[15px]">{c.label}</b>
              <span className="block text-[13px] leading-[18px] text-surface-muted">{c.hint}</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={settings[c.key]}
              aria-label={c.label}
              onClick={() => toggle(c.key)}
              className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${settings[c.key] ? "bg-fg" : "bg-black/20"}`}
            >
              <span
                className={`absolute top-1 h-6 w-6 rounded-full bg-bg transition-all ${settings[c.key] ? "left-7" : "left-1"}`}
              />
            </button>
          </li>
        ))}
      </ul>

      {state === "on" && (
        <button
          type="button"
          onClick={test}
          className="mt-3 flex h-12 w-full items-center justify-center rounded-2xl border-[1.5px] border-line text-[15px] font-bold active:scale-[0.99]"
        >
          {t.notifications.test}
        </button>
      )}
      {note && (
        <p role="status" className="mt-2 text-sm font-semibold">
          {note}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
