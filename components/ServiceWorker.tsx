"use client";

import { useEffect } from "react";

// Registers the small service worker (installable app + offline page). Production only,
// so local development is never served stale files.
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}
