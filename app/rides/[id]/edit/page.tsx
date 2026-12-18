import { redirect } from "next/navigation";
import { CreateRideForm } from "@/components/CreateRideForm";
import { fetchRide } from "@/lib/rides";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

// Edit a ride: only its organiser, and only while it's open. Anyone else goes back to the ride.
export default async function EditRidePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const { ride } = await fetchRide(await createClient(), id);
  if (!ride || !ride.mine || ride.cancelled || !ride.spot) redirect(`/rides/${id}`);
  return <CreateRideForm defaultVehicle={ride.vehicle} edit={ride} />;
}
