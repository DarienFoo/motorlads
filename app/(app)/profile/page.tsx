import { AccountActions } from "@/components/AccountActions";
import { ThemeChoice } from "@/components/ThemeChoice";
import { currentFirstName } from "@/lib/user";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const name = user ? await currentFirstName(user) : t.profile.fallbackName;

  return (
    <div className="flex min-h-full flex-col gap-6 px-5 pb-6 pt-6">
      <h1 className="font-display text-[30px] font-extrabold" style={{ fontStretch: "112%" }}>
        {t.profile.title}
      </h1>

      <div className="flex items-center gap-4">
        <div
          aria-hidden
          className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-surface text-3xl font-extrabold text-surface-fg"
        >
          {name.charAt(0).toUpperCase()}
        </div>
        <div className="font-display text-[26px] font-extrabold" style={{ fontStretch: "112%" }}>
          {name}
        </div>
      </div>

      <ThemeChoice />
      <div className="mt-auto">
        <AccountActions />
      </div>
    </div>
  );
}
