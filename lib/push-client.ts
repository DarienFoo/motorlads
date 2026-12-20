// Browser side of notifications: telling the server something happened, and turning them on for this device.

// Fire and forget: asks the server to notify the people involved. It re-checks everything itself, and a
// failure here never gets in the rider's way.
export function notifyPush(type: string, id?: string) {
  try {
    void fetch("/api/push/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, id }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

export const vapidPublicKey = () => process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

// What this device can do about notifications.
export type PushSupport = "unsupported" | "needs-install" | "ready";

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (supported) return "ready";
  // iPhone browsers only get push once the app is added to the Home Screen.
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return ios ? "needs-install" : "unsupported";
}

function toKey(base64Url: string) {
  const pad = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const raw = atob((base64Url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

// The service worker for this page. If it isn't registered yet, register it; give up after 10 s instead of
// waiting forever (so the Settings screen never gets stuck without its button).
async function swReady(): Promise<ServiceWorkerRegistration> {
  if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register("/sw.js");
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("service worker not ready")), 10000)),
  ]);
}

export async function currentSubscription() {
  const reg = await swReady();
  return reg.pushManager.getSubscription();
}

// Asks permission (the browser shows its own prompt; iPhone only allows it straight from a tap, so nothing is awaited before it) and subscribes this device. Returns the subscription's
// address and keys for the server, or a reason it didn't work.
export async function subscribeDevice(): Promise<
  { ok: true; endpoint: string; p256dh: string; auth: string } | { ok: false; reason: "denied" | "failed"; detail?: string }
> {
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return { ok: false, reason: "denied" };
    const reg = await swReady();
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(vapidPublicKey()) }));
    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return { ok: false, reason: "failed", detail: "no keys" };
    return { ok: true, endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth };
  } catch (e) {
    // Say what went wrong (e.g. "NotAllowedError", "AbortError") so a problem on a phone can be traced.
    console.error("subscribeDevice failed", e);
    return { ok: false, reason: "failed", detail: e instanceof Error ? e.name : "error" };
  }
}
