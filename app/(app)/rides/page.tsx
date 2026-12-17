import { t } from "@/lib/i18n";

export default function RidesPage() {
  return (
    <div className="flex h-full flex-col px-5 pt-6">
      <h1 className="font-display text-[30px] font-extrabold" style={{ fontStretch: "112%" }}>
        {t.rides.title}
      </h1>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 pb-16 text-center">
        <p className="text-lg font-bold">{t.rides.emptyTitle}</p>
        <p className="max-w-64 text-sm text-muted">{t.rides.emptyBody}</p>
      </div>
    </div>
  );
}
