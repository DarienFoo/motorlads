"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { Sheet } from "@/components/Sheet";
import { openChat } from "@/lib/chat";
import { notifyPush } from "@/lib/push-client";
import { createClient } from "@/lib/supabase/client";
import { FRIENDS_CHANGED, type FriendStatus } from "@/lib/social";
import { t } from "@/lib/i18n";

const primary =
  "flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98] disabled:opacity-60";
const outline =
  "flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl border-[1.5px] border-line text-base font-bold active:scale-[0.98] disabled:opacity-60";

// The bar at the bottom of someone else's profile: Add friend (or the state it is in) and a More
// button with Report, Block and, for friends, Remove friend.
export function ProfileActions({ userId, name, status }: { userId: string; name: string; status: FriendStatus }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);

  async function call(fn: string, args: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const { data, error: err } = await createClient().rpc(fn, args);
    setBusy(false);
    if (err) {
      console.error(fn, err);
      setError(err.code === "54000" ? t.friend.tooMany : `${t.friend.failed} (${err.code || err.message})`);
      return false;
    }
    // Tell the other person (a new request, or it turned into a friendship).
    if (fn === "request_friend") notifyPush(data === "friends" ? "friend_accepted" : "friend_request", userId);
    if (fn === "respond_friend" && args.p_accept === true) notifyPush("friend_accepted", userId);
    router.refresh();
    window.dispatchEvent(new Event(FRIENDS_CHANGED));
    return true;
  }

  async function message() {
    setBusy(true);
    setError(null);
    const chatId = await openChat(createClient(), { userId });
    if (!chatId) {
      setBusy(false);
      setError(t.chat.openFailed);
      return;
    }
    router.push(`/chats/${chatId}`);
  }

  async function block() {
    if (await call("block_user", { p_id: userId })) {
      setConfirmBlock(false);
      router.replace("/rides");
    }
  }

  return (
    <>
      {error && (
        <p role="alert" className="mb-2 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      {status === "received" && (
        <p className="mb-2 text-center text-[13px] font-semibold text-muted">{t.friend.wantsToBe(name)}</p>
      )}
      <div className="flex gap-3">
        {status === "none" && (
          <button type="button" disabled={busy} onClick={() => call("request_friend", { p_id: userId })} className={primary}>
            <Icon name="plus" size={20} />
            {t.friend.add}
          </button>
        )}
        {status === "sent" && (
          <button type="button" disabled={busy} onClick={() => call("remove_friend", { p_id: userId })} className={outline}>
            {t.friend.sent}
            <span className="text-[13px] font-semibold text-muted">· {t.friend.cancel}</span>
          </button>
        )}
        {status === "received" && (
          <>
            <button type="button" disabled={busy} onClick={() => call("respond_friend", { p_id: userId, p_accept: true })} className={primary}>
              {t.friend.accept}
            </button>
            <button type="button" disabled={busy} onClick={() => call("respond_friend", { p_id: userId, p_accept: false })} className={outline}>
              {t.friend.decline}
            </button>
          </>
        )}
        {status === "friends" && (
          <>
            <button type="button" disabled={busy} onClick={message} className={primary}>
              <Icon name="chat" size={20} />
              {t.chat.message}
            </button>
            <span className={`${outline} pointer-events-none`}>
              <Icon name="check" size={20} strokeWidth={3} />
              {t.friend.friends}
            </span>
          </>
        )}
        <button
          type="button"
          aria-label={t.friend.more}
          onClick={() => setMenu(true)}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-[1.5px] border-line active:scale-95"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <circle cx="5" cy="12" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="19" cy="12" r="1.8" />
          </svg>
        </button>
      </div>

      {menu && (
        <Sheet label={name} onClose={() => setMenu(false)}>
          <h2 className="font-display text-2xl font-extrabold" style={{ fontStretch: "112%" }}>
            {name}
          </h2>
          <div className="mt-3 flex flex-col">
            {status === "friends" && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (await call("remove_friend", { p_id: userId })) setMenu(false);
                }}
                className="flex min-h-14 items-center border-t border-line text-left text-base font-bold"
              >
                {t.friend.remove}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMenu(false);
                setReporting(true);
              }}
              className="flex min-h-14 items-center border-t border-line text-left text-base font-bold"
            >
              {t.report.userTitle(name)}
            </button>
            <button
              type="button"
              onClick={() => {
                setMenu(false);
                setConfirmBlock(true);
              }}
              className="flex min-h-14 flex-col items-start justify-center border-t border-line text-left"
            >
              <b className="text-base text-danger">{t.block.action(name)}</b>
              <span className="text-[13px] text-muted">{t.block.hint}</span>
            </button>
          </div>
        </Sheet>
      )}
      {reporting && <ReportSheet type="user" id={userId} title={t.report.userTitle(name)} onClose={() => setReporting(false)} />}
      {confirmBlock && (
        <ConfirmDialog
          title={t.block.title(name)}
          body={t.block.body}
          confirmLabel={busy ? t.block.blocking : t.block.confirm}
          cancelLabel={t.block.cancel}
          busy={busy}
          error={error}
          onConfirm={block}
          onCancel={() => setConfirmBlock(false)}
        />
      )}
    </>
  );
}
