"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { Sheet } from "@/components/Sheet";
import { CHATS_CHANGED, fetchMessages, type ChatInfo, type ChatMessage } from "@/lib/chat";
import { dayLabel, fetchRides, formatRideTime, type Ride } from "@/lib/rides";
import { notifyPush } from "@/lib/push-client";
import { createClient } from "@/lib/supabase/client";
import { t } from "@/lib/i18n";

const POLL_MS = 5000;

const time = (iso: string) => new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(new Date(iso));

// "Today", "Yesterday" or "Mon 12 Dec", in this phone's time zone.
function dayHeading(iso: string, now = new Date()) {
  const key = (d: Date) => new Intl.DateTimeFormat("en-CA").format(d);
  const d = new Date(iso);
  if (key(d) === key(now)) return t.chat.today;
  if (key(d) === key(new Date(now.getTime() - 86_400_000))) return t.chat.yesterday;
  return new Intl.DateTimeFormat("en", { weekday: "short", day: "numeric", month: "short" }).format(d);
}

function RideCardMessage({ ride, mine }: { ride: NonNullable<ChatMessage["ride"]>; mine: boolean }) {
  if (!ride.title || !ride.startsAtUtc || !ride.timeZone) {
    return <p className="text-sm italic opacity-80">{t.chat.rideGone}</p>;
  }
  const when = { startsAtUtc: ride.startsAtUtc, timeZone: ride.timeZone };
  const { time: tm, period } = formatRideTime(when);
  return (
    <Link
      href={`/rides/${ride.id}`}
      className={`flex items-center gap-3 rounded-2xl p-2.5 active:scale-[0.99] ${mine ? "bg-black/15" : "bg-black/10"}`}
    >
      <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-fg text-[13px] font-extrabold leading-[14px] text-bg">
        {tm}
        <span className="text-[9px]">{period}</span>
      </span>
      <span className="min-w-0 flex-1">
        <b className="block truncate text-[15px]">{ride.title}</b>
        <span className="block truncate text-[13px] opacity-80">
          {ride.cancelled ? t.chat.rideCancelled : `${dayLabel(when)} · ${t.chat.sharedRideCard}`}
        </span>
      </span>
      <Icon name="chev" size={18} />
    </Link>
  );
}

// One chat: the messages, a box to type in, and a button to share a ride. New messages arrive
// through Realtime when it's available, and a light check every few seconds either way.
export function ChatThread({ chat, initial }: { chat: ChatInfo; initial: ChatMessage[] }) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [hasMore, setHasMore] = useState(initial.length >= 50);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [rides, setRides] = useState<Ride[] | null>(null);
  const [selected, setSelected] = useState<ChatMessage | null>(null);
  const [reporting, setReporting] = useState<ChatMessage | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const latest = useRef(initial.length);

  const markRead = useCallback(() => {
    createClient()
      .rpc("mark_chat_read", { p_id: chat.id })
      .then(() => window.dispatchEvent(new Event(CHATS_CHANGED)));
  }, [chat.id]);

  // Fetch the newest page and merge it in (by id), keeping any older pages already loaded.
  const refresh = useCallback(async () => {
    const { messages: fresh, error: failed } = await fetchMessages(createClient(), chat.id);
    if (failed) return;
    setMessages((cur) => {
      const ids = new Set(fresh.map((m) => m.id));
      const oldest = fresh[0]?.createdAt;
      const older = oldest ? cur.filter((m) => !ids.has(m.id) && m.createdAt < oldest) : [];
      const next = [...older, ...fresh];
      return next.length === cur.length && next.every((m, i) => m.id === cur[i].id) ? cur : next;
    });
  }, [chat.id]);

  useEffect(() => {
    markRead();
    const supabase = createClient();
    const tick = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const timer = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    // Realtime is a nudge to refresh now; the fetch itself applies blocks and permissions.
    const channel = supabase
      .channel(`chat-${chat.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${chat.id}` },
        tick,
      )
      .subscribe();
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      supabase.removeChannel(channel);
    };
  }, [chat.id, markRead, refresh]);

  // Keep the newest message in view, unless the rider has scrolled up to read.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
    if (messages.length > latest.current && messages[messages.length - 1] && !messages[messages.length - 1].mine) markRead();
    latest.current = messages.length;
  }, [messages, markRead]);

  async function loadEarlier() {
    const { messages: older } = await fetchMessages(createClient(), chat.id, messages[0]?.createdAt);
    stick.current = false;
    setHasMore(older.length >= 50);
    setMessages((cur) => [...older.filter((o) => !cur.some((m) => m.id === o.id)), ...cur]);
  }

  async function send(body: string, rideId?: string) {
    setBusy(true);
    setError(null);
    const { data: sentId, error: err } = await createClient().rpc("send_message", {
      p_id: chat.id,
      p_body: body,
      p_ride_id: rideId ?? null,
    });
    setBusy(false);
    if (err) {
      console.error("send_message failed", err);
      setError(
        err.code === "54000"
          ? t.chat.tooMany
          : err.code === "P0002"
            ? t.chat.shareFailed
            : `${t.chat.failed} (${err.code || err.message})`,
      );
      return false;
    }
    if (typeof sentId === "string") notifyPush("message", sentId);
    stick.current = true;
    await refresh();
    window.dispatchEvent(new Event(CHATS_CHANGED));
    return true;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    if (await send(body)) setText("");
  }

  async function openShare() {
    setSharing(true);
    if (rides === null) {
      const { rides: all } = await fetchRides(createClient());
      setRides(
        all.filter((r) => {
          if (!(r.mine || r.joined)) return false;
          // A Convoy ride can only go into its own Convoy's chat; everything else into friend chats.
          return chat.kind === "convoy" ? r.convoyName === chat.title : !r.convoyName;
        }),
      );
    }
  }

  const header = (
    <div className="flex items-center gap-3 px-5 pb-3 pt-[calc(1rem+env(safe-area-inset-top))]">
      <Link
        href="/social"
        aria-label={t.createRide.back}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
      >
        <Icon name="back" />
      </Link>
      <Link
        href={chat.kind === "dm" ? `/u/${chat.otherUserId}` : `/convoys/${chat.convoyId}`}
        className="flex min-w-0 flex-1 items-center gap-3 active:opacity-70"
      >
        {chat.kind === "dm" ? (
          <Avatar name={chat.title} path={chat.avatarPath} size={40} />
        ) : (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-fg text-bg">
            <Icon name="group" size={20} />
          </span>
        )}
        <span className="min-w-0">
          <b className="block truncate text-[17px] leading-tight">{chat.title}</b>
          {chat.kind === "convoy" && <span className="block text-xs text-muted">{t.chat.convoyChat}</span>}
        </span>
      </Link>
    </div>
  );

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      {header}
      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="flex-1 overflow-y-auto px-4 pb-2 pt-1"
      >
        {hasMore && (
          <button type="button" onClick={loadEarlier} className="mx-auto mb-3 block text-sm font-bold text-accent">
            {t.chat.earlier}
          </button>
        )}
        {messages.length === 0 && <p className="mt-6 text-center text-sm text-muted">{t.chat.noMessages}</p>}
        <ul className="flex flex-col gap-1.5">
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const day = dayHeading(m.createdAt);
            const showDay = !prev || day !== dayHeading(prev.createdAt);
            const showName = chat.kind === "convoy" && !m.mine && (showDay || prev?.senderId !== m.senderId);
            return (
              <li key={m.id}>
                {showDay && (
                  <div className="my-2 text-center text-xs font-semibold text-muted" suppressHydrationWarning>
                    {day}
                  </div>
                )}
                <div className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
                  <div className={`flex max-w-[82%] flex-col ${m.mine ? "items-end" : "items-start"}`}>
                    {showName && <span className="mb-0.5 ml-1 text-xs font-bold text-muted">{m.senderName}</span>}
                    <button
                      type="button"
                      disabled={m.mine}
                      onClick={() => setSelected(m)}
                      aria-label={m.mine ? undefined : `${t.chat.messageActions}: ${m.senderName}`}
                      className={`block w-full select-text whitespace-pre-wrap break-words rounded-[18px] px-3.5 py-2 text-left text-[15px] leading-[21px] ${
                        m.mine ? "bg-accent text-on-accent" : "bg-surface text-surface-fg"
                      } ${m.kind === "ride" ? "min-w-[220px]" : ""}`}
                    >
                      {m.kind === "ride" && m.ride && <RideCardMessage ride={m.ride} mine={m.mine} />}
                      {m.body && <span className={m.kind === "ride" ? "mt-1.5 block" : ""}>{m.body}</span>}
                    </button>
                    <span className="mx-1 mt-0.5 text-[11px] text-muted" suppressHydrationWarning>
                      {time(m.createdAt)}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <form onSubmit={submit} className="border-t border-line px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
        {error && (
          <p role="alert" className="mb-1.5 px-1 text-[13px] font-semibold text-danger">
            {error}
          </p>
        )}
        <div className="flex items-end gap-2">
          <button
            type="button"
            aria-label={t.chat.attach}
            onClick={openShare}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
          >
            <Icon name="plus" size={22} />
          </button>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={1}
            maxLength={1000}
            aria-label={t.chat.placeholder}
            placeholder={t.chat.placeholder}
            className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-[22px] bg-surface px-4 py-2.5 text-base text-surface-fg outline-none placeholder:text-surface-muted"
          />
          <button
            type="submit"
            disabled={busy || text.trim().length === 0}
            className="flex h-11 shrink-0 items-center rounded-full bg-fg px-4 text-sm font-bold text-bg active:scale-95 disabled:opacity-50"
          >
            {t.chat.send}
          </button>
        </div>
        {text.length > 900 && <p className="mt-1 text-right text-xs text-muted">{t.chat.tooLong(text.length)}</p>}
      </form>

      {sharing && (
        <Sheet label={t.chat.shareTitle} onClose={() => setSharing(false)}>
          <h2 className="font-display text-2xl font-extrabold" style={{ fontStretch: "112%" }}>
            {t.chat.shareTitle}
          </h2>
          {rides === null ? (
            <p className="mt-3 text-sm text-muted">…</p>
          ) : rides.length === 0 ? (
            <p className="mt-3 text-sm leading-5 text-muted">{t.chat.shareEmpty}</p>
          ) : (
            <>
              <p className="mt-1 text-[13px] text-muted">{t.chat.shareBody}</p>
              <ul className="mt-3 flex flex-col gap-2">
                {rides.map((r) => {
                  const { time: tm, period } = formatRideTime(r);
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          if (await send("", r.id)) setSharing(false);
                        }}
                        className="flex w-full items-center gap-3 rounded-[18px] bg-surface px-3.5 py-3 text-left text-surface-fg active:scale-[0.99] disabled:opacity-60"
                      >
                        <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[14px] bg-accent text-sm font-extrabold leading-[15px] text-on-accent">
                          {tm}
                          <span className="text-[10px]">{period}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <b className="block truncate text-[15px]">{r.title}</b>
                          <span className="block truncate text-[13px] text-surface-muted">{dayLabel(r)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Sheet>
      )}

      {selected && (
        <Sheet label={t.chat.messageActions} onClose={() => setSelected(null)}>
          <p className="line-clamp-3 text-sm text-muted">{selected.body || t.chat.sharedRide}</p>
          <div className="mt-3 flex flex-col">
            <button
              type="button"
              onClick={() => {
                setReporting(selected);
                setSelected(null);
              }}
              className="flex min-h-14 items-center border-t border-line text-left text-base font-bold"
            >
              {t.chat.reportMessage}
            </button>
          </div>
        </Sheet>
      )}
      {reporting && <ReportSheet type="message" id={reporting.id} title={t.report.messageTitle} onClose={() => setReporting(null)} />}
    </main>
  );
}
