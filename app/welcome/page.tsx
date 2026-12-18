import { redirect } from "next/navigation";
import { WelcomeFlow } from "@/components/WelcomeFlow";
import { mockRides } from "@/lib/mock-rides";
import { getSession } from "@/lib/session";

export default async function WelcomePage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  // Already answered: nothing to do here.
  if (session.vehicleType || session.profileUnavailable) redirect("/");
  return <WelcomeFlow userId={session.userId} name={session.name} rides={mockRides()} />;
}
