import Link from "next/link";
import { Icon } from "@/components/Icon";

const base = "mb-3 flex min-h-[60px] w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3.5 text-left text-surface-fg";

// A row in the Profile and Settings lists. With href it opens a page; otherwise it's a plain
// row (for example one marked "Soon").
export function ListRow({
  title,
  hint,
  href,
  badge,
  children,
}: {
  title: string;
  hint?: string;
  href?: string;
  badge?: string;
  children?: React.ReactNode;
}) {
  const body = (
    <>
      <span className="flex-1">
        <span className="block font-semibold">{title}</span>
        {hint && <span className="block text-[13px] text-surface-muted">{hint}</span>}
      </span>
      {badge && (
        <span className="rounded-full bg-bg px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.06em] text-fg">
          {badge}
        </span>
      )}
      {children}
      {href && <Icon name="chev" size={20} />}
    </>
  );
  return href ? (
    <Link href={href} prefetch className={`${base} active:scale-[0.99]`}>
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  );
}
