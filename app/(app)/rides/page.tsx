import { RidesScreen } from "@/components/RidesScreen";
import { fetchRides } from "@/lib/rides";
import { createClient } from "@/lib/supabase/server";

export default async function RidesPage() {
  const { rides, error } = await fetchRides(await createClient());
  return <RidesScreen rides={rides} loadError={error} />;
}
