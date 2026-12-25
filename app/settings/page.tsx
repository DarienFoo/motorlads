import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountActions } from "@/components/AccountActions";
import { BlockedList } from "@/components/BlockedList";
import { Icon } from "@/components/Icon";
import { ListRow } from "@/components/ListRow";
import { NotificationSettings } from "@/components/NotificationSettings";
import { SearchableSetting } from "@/components/SearchableSetting";
import { ThemeChoice } from "@/components/ThemeChoice";
import { VehicleChoice } from "@/components/VehicleChoice";
import { fetchBlocked } from "@/lib/social";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

const label = "mb-2 mt-1 text-xs font-bold uppercase tracking-[0.06em] text-muted";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const supabase = await createClient();
  const [blocked, admin, searchable] = await Promise.all([
    fetchBlocked(supabase),
    supabase.rpc("is_app_admin"),
    supabase.rpc("my_searchable"),
  ]);

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-[calc(1rem+env(safe-area-inset-top))]">
        <Link
          href="/profile"
          aria-label={t.settings.back}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
        >
          <Icon name="back" />
        </Link>
        <h1 className="flex-1 text-center text-[17px] font-bold">{t.settings.title}</h1>
        <span className="w-11" />
      </div>
      <div className="flex-1 overflow-y-auto px-5 pb-6 pt-1">
        <ListRow title={t.settings.account} hint={t.settings.accountVia(session.email || session.name)} />
        <h2 className={label}>{t.settings.appearance}</h2>
        <div className="mb-4">
          <ThemeChoice />
        </div>
        {!session.profileUnavailable && (
          <>
            <h2 className={label}>{t.settings.youRide}</h2>
            <div className="mb-4">
              <VehicleChoice userId={session.userId} current={session.vehicleType} />
            </div>
          </>
        )}
        <h2 className={label}>{t.notifications.title}</h2>
        <div className="mb-4">
          <NotificationSettings isAdmin={admin.data === true} />
        </div>
        <h2 className={label}>{t.social.privacyTitle}</h2>
        <div className="mb-4">
          <SearchableSetting initial={searchable.data !== false} />
        </div>
        {admin.data === true && (
          <Link
            href="/admin"
            className="mb-4 flex min-h-14 items-center justify-between rounded-[18px] bg-surface px-4 text-surface-fg active:scale-[0.99]"
          >
            <b className="text-[15px]">{t.admin.open}</b>
            <Icon name="chev" size={20} />
          </Link>
        )}
        <h2 className={label}>{t.blocked.title}</h2>
        <div className="mb-4">
          <BlockedList initial={blocked} />
        </div>
        <ListRow title={t.settings.language} hint={t.settings.english} />
        <ListRow title={t.settings.about} hint={t.settings.version} />
        <AccountActions />
      </div>
    </main>
  );
}
