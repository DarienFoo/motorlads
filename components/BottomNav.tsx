"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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
  { href: "/profile", label: t.nav.profile, icon: icons.profile },
];

export function BottomNav() {
  const pathname = usePathname();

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
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
