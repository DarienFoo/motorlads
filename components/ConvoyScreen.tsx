"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { RideCard } from "@/components/RideCard";
import { Sheet } from "@/components/Sheet";
import { openChat } from "@/lib/chat";
import { createClient } from "@/lib/supabase/client";
import type { ConvoyDetail, ConvoyMember } from "@/lib/convoys";
import type { Ride } from "@/lib/rides";
import { convoyLink, shareLink } from "@/lib/share";
import { t } from "@/lib/i18n";

const vehicleLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;
const heading = "mb-2 mt-6 text-xs font-bold uppercase tracking-[0.06em] text-muted";
const menuItem = "flex min-h-14 items-center border-t border-line text-left text-base font-bold";

const dots = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <circle cx="5" cy="12" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="19" cy="12" r="1.8" />
  </svg>
);

// A Convoy: who is in it, its rides, and the invite link. Riders who opened the invite link but
// haven't joined yet see a preview with a Join button.
export function ConvoyScreen({
  convoy,
  members,
  rides,
  autoJoin,
}: {
  convoy: ConvoyDetail;
  members: ConvoyMember[];
  rides: Ride[];
  autoJoin: boolean;
}) {
  const router = useRouter();
  const myRole = convoy.myRole;
  const isMember = myRole !== null;
  const canManage = myRole === "owner" || myRole === "admin";
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [confirm, setConfirm] = useState<"leave" | "delete" | null>(null);
  const [target, setTarget] = useState<ConvoyMember | null>(null);
  const [removing, setRemoving] = useState<ConvoyMember | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const joined = useRef(false);

  async function call(fn: string, args: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().rpc(fn, args);
    setBusy(false);
    if (err) {
      console.error(fn, err);
      setError(err.code === "54000" ? t.convoy.full : `${t.convoy.actionFailed} (${err.code || err.message})`);
      return false;
    }
    return true;
  }

  async function join() {
    if (await call("join_convoy", { p_id: convoy.id })) {
      router.replace(`/convoys/${convoy.id}`);
      router.refresh();
    }
  }

  // Signed in from an invite link: join for them, once.
  useEffect(() => {
    if (!autoJoin || joined.current || isMember) return;
    joined.current = true;
    createClient()
      .rpc("join_convoy", { p_id: convoy.id })
      .then(() => {
        router.replace(`/convoys/${convoy.id}`);
        router.refresh();
      });
  }, [autoJoin, isMember, convoy.id, router]);

  async function openConvoyChat() {
    setBusy(true);
    setError(null);
    const chatId = await openChat(createClient(), { convoyId: convoy.id });
    if (!chatId) {
      setBusy(false);
      setError(t.chat.openFailed);
      return;
    }
    router.push(`/chats/${chatId}`);
  }

  async function invite() {
    const res = await shareLink({
      url: convoyLink(convoy.id),
      title: convoy.name,
      text: t.convoy.shareText(convoy.name),
    });
    setNote(res === "copied" ? t.share.copied : res === "failed" ? t.share.failed : null);
    if (res !== "shared") setTimeout(() => setNote(null), 3000);
  }

  async function leaveOrDelete() {
    const ok =
      confirm === "leave"
        ? await call("leave_convoy", { p_id: convoy.id })
        : await call("delete_convoy", { p_id: convoy.id });
    if (ok) {
      router.replace("/social?tab=convoys");
      router.refresh();
    }
  }

  async function memberAction(m: ConvoyMember, fn: "set_convoy_role" | "remove_convoy_member", role?: "admin" | "member") {
    const args = fn === "set_convoy_role" ? { p_id: convoy.id, p_user: m.userId, p_role: role } : { p_id: convoy.id, p_user: m.userId };
    if (await call(fn, args)) {
      setTarget(null);
      setRemoving(null);
      router.refresh();
    }
  }

  // Who I may manage: the owner manages everyone else, admins manage plain members.
  const manageable = (m: ConvoyMember) =>
    !m.isMe && (myRole === "owner" ? m.role !== "owner" : myRole === "admin" && m.role === "member");

  const primary =
    "flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98] disabled:opacity-60";

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-[calc(1rem+env(safe-area-inset-top))]">
        <Link
          href="/social?tab=convoys"
          aria-label={t.createRide.back}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
        >
          <Icon name="back" />
        </Link>
        <h1 className="flex-1 text-center text-[17px] font-bold">{t.convoy.title}</h1>
        {isMember ? (
          <button
            type="button"
            aria-label={t.convoy.more}
            onClick={() => setMenu(true)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
          >
            {dots}
          </button>
        ) : (
          <span className="w-11" />
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-6 pt-2">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-fg text-bg">
          <Icon name="group" size={36} />
        </div>
        <h2 className="mt-3 font-display text-[28px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
          {convoy.name}
        </h2>
        <p className="mt-1.5 text-sm text-muted">
          {[t.convoy.riders(convoy.members), vehicleLabel[convoy.vehicle], t.convoy.inviteOnly].join(" · ")}
        </p>
        {convoy.description && <p className="mt-2 text-sm leading-5">{convoy.description}</p>}

        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-danger">
            {error}
          </p>
        )}

        {!isMember ? (
          <div className="mt-5 rounded-[18px] bg-surface p-4 text-surface-fg">
            <p className="text-[15px] font-semibold">{t.convoy.joinHint}</p>
            <p className="mt-1 text-[13px] text-surface-muted">{t.convoy.startedBy(convoy.ownerName)}</p>
          </div>
        ) : (
          <>
            <div className="mt-4 flex gap-3">
              <button type="button" disabled={busy} onClick={openConvoyChat} className={primary}>
                <Icon name="chat" size={20} />
                {t.chat.openChat}
              </button>
              <button
                type="button"
                onClick={invite}
                className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl border-[1.5px] border-line text-base font-bold active:scale-[0.98]"
              >
                <Icon name="share" size={20} />
                {t.convoy.inviteLink}
              </button>
            </div>
            {note && (
              <p role="status" className="mt-2 text-center text-[13px] font-semibold text-muted">
                {note}
              </p>
            )}

            <div className="flex items-end justify-between">
              <h3 className={heading}>{t.convoy.ridesHeading}</h3>
              <Link href={`/rides/new?convoy=${convoy.id}`} className="mb-2 text-sm font-bold text-accent">
                + {t.convoy.newRide}
              </Link>
            </div>
            {rides.length > 0 ? (
              <div className="flex flex-col gap-2">
                {rides.map((r) => (
                  <RideCard key={r.id} ride={r} />
                ))}
              </div>
            ) : (
              <p className="rounded-[18px] bg-surface p-4 text-[13px] leading-[19px] text-surface-muted">{t.convoy.noRides}</p>
            )}

            <h3 className={heading}>{t.convoy.ridersHeading(convoy.members)}</h3>
            <ul className="rounded-[18px] bg-surface px-3.5 py-1 text-surface-fg">
              {members.map((m) => (
                <li key={m.userId} className="flex items-center gap-3 py-2">
                  <Link href={`/u/${m.userId}`} className="flex min-w-0 flex-1 items-center gap-3 active:opacity-70">
                    <Avatar name={m.name} path={m.avatarPath} size={40} />
                    <b className="min-w-0 flex-1 truncate text-[15px]">
                      {m.name}
                      {m.isMe && <span className="font-normal text-surface-muted"> ({t.convoy.youTag})</span>}
                    </b>
                  </Link>
                  {m.role !== "member" && (
                    <span className="shrink-0 rounded-[10px] bg-black/10 px-2 py-1 text-xs font-bold">
                      {m.role === "owner" ? t.convoy.roleOwner : t.convoy.roleAdmin}
                    </span>
                  )}
                  {manageable(m) && (
                    <button
                      type="button"
                      aria-label={t.convoy.manage(m.name)}
                      onClick={() => setTarget(m)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full active:bg-black/10"
                    >
                      {dots}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {!isMember && (
        <div className="px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <button type="button" disabled={busy} onClick={join} className={`${primary} w-full`}>
            {busy ? t.convoy.joining : t.convoy.join}
          </button>
        </div>
      )}

      {menu && (
        <Sheet label={convoy.name} onClose={() => setMenu(false)}>
          <h2 className="font-display text-2xl font-extrabold" style={{ fontStretch: "112%" }}>
            {convoy.name}
          </h2>
          <div className="mt-3 flex flex-col">
            {canManage && (
              <Link href={`/convoys/${convoy.id}/edit`} className={menuItem}>
                {t.convoy.edit}
              </Link>
            )}
            {myRole !== "owner" && (
              <button
                type="button"
                onClick={() => {
                  setMenu(false);
                  setReporting(true);
                }}
                className={menuItem}
              >
                {t.convoy.report}
              </button>
            )}
            {myRole !== "owner" && (
              <button
                type="button"
                onClick={() => {
                  setMenu(false);
                  setConfirm("leave");
                }}
                className={`${menuItem} text-danger`}
              >
                {t.convoy.leave}
              </button>
            )}
            {myRole === "owner" && (
              <button
                type="button"
                onClick={() => {
                  setMenu(false);
                  setConfirm("delete");
                }}
                className={`${menuItem} text-danger`}
              >
                {t.convoy.delete}
              </button>
            )}
          </div>
        </Sheet>
      )}

      {target && (
        <Sheet label={t.convoy.manage(target.name)} onClose={() => setTarget(null)}>
          <h2 className="font-display text-2xl font-extrabold" style={{ fontStretch: "112%" }}>
            {target.name}
          </h2>
          <div className="mt-3 flex flex-col">
            <Link href={`/u/${target.userId}`} className={menuItem}>
              {t.convoy.viewProfile}
            </Link>
            {myRole === "owner" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => memberAction(target, "set_convoy_role", target.role === "admin" ? "member" : "admin")}
                className={menuItem}
              >
                {target.role === "admin" ? t.convoy.removeAdmin : t.convoy.makeAdmin}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setRemoving(target);
                setTarget(null);
              }}
              className={`${menuItem} text-danger`}
            >
              {t.convoy.removeRider}
            </button>
          </div>
        </Sheet>
      )}

      {removing && (
        <ConfirmDialog
          title={t.convoy.removeTitle(removing.name)}
          body={t.convoy.removeBody}
          confirmLabel={busy ? t.convoy.removing : t.convoy.removeConfirm}
          cancelLabel={t.convoy.cancel}
          busy={busy}
          error={error}
          onConfirm={() => memberAction(removing, "remove_convoy_member")}
          onCancel={() => setRemoving(null)}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm === "leave" ? t.convoy.leaveTitle : t.convoy.deleteTitle}
          body={confirm === "leave" ? t.convoy.leaveBody : t.convoy.deleteBody}
          confirmLabel={
            confirm === "leave"
              ? busy
                ? t.convoy.leaving
                : t.convoy.leaveConfirm
              : busy
                ? t.convoy.deleting
                : t.convoy.deleteConfirm
          }
          cancelLabel={t.convoy.cancel}
          busy={busy}
          error={error}
          onConfirm={leaveOrDelete}
          onCancel={() => {
            setConfirm(null);
            setError(null);
          }}
        />
      )}

      {reporting && <ReportSheet type="convoy" id={convoy.id} title={t.report.convoyTitle} onClose={() => setReporting(false)} />}
    </main>
  );
}
