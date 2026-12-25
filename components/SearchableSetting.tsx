"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { t } from "@/lib/i18n";

// "Let riders find me by name": off means only a link (or a ride you share) leads to your profile.
export function SearchableSetting({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function toggle() {
    const next = !on;
    setBusy(true);
    setError(false);
    setOn(next);
    const { error: err } = await createClient().rpc("set_searchable", { p_on: next });
    setBusy(false);
    if (err) {
      console.error("set_searchable", err);
      setOn(!next);
      setError(true);
    }
  }

  return (
    <div className="rounded-[18px] bg-surface px-4 py-3 text-surface-fg">
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <b className="block text-[15px]">{t.social.searchableTitle}</b>
          <span className="mt-0.5 block text-[13px] leading-[18px] text-surface-muted">{t.social.searchableHint}</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={t.social.searchableTitle}
          disabled={busy}
          onClick={toggle}
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${on ? "bg-fg" : "bg-black/20"}`}
        >
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-bg transition-all ${on ? "left-7" : "left-1"}`} />
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-danger">
          {t.social.failed}
        </p>
      )}
    </div>
  );
}
