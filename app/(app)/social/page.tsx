import { SocialScreen } from "@/components/SocialScreen";
import { fetchChats } from "@/lib/chat";
import { fetchMyConvoys } from "@/lib/convoys";
import { fetchFriends } from "@/lib/social";
import { createClient } from "@/lib/supabase/server";

export default async function SocialPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const supabase = await createClient();
  const [chats, friends, convoys] = await Promise.all([fetchChats(supabase), fetchFriends(supabase), fetchMyConvoys(supabase)]);
  // Chats first, unless there are none yet: then Friends (or the tab the link asked for).
  const initialTab =
    tab === "convoys" ? "convoys" : tab === "friends" ? "friends" : tab === "chats" || chats.rows.length > 0 ? "chats" : "friends";
  return (
    <SocialScreen
      chats={chats.rows}
      chatsFailed={chats.error}
      friends={friends.rows}
      friendsFailed={friends.error}
      convoys={convoys.rows}
      convoysFailed={convoys.error}
      initialTab={initialTab}
    />
  );
}
