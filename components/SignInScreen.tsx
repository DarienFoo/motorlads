"use client";

import { useState } from "react";
import { Wordmark } from "@/components/Wordmark";
import { createClient } from "@/lib/supabase/client";
import { t } from "@/lib/i18n";

type Props = {
  showSplash: boolean;
  configured: boolean;
  authFailed: boolean;
};

export function SignInScreen({ showSplash, configured, authFailed }: Props) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(authFailed);

  async function signInWithGoogle() {
    setBusy(true);
    setFailed(false);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setBusy(false);
      setFailed(true);
    }
    // On success the browser leaves for Google, so there is nothing else to do here.
  }

  const message = !configured ? t.signIn.notConfigured : failed ? t.signIn.failed : null;

  return (
    <main className="relative flex h-dvh flex-col overflow-hidden bg-bg text-fg">
      <div className="flex flex-1 flex-col items-center justify-center gap-7 px-7 pb-24 text-center">
        <Wordmark size="lg" />
        <p className="font-wordmark text-[30px] font-bold italic uppercase leading-[34px] tracking-[0.03em]">
          {t.tagline.line1}
          <br />
          <span style={{ color: "var(--tagline-accent)" }}>{t.tagline.line2}</span>
        </p>
      </div>

      <div className="flex flex-col gap-3.5 px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        {message && (
          <p role="alert" className="text-center text-sm font-semibold text-fg">
            {message}
          </p>
        )}
        <button
          type="button"
          onClick={signInWithGoogle}
          disabled={busy || !configured}
          className="flex h-14 items-center justify-center gap-3 rounded-2xl bg-[#f6f5f1] text-base font-bold text-[#121417] disabled:opacity-60"
        >
          <span
            aria-hidden
            className="flex h-6 w-6 items-center justify-center rounded-full border border-[#c9c6bd] bg-white text-sm font-extrabold text-[#4285f4]"
          >
            G
          </span>
          {busy ? t.signIn.working : t.signIn.google}
        </button>
        <p className="text-center text-xs text-muted">{t.signIn.free}</p>
      </div>

      {showSplash && (
        <div
          className="splash-layer fixed inset-0 z-50 flex items-center justify-center bg-bg"
          aria-hidden
        >
          <Wordmark size="lg" />
        </div>
      )}
    </main>
  );
}
