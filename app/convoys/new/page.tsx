import { redirect } from "next/navigation";
import { ConvoyForm } from "@/components/ConvoyForm";
import { getSession } from "@/lib/session";

export default async function NewConvoyPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return <ConvoyForm defaultVehicle={session.vehicleType ?? "both"} />;
}
