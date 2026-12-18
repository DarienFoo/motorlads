import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { cache } from "react";
import { PublicRideScreen } from "@/components/PublicRideScreen";
import { Wordmark } from "@/components/Wordmark";
import { fetchPublicRide, formatRideTime, shortDate } from "@/lib/rides";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

const getRide = cache(async (id: string) => fetchPublicRide(await createClient(), id));

// Link preview (WhatsApp, iMessage, ...): title, date and the general area. Never the exact spot.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const ride = await getRide((await params).id);
  if (!ride) return { title: t.appName };
  const { time, period } = formatRideTime(ride);
  const title = `${ride.title} | ${t.appName}`;
  const description = [`${shortDate(ride)}, ${time} ${period}`, ride.area ? t.rideDetail.areaLabel(ride.area) : null, t.tagline.line1 + " " + t.tagline.line2]
    .filter(Boolean)
    .join(" · ");
  return {
    title,
    description,
    openGraph: { title, description, type: "website", siteName: t.appName },
    twitter: { card: "summary", title, description },
    robots: { index: false },
  };
}

// The page behind a shared ride link. Works without an account. Signed-in riders go straight to
// the full ride page.
export default async function SharedRidePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data } = await (await createClient()).auth.getClaims();
  if (data?.claims?.sub) redirect(`/rides/${id}`);

  const ride = await getRide(id);
  if (!ride) {
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-5 bg-bg px-6 text-center text-fg">
        <Wordmark size="sm" />
        <p className="text-lg font-bold">{t.publicRide.notFound}</p>
        <Link href="/sign-in" className="flex h-12 items-center rounded-2xl bg-accent px-6 font-bold text-on-accent">
          {t.publicRide.openApp}
        </Link>
      </main>
    );
  }
  return <PublicRideScreen ride={ride} />;
}
