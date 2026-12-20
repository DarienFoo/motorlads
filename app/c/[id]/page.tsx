import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { cache } from "react";
import { PublicConvoyScreen } from "@/components/PublicConvoyScreen";
import { Wordmark } from "@/components/Wordmark";
import { fetchPublicConvoy } from "@/lib/convoys";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

const getConvoy = cache(async (id: string) => fetchPublicConvoy(await createClient(), id));

// Link preview (WhatsApp, iMessage, ...): name, description and rider count. Nothing about the riders.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const c = await getConvoy((await params).id);
  if (!c) return { title: t.appName };
  const title = t.convoy.publicTitle(c.name);
  const description = [c.description?.slice(0, 120), t.convoy.riders(c.members), t.tagline.line1 + " " + t.tagline.line2]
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

// The page behind a Convoy invite link. Signed-in riders go to the Convoy page, where they tap Join.
export default async function ConvoyInvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data } = await (await createClient()).auth.getClaims();
  if (data?.claims?.sub) redirect(`/convoys/${id}`);

  const convoy = await getConvoy(id);
  if (!convoy) {
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-5 bg-bg px-6 text-center text-fg">
        <Wordmark size="sm" />
        <p className="text-lg font-bold">{t.convoy.notFound}</p>
        <Link href="/sign-in" className="flex h-12 items-center rounded-2xl bg-accent px-6 font-bold text-on-accent">
          {t.convoy.openApp}
        </Link>
      </main>
    );
  }
  return <PublicConvoyScreen convoy={convoy} />;
}
