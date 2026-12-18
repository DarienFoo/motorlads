"use client";

import { t } from "@/lib/i18n";

// Last-resort screen if a page throws, so riders see a way forward instead of a blank crash.
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 pt-[env(safe-area-inset-top)] text-center">
      <h1 className="text-xl font-extrabold">{t.error.title}</h1>
      <p className="text-sm text-muted">{t.error.body}</p>
      <button
        type="button"
        onClick={reset}
        className="min-h-12 rounded-full bg-fg px-6 text-base font-bold text-bg"
      >
        {t.error.retry}
      </button>
    </main>
  );
}
