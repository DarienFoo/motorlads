import Link from "next/link";
import { Icon } from "@/components/Icon";
import { t } from "@/lib/i18n";

// Shown the instant Settings is tapped, while the page itself loads.
export default function Loading() {
  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-[calc(1rem+env(safe-area-inset-top))]">
        <Link
          href="/profile"
          aria-label={t.settings.back}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
        >
          <Icon name="back" />
        </Link>
        <h1 className="flex-1 text-center text-[17px] font-bold">{t.settings.title}</h1>
        <span className="w-11" />
      </div>
      <div aria-hidden className="flex flex-col gap-3 px-5 pt-1">
        <div className="h-[60px] animate-pulse rounded-2xl bg-surface/50" />
        <div className="h-24 animate-pulse rounded-2xl bg-surface/40" />
        <div className="h-24 animate-pulse rounded-2xl bg-surface/40" />
      </div>
    </main>
  );
}
