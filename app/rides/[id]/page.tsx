import Link from "next/link";
import { redirect } from "next/navigation";
import { RideDetailScreen } from "@/components/RideDetailScreen";
import { fetchAttendees, fetchRide } from "@/lib/rides";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

export default async function RidePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ join?: string }>;
}) {
  const { id } = await params;
  const { join } = await searchParams;
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const supabase = await createClient();
  const { ride } = await fetchRide(supabase, id);
  if (!ride) {
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-4 bg-bg px-6 text-center text-fg">
        <p className="text-lg font-bold">{t.rideDetail.notFound}</p>
        <Link href="/rides" className="flex h-12 items-center rounded-2xl bg-accent px-6 font-bold text-on-accent">
          {t.rideDetail.backToRides}
        </Link>
      </main>
    );
  }
  // The list of who is going is only for the organiser and riders who joined.
  const attendees = ride.mine || ride.joined ? await fetchAttendees(supabase, id) : [];
  return <RideDetailScreen ride={ride} attendees={attendees} autoJoin={join === "1"} />;
}
