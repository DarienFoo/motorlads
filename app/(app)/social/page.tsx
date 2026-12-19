import { FriendsScreen } from "@/components/FriendsScreen";
import { fetchFriends } from "@/lib/social";
import { createClient } from "@/lib/supabase/server";

export default async function SocialPage() {
  const { rows, error } = await fetchFriends(await createClient());
  return <FriendsScreen rows={rows} failed={error} />;
}
