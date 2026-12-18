"use client";

import { applyTheme, useTheme } from "@/lib/theme";
import { t } from "@/lib/i18n";

// Orange / Dark switch for Settings.
export function ThemeChoice() {
  const theme = useTheme();

  return (
    <div role="group" aria-label={t.settings.appearance} className="flex gap-1 rounded-[14px] bg-surface p-1">
      {(["orange", "dark"] as const).map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={theme === value}
          onClick={() => applyTheme(value)}
          className={`h-10 flex-1 rounded-[10px] text-sm font-bold ${
            theme === value ? "bg-accent text-on-accent" : "text-surface-muted"
          }`}
        >
          {value === "orange" ? t.profile.orange : t.profile.dark}
        </button>
      ))}
    </div>
  );
}
