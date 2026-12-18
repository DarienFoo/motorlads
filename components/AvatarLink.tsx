"use client";

import Link from "next/link";
import { useFirstName } from "@/components/SessionProvider";
import { t } from "@/lib/i18n";

// The round initial at the top right of Home. Tapping it opens Profile.
export function AvatarLink() {
  const name = useFirstName();
  return (
    <Link
      href="/profile"
      aria-label={t.home.profileLink}
      className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-base font-bold text-surface-fg active:scale-95"
    >
      {(name || t.profile.fallbackName).charAt(0).toUpperCase()}
    </Link>
  );
}
