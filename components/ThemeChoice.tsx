"use client";

import { useSyncExternalStore } from "react";
import { t } from "@/lib/i18n";

type Theme = "orange" | "dark";

function subscribe(onChange: () => void) {
  window.addEventListener("ml-theme", onChange);
  return () => window.removeEventListener("ml-theme", onChange);
}

const read = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "orange");

// Orange is the default look; dark is the alternative. The choice is kept on this device only.
export function ThemeChoice() {
  const theme = useSyncExternalStore(subscribe, read, () => "orange" as Theme);

  function choose(next: Theme) {
    const root = document.documentElement;
    if (next === "dark") {
      root.setAttribute("data-theme", "dark");
      localStorage.setItem("ml-theme", "dark");
    } else {
      root.removeAttribute("data-theme");
      localStorage.removeItem("ml-theme");
    }
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", next === "dark" ? "#121417" : "#ff6b1a");
    window.dispatchEvent(new Event("ml-theme"));
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-semibold text-muted">{t.profile.appearance}</span>
      <div role="radiogroup" aria-label={t.profile.appearance} className="flex gap-1 rounded-[14px] bg-surface p-1">
        {(["orange", "dark"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={theme === value}
            onClick={() => choose(value)}
            className={`h-10 flex-1 rounded-[10px] text-sm font-bold ${
              theme === value ? "bg-accent text-on-accent" : "text-surface-muted"
            }`}
          >
            {value === "orange" ? t.profile.orange : t.profile.dark}
          </button>
        ))}
      </div>
    </div>
  );
}
