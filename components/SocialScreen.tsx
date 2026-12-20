"use client";

import { useState } from "react";
import { ChatsList } from "@/components/ChatsList";
import { ConvoysList } from "@/components/ConvoysList";
import { FriendsScreen } from "@/components/FriendsScreen";
import type { ChatRow } from "@/lib/chat";
import type { ConvoyRow } from "@/lib/convoys";
import type { FriendRow } from "@/lib/social";
import { t } from "@/lib/i18n";

type Tab = "chats" | "friends" | "convoys";

// The Social tab: Chats, Friends and Convoys.
export function SocialScreen({
  chats,
  chatsFailed,
  friends,
  friendsFailed,
  convoys,
  convoysFailed,
  initialTab,
}: {
  chats: ChatRow[];
  chatsFailed: boolean;
  friends: FriendRow[];
  friendsFailed: boolean;
  convoys: ConvoyRow[];
  convoysFailed: boolean;
  initialTab: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const tabs: { key: Tab; label: string }[] = [
    { key: "chats", label: t.social.tabChats },
    { key: "friends", label: t.social.tabFriends },
    { key: "convoys", label: t.social.tabConvoys },
  ];

  return (
    <div className="px-5 pb-6 pt-[calc(1.25rem+env(safe-area-inset-top))]">
      <h1 className="font-display text-[30px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
        {t.social.title}
      </h1>
      <div role="group" aria-label={t.social.title} className="mb-1 mt-4 flex gap-1 rounded-2xl bg-surface p-1">
        {tabs.map((x) => (
          <button
            key={x.key}
            type="button"
            aria-pressed={tab === x.key}
            onClick={() => setTab(x.key)}
            className={`h-10 flex-1 rounded-xl text-sm font-bold ${tab === x.key ? "bg-fg text-bg" : "text-surface-muted"}`}
          >
            {x.label}
          </button>
        ))}
      </div>
      <div className="mt-3">
        {tab === "chats" ? (
          <ChatsList rows={chats} failed={chatsFailed} />
        ) : tab === "friends" ? (
          <FriendsScreen rows={friends} failed={friendsFailed} />
        ) : (
          <ConvoysList rows={convoys} failed={convoysFailed} />
        )}
      </div>
    </div>
  );
}
