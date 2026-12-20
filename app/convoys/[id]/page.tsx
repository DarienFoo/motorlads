import Link from "next/link";
import { redirect } from "next/navigation";
import { ConvoyScreen } from "@/components/ConvoyScreen";
import { fetchConvoy, fetchConvoyMembers, fetchConvoyRides } from "@/lib/convoys";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

export default async function ConvoyPage({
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
  const convoy = await fetchConvoy(supabase, id);
  if (!convoy) {
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-4 bg-bg px-6 text-center text-fg">
        <p className="text-lg font-bold">{t.convoy.notFound}</p>
        <Link href="/social?tab=convoys" className="flex h-12 items-center rounded-2xl bg-accent px-6 font-bold text-on-accent">
          {t.convoy.backToSocial}
        </Link>
      </main>
    );
  }
  // The rider list and the rides are for members only; the functions return nothing for anyone else.
  const [members, rides] = convoy.myRole
    ? await Promise.all([fetchConvoyMembers(supabase, id), fetchConvoyRides(supabase, id)])
    : [[], []];
  return <ConvoyScreen convoy={convoy} members={members} rides={rides} autoJoin={join === "1"} />;
}
