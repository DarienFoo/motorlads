import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import type { ChatRow } from "@/lib/chat";
import { t } from "@/lib/i18n";

// "9:12 AM" today, "Yesterday", or "Mon" / "12 Dec" in this phone's time zone.
export function chatTime(iso: string, now = new Date()) {
  const d = new Date(iso);
  const dayKey = (x: Date) => new Intl.DateTimeFormat("en-CA").format(x);
  if (dayKey(d) === dayKey(now)) return new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(d);
  if (dayKey(d) === dayKey(new Date(now.getTime() - 86_400_000))) return t.chat.yesterday;
  const days = (now.getTime() - d.getTime()) / 86_400_000;
  return new Intl.DateTimeFormat("en", days < 6 ? { weekday: "short" } : { day: "numeric", month: "short" }).format(d);
}

function preview(c: ChatRow) {
  const text = c.lastKind === "ride" ? t.chat.sharedRide : c.lastBody;
  if (c.lastMine) return `${t.chat.youPrefix}${text}`;
  return c.kind === "convoy" ? `${c.lastSender}: ${text}` : text;
}

// The Chats part of the Social tab.
export function ChatsList({ rows, failed }: { rows: ChatRow[]; failed: boolean }) {
  return (
    <div>
      {failed && (
        <p role="alert" className="mb-3 text-sm font-semibold text-danger">
          {t.chat.loadFailed}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {rows.map((c) => (
          <li key={c.id}>
            <Link
              href={`/chats/${c.id}`}
              className="flex items-center gap-3 rounded-[18px] bg-surface px-3.5 py-3 text-surface-fg active:scale-[0.99]"
            >
              {c.kind === "dm" ? (
                <Avatar name={c.title} path={c.avatarPath} size={48} />
              ) : (
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-fg text-bg">
                  <Icon name="group" size={24} />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <b className="truncate text-[15px]">{c.title}</b>
                  <span className="shrink-0 text-xs text-surface-muted" suppressHydrationWarning>
                    {chatTime(c.lastAt)}
                  </span>
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2">
                  <span className={`truncate text-[13px] ${c.unread > 0 ? "font-bold" : "text-surface-muted"}`}>{preview(c)}</span>
                  {c.unread > 0 && (
                    <span className="flex h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-full bg-fg px-1.5 text-xs font-bold text-bg">
                      {c.unread}
                      <span className="sr-only"> {t.chat.unreadBadge(c.unread)}</span>
                    </span>
                  )}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {!failed && rows.length === 0 && (
        <div className="rounded-[18px] bg-surface p-5 text-surface-fg">
          <b className="block text-base">{t.chat.emptyTitle}</b>
          <span className="mt-1 block text-[13px] leading-[19px] text-surface-muted">{t.chat.emptyBody}</span>
        </div>
      )}
    </div>
  );
}
