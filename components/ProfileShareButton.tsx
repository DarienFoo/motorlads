"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { profileLink, shareLink } from "@/lib/share";
import { t } from "@/lib/i18n";

// Round share button in the profile header: the phone's share sheet, or copies the link.
export function ProfileShareButton({ userId, name }: { userId: string; name: string }) {
  const [note, setNote] = useState<string | null>(null);

  async function share() {
    const res = await shareLink({ url: profileLink(userId), title: t.share.profileText(name), text: t.share.profileText(name) });
    setNote(res === "copied" ? t.share.copied : res === "failed" ? t.share.failed : null);
    if (res !== "shared") setTimeout(() => setNote(null), 2500);
  }

  return (
    <span className="relative">
      <button
        type="button"
        onClick={share}
        aria-label={t.share.profileTitle}
        className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
      >
        <Icon name="share" />
      </button>
      {note && (
        <span role="status" className="absolute right-0 top-12 z-10 whitespace-nowrap rounded-xl bg-surface px-3 py-1.5 text-xs font-semibold text-surface-fg shadow">
          {note}
        </span>
      )}
    </span>
  );
}
