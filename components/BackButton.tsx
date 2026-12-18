"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { t } from "@/lib/i18n";

// Goes back to wherever the rider came from (falls back to Home when opened straight from a link).
export function BackButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label={t.createRide.back}
      onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
      className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
    >
      <Icon name="back" />
    </button>
  );
}
