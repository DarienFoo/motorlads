"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { profileLink, shareLink } from "@/lib/share";
import { t } from "@/lib/i18n";

// "Share my profile": opens the phone's share sheet with a link to the public profile (first name
// and what you ride, nothing else).
export function ShareProfileRow({ userId, name }: { userId: string; name: string }) {
  const [note, setNote] = useState<string | null>(null);

  async function share() {
    const res = await shareLink({
      url: profileLink(userId),
      title: t.share.profileText(name),
      text: t.share.profileText(name),
    });
    setNote(res === "copied" ? t.share.copied : res === "failed" ? t.share.failed : null);
  }

  return (
    <button
      type="button"
      onClick={share}
      className="mb-3 flex min-h-[60px] w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3.5 text-left text-surface-fg active:scale-[0.99]"
    >
      <span className="flex-1">
        <span className="block font-semibold">{t.share.profileTitle}</span>
        <span className="block text-[13px] text-surface-muted" role={note ? "status" : undefined}>
          {note ?? t.share.profileHint}
        </span>
      </span>
      <Icon name="share" size={20} />
    </button>
  );
}
