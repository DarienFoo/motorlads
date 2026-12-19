"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { FRIENDS_CHANGED } from "@/lib/social";
import { t } from "@/lib/i18n";

const icons = {
  home: <path d="M3 11l9-7 9 7v9H3z" />,
  rides: (
    <>
      <circle cx="6" cy="17" r="3" />
      <circle cx="18" cy="17" r="3" />
      <path d="M6 17l4-7h5l3 7" />
    </>
  ),
  social: <path d="M4 5h16v11H9l-5 4z" />,
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
    </>
  ),
};

const items = [
  { href: "/", label: t.nav.home, icon: icons.home },
  { href: "/rides", label: t.nav.rides, icon: icons.rides },
  { href: "/social", label: t.nav.social, icon: icons.social },
  { href: "/profile", label: t.nav.profile, icon: icons.profile },
];

export function BottomNav() {
  const pathname = usePathname();
  // Number of friend requests waiting for you, shown on the Social tab. Looked up after the page
  // is up and again when you change tabs, so it never slows a tap down.
  const [requests, setRequests] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      createClient()
        .rpc("incoming_friend_requests")
        .then(({ data, error }) => {
          if (!cancelled && !error && typeof data === "number") setRequests(data);
        });
    load();
    window.addEventListener(FRIENDS_CHANGED, load);
    return () => {
      cancelled = true;
      window.removeEventListener(FRIENDS_CHANGED, load);
    };
  }, [pathname]);

  return (
    <nav
      aria-label="Main"
      className="flex justify-around border-t border-line bg-bg px-3 pt-1.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      {items.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-12 min-w-16 flex-col items-center justify-center gap-1 text-[11px] leading-[14px] ${
              active ? "font-bold text-accent" : "font-semibold text-muted"
            }`}
          >
            <span className="relative">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                {item.icon}
              </svg>
              {item.href === "/social" && requests > 0 && (
                <span className="absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-fg px-1 text-[11px] font-extrabold text-bg">
                  {requests}
                  <span className="sr-only"> {t.social.requests(requests)}</span>
                </span>
              )}
            </span>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
