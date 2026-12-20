import { redirect } from "next/navigation";
import { CreateRideForm } from "@/components/CreateRideForm";
import { fetchMyConvoys } from "@/lib/convoys";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export default async function NewRidePage({ searchParams }: { searchParams: Promise<{ convoy?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const { convoy } = await searchParams;
  const { rows } = await fetchMyConvoys(await createClient());
  return (
    <CreateRideForm
      defaultVehicle={session.vehicleType ?? "both"}
      convoys={rows.map((c) => ({ id: c.id, name: c.name }))}
      defaultConvoyId={convoy}
    />
  );
}
