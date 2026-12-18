import { avatarUrl } from "@/lib/avatar";

// A round profile picture, or the first letter of their name when they haven't added one.
export function Avatar({
  name,
  path,
  size,
  className = "",
}: {
  name: string;
  path?: string | null;
  size: number;
  className?: string;
}) {
  const url = avatarUrl(path);
  const style = { width: size, height: size, fontSize: Math.round(size * 0.4) };
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- a small public storage image; no loader needed
    <img src={url} alt="" width={size} height={size} loading="lazy" style={style} className={`shrink-0 rounded-full bg-surface object-cover ${className}`} />
  ) : (
    <span
      aria-hidden
      style={style}
      className={`flex shrink-0 items-center justify-center rounded-full bg-surface font-bold text-surface-fg ${className}`}
    >
      {(name || "?").charAt(0).toUpperCase()}
    </span>
  );
}
