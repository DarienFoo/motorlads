import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminPush } from "@/components/AdminPush";
import { Icon } from "@/components/Icon";
import { isAdmin } from "@/lib/push/admin";
import { vapidConfigured } from "@/lib/push/web-push";
import { getSession } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { t } from "@/lib/i18n";

// The team's page for sending a notification. Anyone else sees a plain "not for you" message.
export default async function AdminPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const admin = createAdminClient();
  const allowed = await isAdmin(admin, session.userId);

  let devices = 0;
  if (allowed) {
    const { count } = await admin.from("push_subscriptions").select("id", { count: "exact", head: true });
    devices = count ?? 0;
  }

  return (
    <main className="flex h-dvh flex-col bg-bg text-fg">
      <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-[calc(1rem+env(safe-area-inset-top))]">
        <Link
          href="/settings"
          aria-label={t.settings.back}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-surface-fg active:scale-95"
        >
          <Icon name="back" />
        </Link>
        <h1 className="flex-1 text-center text-[17px] font-bold">{t.admin.title}</h1>
        <span className="w-11" />
      </div>
      <div className="flex-1 overflow-y-auto px-5 pb-6 pt-1">
        {allowed ? (
          <AdminPush configured={vapidConfigured()} devices={devices} />
        ) : (
          <p className="mt-6 text-center text-base font-semibold">{t.admin.forbidden}</p>
        )}
      </div>
    </main>
  );
}
