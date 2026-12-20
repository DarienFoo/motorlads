import Link from "next/link";
import { Icon } from "@/components/Icon";
import type { ConvoyRow } from "@/lib/convoys";
import { t } from "@/lib/i18n";

const vehicleLabel = { bike: t.ride.bikes, car: t.ride.cars, both: t.ride.both } as const;

// The Convoys part of the Social tab: the groups you are in, and a button to start one.
export function ConvoysList({ rows, failed }: { rows: ConvoyRow[]; failed: boolean }) {
  return (
    <div>
      <Link
        href="/convoys/new"
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent text-[15px] font-bold text-on-accent active:scale-[0.98]"
      >
        <Icon name="plus" size={20} />
        {t.convoy.newConvoy}
      </Link>

      {failed && (
        <p role="alert" className="mt-4 text-sm font-semibold text-danger">
          {t.convoy.loadFailed}
        </p>
      )}

      <ul className="mt-3 flex flex-col gap-2">
        {rows.map((c) => (
          <li key={c.id}>
            <Link
              href={`/convoys/${c.id}`}
              className="flex items-center gap-3 rounded-[18px] bg-surface px-3.5 py-3 text-surface-fg active:scale-[0.99]"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-fg text-bg">
                <Icon name="group" size={24} />
              </span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[15px]">{c.name}</b>
                <span className="block truncate text-[13px] text-surface-muted">
                  {[t.convoy.riders(c.members), vehicleLabel[c.vehicle], c.upcomingRides > 0 ? t.convoy.upcoming(c.upcomingRides) : null]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {c.role !== "member" && (
                <span className="shrink-0 rounded-[10px] bg-black/10 px-2 py-1 text-xs font-bold">
                  {c.role === "owner" ? t.convoy.roleOwner : t.convoy.roleAdmin}
                </span>
              )}
              <span className="text-surface-muted">
                <Icon name="chev" size={20} />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {!failed && rows.length === 0 && (
        <div className="mt-4 rounded-[18px] bg-surface p-5 text-surface-fg">
          <b className="block text-base">{t.convoy.emptyTitle}</b>
          <span className="mt-1 block text-[13px] leading-[19px] text-surface-muted">{t.convoy.emptyBody}</span>
        </div>
      )}
    </div>
  );
}
