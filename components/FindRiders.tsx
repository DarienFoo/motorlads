"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { notifyPush } from "@/lib/push-client";
import { createClient } from "@/lib/supabase/client";
import { findRiders, FRIENDS_CHANGED, type FoundRider } from "@/lib/social";
import { t } from "@/lib/i18n";

const vehicleLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;
const monthYear = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });

// "Find riders" on the Friends tab: type the start of a first name, then add them. Only first name, vehicle type
// and photo are shown (the same as a shared profile); tap a row to open the full profile.
export function FindRiders() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<FoundRider[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "failed" | "limit">("idle");
  const [busy, setBusy] = useState<string | null>(null);
  const latest = useRef(0);
  const q = query.trim();

  useEffect(() => {
    const id = ++latest.current;
    if (q.length < 2) return;
    // Wait for a pause in typing so one word is one search.
    const timer = setTimeout(async () => {
      const res = await findRiders(createClient(), q);
      if (id !== latest.current) return;
      setRows(res.rows);
      setState(res.error === "limit" ? "limit" : res.error ? "failed" : "done");
    }, 350);
    return () => clearTimeout(timer);
  }, [q]);

  function onType(value: string) {
    setQuery(value);
    setState(value.trim().length >= 2 ? "loading" : "idle");
    if (value.trim().length < 2) setRows([]);
  }

  async function act(r: FoundRider) {
    setBusy(r.userId);
    const supabase = createClient();
    const accept = r.status === "received";
    const { data, error } = accept
      ? await supabase.rpc("respond_friend", { p_id: r.userId, p_accept: true })
      : r.status === "sent"
        ? await supabase.rpc("remove_friend", { p_id: r.userId })
        : await supabase.rpc("request_friend", { p_id: r.userId });
    setBusy(null);
    if (error) {
      setState(error.code === "54000" ? "limit" : "failed");
      return;
    }
    let next: FoundRider["status"] = r.status;
    if (accept) {
      next = "friends";
      notifyPush("friend_accepted", r.userId);
    } else if (r.status === "sent") {
      next = "none";
    } else {
      next = data === "friends" ? "friends" : "sent";
      notifyPush(data === "friends" ? "friend_accepted" : "friend_request", r.userId);
    }
    setRows((all) => all.map((x) => (x.userId === r.userId ? { ...x, status: next } : x)));
    router.refresh();
    window.dispatchEvent(new Event(FRIENDS_CHANGED));
  }

  const action = "h-11 shrink-0 rounded-xl px-4 text-sm font-bold active:scale-95 disabled:opacity-60";

  return (
    <div className="mt-4">
      <label className="relative block">
        <span className="sr-only">{t.social.findLabel}</span>
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-surface-muted">
          <Icon name="search" size={20} />
        </span>
        <input
          type="search"
          value={query}
          onChange={(e) => onType(e.target.value)}
          maxLength={30}
          autoComplete="off"
          autoCapitalize="none"
          enterKeyHint="search"
          placeholder={t.social.findPlaceholder}
          className="h-12 w-full rounded-[16px] bg-surface pl-12 pr-4 text-[16px] text-surface-fg placeholder:text-surface-muted"
        />
      </label>

      {q.length > 0 && q.length < 2 && <p className="mt-2 text-[13px] text-muted">{t.social.findHint}</p>}
      {state === "loading" && <p className="mt-3 text-[13px] text-muted">{t.social.findSearching}</p>}
      {state === "failed" && (
        <p role="alert" className="mt-3 text-sm font-semibold text-danger">
          {t.social.findFailed}
        </p>
      )}
      {state === "limit" && (
        <p role="alert" className="mt-3 text-sm font-semibold text-danger">
          {t.social.findLimit}
        </p>
      )}
      {state === "done" && rows.length === 0 && <p className="mt-3 text-[13px] leading-[19px] text-muted">{t.social.findNone(q)}</p>}

      {rows.length > 0 && state !== "failed" && (
        <ul className="mt-3">
          {rows.map((r) => (
            <li key={r.userId} className="mb-2 flex items-center gap-3 rounded-[18px] bg-surface px-3.5 py-3 text-surface-fg">
              <Link href={`/u/${r.userId}`} className="flex min-w-0 flex-1 items-center gap-3 active:opacity-70">
                <Avatar name={r.name} path={r.avatarPath} size={44} />
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-[15px]">{r.name}</b>
                  <span className="block truncate text-[13px] text-surface-muted">
                    {[r.vehicle ? vehicleLabel[r.vehicle] : null, t.social.findSince(monthYear.format(new Date(r.memberSince)))]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </Link>
              {r.status === "friends" ? (
                <span className="flex h-11 shrink-0 items-center gap-1 px-2 text-sm font-bold text-surface-muted">
                  <Icon name="check" size={18} strokeWidth={3} />
                  {t.social.findFriends}
                </span>
              ) : r.status === "sent" ? (
                <button
                  type="button"
                  disabled={busy === r.userId}
                  onClick={() => act(r)}
                  aria-label={`${t.social.cancelRequest}: ${r.name}`}
                  className={`${action} border-[1.5px] border-line`}
                >
                  {t.social.findRequested}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy === r.userId}
                  onClick={() => act(r)}
                  aria-label={`${r.status === "received" ? t.social.findAccept : t.social.findAdd}: ${r.name}`}
                  className={`${action} bg-accent text-on-accent`}
                >
                  {r.status === "received" ? t.social.findAccept : t.social.findAdd}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
