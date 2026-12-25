"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FindRiders } from "@/components/FindRiders";
import { Icon } from "@/components/Icon";
import { openChat } from "@/lib/chat";
import { notifyPush } from "@/lib/push-client";
import { createClient } from "@/lib/supabase/client";
import { FRIENDS_CHANGED, type FriendRow } from "@/lib/social";
import { t } from "@/lib/i18n";

const heading = "mb-2 mt-5 text-xs font-bold uppercase tracking-[0.06em] text-muted";
const vehicleLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;

// The Friends part of the Social tab: friend requests, requests you sent, and your friends.
export function FriendsScreen({ rows, failed }: { rows: FriendRow[]; failed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const incoming = rows.filter((r) => r.status === "incoming");
  const outgoing = rows.filter((r) => r.status === "outgoing");
  const friends = rows.filter((r) => r.status === "friend");

  async function act(id: string, fn: "respond_friend" | "remove_friend", accept?: boolean) {
    setBusy(id);
    setError(null);
    const { error: err } = await createClient().rpc(fn, accept === undefined ? { p_id: id } : { p_id: id, p_accept: accept });
    setBusy(null);
    if (err) {
      console.error(fn, err);
      setError(`${t.social.failed} (${err.code || err.message})`);
      return;
    }
    if (fn === "respond_friend" && accept === true) notifyPush("friend_accepted", id);
    router.refresh();
    window.dispatchEvent(new Event(FRIENDS_CHANGED));
  }

  async function message(id: string) {
    setBusy(id);
    setError(null);
    const chatId = await openChat(createClient(), { userId: id });
    setBusy(null);
    if (!chatId) {
      setError(t.chat.openFailed);
      return;
    }
    router.push(`/chats/${chatId}`);
  }

  const card = "mb-2 flex items-center gap-3 rounded-[18px] bg-surface px-3.5 py-3 text-surface-fg";
  const who = (r: FriendRow) => (
    <Link href={`/u/${r.userId}`} className="flex min-w-0 flex-1 items-center gap-3 active:opacity-70">
      <Avatar name={r.name} path={r.avatarPath} size={44} />
      <span className="min-w-0 flex-1">
        <b className="block truncate text-[15px]">{r.name}</b>
        {r.vehicle && <span className="block text-[13px] text-surface-muted">{vehicleLabel[r.vehicle]}</span>}
      </span>
    </Link>
  );

  return (
    <div>
      <FindRiders />
      {failed && (
        <div className="mt-4 rounded-[18px] bg-surface p-4 text-surface-fg">
          <p role="alert" className="text-[15px] font-semibold">
            {t.social.loadFailed}
          </p>
          <button
            type="button"
            onClick={() => router.refresh()}
            className="mt-3 flex h-11 items-center rounded-xl bg-accent px-4 text-sm font-bold text-on-accent"
          >
            {t.social.retry}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-danger">
          {error}
        </p>
      )}

      {incoming.length > 0 && (
        <>
          <h2 className={heading}>{t.social.requestsHeading(incoming.length)}</h2>
          {incoming.map((r) => (
            <div key={r.userId} className={card}>
              {who(r)}
              <button
                type="button"
                disabled={busy === r.userId}
                onClick={() => act(r.userId, "respond_friend", true)}
                className="h-11 rounded-xl bg-accent px-4 text-sm font-bold text-on-accent active:scale-95 disabled:opacity-60"
              >
                {t.social.accept}
              </button>
              <button
                type="button"
                disabled={busy === r.userId}
                onClick={() => act(r.userId, "respond_friend", false)}
                className="h-11 rounded-xl border-[1.5px] border-line px-3 text-sm font-bold active:scale-95 disabled:opacity-60"
              >
                {t.social.decline}
              </button>
            </div>
          ))}
        </>
      )}

      {friends.length > 0 && (
        <>
          <h2 className={heading}>{t.social.friends(friends.length)}</h2>
          {friends.map((r) => (
            <div key={r.userId} className={card}>
              {who(r)}
              <button
                type="button"
                disabled={busy === r.userId}
                aria-label={`${t.chat.message}: ${r.name}`}
                onClick={() => message(r.userId)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line active:scale-95 disabled:opacity-60"
              >
                <Icon name="chat" size={20} />
              </button>
            </div>
          ))}
        </>
      )}

      {outgoing.length > 0 && (
        <>
          <h2 className={heading}>{t.social.sent(outgoing.length)}</h2>
          {outgoing.map((r) => (
            <div key={r.userId} className={card}>
              {who(r)}
              <button
                type="button"
                disabled={busy === r.userId}
                onClick={() => act(r.userId, "remove_friend")}
                className="h-11 rounded-xl border-[1.5px] border-line px-3 text-sm font-bold active:scale-95 disabled:opacity-60"
              >
                {t.social.cancelRequest}
              </button>
            </div>
          ))}
        </>
      )}

      {!failed && rows.length === 0 && (
        <div className="mt-5 rounded-[18px] bg-surface p-5 text-surface-fg">
          <b className="block text-base">{t.social.emptyTitle}</b>
          <span className="mt-1 block text-[13px] leading-[19px] text-surface-muted">{t.social.emptyBody}</span>
        </div>
      )}
      {rows.length > 0 && <p className="mt-5 text-[13px] leading-[19px] text-muted">{t.social.hint}</p>}
    </div>
  );
}
