"use client";

import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { createClient } from "@/lib/supabase/client";
import type { BlockedRider } from "@/lib/social";
import { t } from "@/lib/i18n";

// Riders you blocked, with a way to undo it.
export function BlockedList({ initial }: { initial: BlockedRider[] }) {
  const [riders, setRiders] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function unblock(id: string) {
    setBusy(id);
    setError(null);
    const { error: err } = await createClient().rpc("unblock_user", { p_id: id });
    setBusy(null);
    if (err) {
      console.error("unblock_user failed", err);
      setError(`${t.blocked.failed} (${err.code || err.message})`);
      return;
    }
    setRiders((r) => r.filter((x) => x.userId !== id));
  }

  if (riders.length === 0) {
    return <p className="rounded-2xl bg-surface px-4 py-3.5 text-sm text-surface-muted">{t.blocked.none}</p>;
  }
  return (
    <>
      <ul className="flex flex-col gap-2">
        {riders.map((r) => (
          <li key={r.userId} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-surface-fg">
            <Avatar name={r.name} path={r.avatarPath} size={40} />
            <b className="min-w-0 flex-1 truncate text-[15px]">{r.name}</b>
            <button
              type="button"
              disabled={busy === r.userId}
              onClick={() => unblock(r.userId)}
              className="h-10 rounded-xl border-[1.5px] border-line px-3.5 text-sm font-bold active:scale-95 disabled:opacity-60"
            >
              {t.blocked.unblock}
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </>
  );
}
