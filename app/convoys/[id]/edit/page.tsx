import { redirect } from "next/navigation";
import { ConvoyForm } from "@/components/ConvoyForm";
import { fetchConvoy } from "@/lib/convoys";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export default async function EditConvoyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const convoy = await fetchConvoy(await createClient(), id);
  // Only the owner and admins edit; everyone else goes back to the Convoy page.
  if (!convoy || (convoy.myRole !== "owner" && convoy.myRole !== "admin")) redirect(`/convoys/${id}`);
  return <ConvoyForm defaultVehicle={convoy.vehicle} edit={convoy} />;
}
