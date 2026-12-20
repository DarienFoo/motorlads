// Share a link with the phone's own share sheet, or copy it when there isn't one.
export type ShareResult = "shared" | "copied" | "failed";

export async function shareLink(opts: { url: string; title: string; text: string }): Promise<ShareResult> {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share(opts);
      return "shared";
    }
  } catch (e) {
    // The rider closed the share sheet: nothing to do, nothing went wrong.
    if (e instanceof DOMException && e.name === "AbortError") return "shared";
  }
  try {
    await navigator.clipboard.writeText(opts.url);
    return "copied";
  } catch {
    return "failed";
  }
}

export const rideLink = (id: string) => `${window.location.origin}/r/${id}`;
export const profileLink = (id: string) => `${window.location.origin}/u/${id}`;
export const convoyLink = (id: string) => `${window.location.origin}/c/${id}`;
