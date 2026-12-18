import { ListRow } from "@/components/ListRow";
import { ShareProfileRow } from "@/components/ShareProfileRow";
import { ProfileHeader } from "@/components/ProfileHeader";
import { ThemeToggleButton } from "@/components/ThemeToggleButton";
import { getSession } from "@/lib/session";
import { t } from "@/lib/i18n";

export default async function ProfilePage() {
  const session = await getSession();
  return (
    <div className="px-5 pb-6 pt-[calc(1.5rem+env(safe-area-inset-top))]">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="font-display text-[30px] font-extrabold leading-tight" style={{ fontStretch: "112%" }}>
          {t.profile.title}
        </h1>
        <ThemeToggleButton />
      </div>
      <ProfileHeader />
      <ListRow title={t.profile.myRides} hint={t.profile.myRidesHint} href="/rides" />
      <ListRow title={t.profile.savedRoutes} hint={t.profile.savedRoutesHint} badge={t.profile.soon} />
      <ListRow title={t.profile.garage} hint={t.profile.garageHint} badge={t.profile.soon} />
      {session && <ShareProfileRow userId={session.userId} name={session.name} />}
      <ListRow title={t.profile.settings} href="/settings" />
    </div>
  );
}
