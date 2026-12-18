// Shown the instant a tab is tapped while its page loads, so switching never feels stuck.
export default function Loading() {
  return (
    <div aria-hidden className="flex h-full flex-col gap-4 px-5 pt-[calc(1.5rem+env(safe-area-inset-top))]">
      <div className="h-9 w-40 animate-pulse rounded-xl bg-surface/60" />
      <div className="h-20 w-full animate-pulse rounded-2xl bg-surface/40" />
    </div>
  );
}
