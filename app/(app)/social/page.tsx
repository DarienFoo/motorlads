import { SocialScreen } from "@/components/SocialScreen";
import { fetchMyConvoys } from "@/lib/convoys";
import { fetchFriends } from "@/lib/social";
import { createClient } from "@/lib/supabase/server";

export default async function SocialPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const supabase = await createClient();
  const [friends, convoys] = await Promise.all([fetchFriends(supabase), fetchMyConvoys(supabase)]);
  return (
    <SocialScreen
      friends={friends.rows}
      friendsFailed={friends.error}
      convoys={convoys.rows}
      convoysFailed={convoys.error}
      initialTab={tab === "convoys" ? "convoys" : "friends"}
    />
  );
}
