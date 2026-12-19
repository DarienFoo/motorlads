import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { PublicProfileScreen } from "@/components/PublicProfileScreen";
import { Wordmark } from "@/components/Wordmark";
import { fetchFriendStatus } from "@/lib/social";
import { fetchPastRides, fetchProfileRides, fetchPublicProfile } from "@/lib/rides";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

const getProfile = cache(async (id: string) => fetchPublicProfile(await createClient(), id));

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const p = await getProfile((await params).id);
  if (!p || !p.name) return { title: t.appName };
  const title = t.publicProfile.title(p.name);
  const description = p.bio ? p.bio.slice(0, 160) : t.publicProfile.body(p.name);
  return {
    title,
    description,
    openGraph: { title, description, type: "profile", siteName: t.appName },
    twitter: { card: "summary", title, description },
    robots: { index: false },
  };
}

// A shared profile link. Works without an account; shows first name and what they ride.
export default async function SharedProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await getProfile(id);
  if (!profile || !profile.name) {
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-5 bg-bg px-6 text-center text-fg">
        <Wordmark size="sm" />
        <p className="text-lg font-bold">{t.publicProfile.notFound}</p>
        <Link href="/sign-in" className="flex h-12 items-center rounded-2xl bg-accent px-6 font-bold text-on-accent">
          {t.publicRide.openApp}
        </Link>
      </main>
    );
  }
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const me = data?.claims?.sub ?? null;
  const [rides, pastRides, friendStatus] = me
    ? await Promise.all([fetchProfileRides(supabase, id), fetchPastRides(supabase, id), fetchFriendStatus(supabase, id)])
    : [[], [], "none" as const];
  return (
    <PublicProfileScreen userId={id} profile={profile} signedIn={Boolean(me)} isMe={me === id} rides={rides} pastRides={pastRides} friendStatus={friendStatus} />
  );
}
