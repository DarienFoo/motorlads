"use client";

import { Icon } from "@/components/Icon";
import { applyTheme, useTheme } from "@/lib/theme";
import { t } from "@/lib/i18n";

// Round sun/moon button at the top right of Profile.
export function ThemeToggleButton() {
  const theme = useTheme();
  const next = theme === "orange" ? "dark" : "orange";
  return (
    <button
      type="button"
      onClick={() => applyTheme(next)}
      aria-label={next === "dark" ? t.profile.switchToDark : t.profile.switchToOrange}
      className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
    >
      <Icon name={theme === "orange" ? "moon" : "sun"} />
    </button>
  );
}
