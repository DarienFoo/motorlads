"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { t } from "@/lib/i18n";

export function AccountActions() {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(false);

  async function leave() {
    await createClient().auth.signOut();
    router.replace("/sign-in");
    router.refresh();
  }

  async function deleteAccount() {
    setDeleting(true);
    setError(false);
    try {
      const res = await fetch("/api/account/delete", { method: "POST" });
      if (!res.ok) throw new Error("delete failed");
      await leave();
    } catch {
      setDeleting(false);
      setError(true);
    }
  }

  return (
    <>
      <div className="mt-3 flex flex-col gap-3">
        <button
          type="button"
          onClick={leave}
          className="flex min-h-[60px] items-center justify-center rounded-2xl bg-surface text-base font-bold text-surface-fg"
        >
          {t.profile.signOut}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="flex min-h-[60px] items-center justify-center rounded-2xl bg-surface text-base font-bold text-danger"
        >
          {t.profile.deleteAccount}
        </button>
      </div>

      {confirming && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-6"
          style={{ background: "var(--scrim)" }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            aria-describedby="delete-body"
            className="flex w-full max-w-sm flex-col gap-3 rounded-3xl bg-surface p-6 text-surface-fg"
          >
            <h2
              id="delete-title"
              className="font-display text-[22px] font-extrabold leading-[26px]"
              style={{ fontStretch: "112%" }}
            >
              {t.profile.confirmTitle}
            </h2>
            <p id="delete-body" className="text-sm leading-[21px] text-surface-muted">
              {t.profile.confirmBody}
            </p>
            {error && (
              <p role="alert" className="text-sm font-semibold text-danger">
                {t.profile.deleteFailed}
              </p>
            )}
            <div className="mt-2 flex gap-2.5">
              <button
                type="button"
                autoFocus
                disabled={deleting}
                onClick={() => {
                  setConfirming(false);
                  setError(false);
                }}
                className="h-14 flex-1 rounded-2xl border-[1.5px] border-line text-base font-bold"
              >
                {t.profile.cancel}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={deleteAccount}
                className="h-14 flex-1 rounded-2xl bg-danger text-base font-bold text-white disabled:opacity-60"
              >
                {deleting ? t.profile.deleting : t.profile.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
