import { redirect } from "next/navigation";
import { CreateRideForm } from "@/components/CreateRideForm";
import { getSession } from "@/lib/session";

export default async function NewRidePage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return <CreateRideForm defaultVehicle={session.vehicleType ?? "both"} />;
}
