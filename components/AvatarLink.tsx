"use client";

import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { useSession } from "@/components/SessionProvider";
import { t } from "@/lib/i18n";

// The round initial at the top right of Home. Tapping it opens Profile.
export function AvatarLink() {
  const { name, avatarPath } = useSession();
  return (
    <Link
      href="/profile"
      aria-label={t.home.profileLink}
      className="flex h-11 w-11 items-center justify-center rounded-full active:scale-95"
    >
      <Avatar name={name || t.profile.fallbackName} path={avatarPath} size={44} />
    </Link>
  );
}
