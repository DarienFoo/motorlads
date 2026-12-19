import { redirect } from "next/navigation";
import { CreateRideForm } from "@/components/CreateRideForm";
import { fetchRide, fetchRoute } from "@/lib/rides";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

// Edit a ride: only its organiser, and only while it's open. Anyone else goes back to the ride.
export default async function EditRidePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const supabase = await createClient();
  const { ride } = await fetchRide(supabase, id);
  if (!ride || !ride.mine || ride.cancelled || !ride.spot) redirect(`/rides/${id}`);
  // The stops after the meetup (stop 0 is the meet point, edited above).
  const stops = (await fetchRoute(supabase, id))
    .filter((s) => s.seq > 0 && s.point && s.name)
    .map((s) => ({
      lat: s.point!.lat,
      lng: s.point!.lng,
      placeName: s.name!,
      placeAddress: s.address,
      placeId: null,
      area: null,
    }));
  return <CreateRideForm defaultVehicle={ride.vehicle} edit={ride} stops={stops} />;
}
