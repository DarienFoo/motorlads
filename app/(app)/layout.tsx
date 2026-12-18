import { redirect } from "next/navigation";
import { BottomNav } from "@/components/BottomNav";
import { SessionProvider } from "@/components/SessionProvider";
import { getSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // This layout stays mounted while riders switch tabs, so these lookups run once per
  // visit, not on every tap.
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (!session.vehicleType && !session.profileUnavailable) redirect("/welcome");

  return (
    <SessionProvider name={session.name} vehicleType={session.vehicleType} avatarPath={session.avatarPath}>
      <div className="flex h-dvh flex-col bg-bg text-fg">
        <main className="relative flex-1 overflow-y-auto">{children}</main>
        <BottomNav />
      </div>
    </SessionProvider>
  );
}
