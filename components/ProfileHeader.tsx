"use client";

import { useFirstName } from "@/components/SessionProvider";
import { t } from "@/lib/i18n";

export function ProfileHeader() {
  const name = useFirstName() || t.profile.fallbackName;
  return (
    <div className="flex items-center gap-4">
      <div
        aria-hidden
        className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-surface text-3xl font-extrabold text-surface-fg"
      >
        {name.charAt(0).toUpperCase()}
      </div>
      <div className="font-display text-[26px] font-extrabold" style={{ fontStretch: "112%" }}>
        {name}
      </div>
    </div>
  );
}
