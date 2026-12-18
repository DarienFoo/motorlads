"use client";

import { useFirstName } from "@/components/SessionProvider";
import { t } from "@/lib/i18n";

export function HomeGreeting({ count }: { count: number }) {
  const name = useFirstName();
  return (
    <h1 className="text-[17px] font-bold">
      {name ? t.home.greeting(name, count) : t.home.greetingNoName(count)}
    </h1>
  );
}
