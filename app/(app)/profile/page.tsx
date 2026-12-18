import { AccountActions } from "@/components/AccountActions";
import { ThemeChoice } from "@/components/ThemeChoice";
import { ProfileHeader } from "@/components/ProfileHeader";
import { t } from "@/lib/i18n";

export default function ProfilePage() {
  return (
    <div className="flex min-h-full flex-col gap-6 px-5 pb-6 pt-6">
      <h1 className="font-display text-[30px] font-extrabold" style={{ fontStretch: "112%" }}>
        {t.profile.title}
      </h1>

      <ProfileHeader />

      <ThemeChoice />
      <div className="mt-auto">
        <AccountActions />
      </div>
    </div>
  );
}
