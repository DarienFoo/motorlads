import { useSyncExternalStore } from "react";

export type Theme = "orange" | "dark";

function subscribe(onChange: () => void) {
  window.addEventListener("ml-theme", onChange);
  return () => window.removeEventListener("ml-theme", onChange);
}

const read = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "orange");

// The current look. Orange is the default; dark is the alternative.
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, read, () => "orange" as Theme);
}

// Switch the look and remember it on this device only.
export function applyTheme(next: Theme) {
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
