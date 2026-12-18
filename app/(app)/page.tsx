import { HomeScreen } from "@/components/HomeScreen";
import { fetchRides } from "@/lib/rides";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const { rides, error } = await fetchRides(await createClient());
  return <HomeScreen initialRides={rides} loadError={error} />;
}
