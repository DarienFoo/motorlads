"use client";

import { useState } from "react";
import { signInWithGoogle } from "@/lib/auth-client";
import { t } from "@/lib/i18n";

export function JoinMotorladsButton() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function go() {
    setBusy(true);
    setFailed(false);
    if (!(await signInWithGoogle("/"))) {
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <>
      {failed && (
        <p role="alert" className="mb-2 text-center text-sm font-semibold text-danger">
          {t.publicRide.signInFailed}
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={go}
        className="flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98] disabled:opacity-60"
      >
        {busy ? t.signIn.working : t.publicProfile.join}
      </button>
    </>
  );
}
