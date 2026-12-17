import { t } from "@/lib/i18n";

// One logo, two sizes, so it stays consistent everywhere:
//  sm = headers, lg = splash and sign-in. The cap is sized in em (0.95 of the type) so it
//  always keeps the same proportion to the letters.
const SIZES = { sm: 22, lg: 44 } as const;

export function Wordmark({ size = "sm" }: { size?: keyof typeof SIZES }) {
  const px = SIZES[size];
  const part = "inline-block leading-[0.74]";

  return (
    <span
      role="img"
      aria-label={t.appName}
      className="inline-flex items-end whitespace-nowrap font-wordmark font-bold italic uppercase leading-none tracking-[0.03em]"
      style={{ fontSize: px, paddingTop: px / 2 }}
    >
      <span aria-hidden className={part} style={{ color: "var(--wm-text)" }}>
        Motor
      </span>
      <span
        aria-hidden
        className={`${part} relative`}
        style={{ color: "var(--wm-accent)" }}
      >
        LA
        <svg
          viewBox="0 0 64 38"
          aria-hidden
          className="absolute left-1/2 h-auto"
          style={{
            width: "0.95em",
            bottom: "100%",
            transform: "translateX(-52%) rotate(-7deg)",
            transformOrigin: "50% 100%",
          }}
        >
          <path d="M6 30 C6 14 18 5 32 5 C46 5 54 14 54 30 Z" style={{ fill: "var(--wm-cap)" }} />
          <path
            d="M32 5 L28 30 M32 5 L40 30"
            fill="none"
            strokeWidth="1.6"
            opacity=".6"
            style={{ stroke: "var(--wm-brim)" }}
          />
          <path
            d="M33 27 L61 30 C62 35 57 37 50 37 L33 34 Z"
            style={{ fill: "var(--wm-brim)" }}
          />
          <circle cx="32" cy="5" r="2.6" style={{ fill: "var(--wm-brim)" }} />
        </svg>
      </span>
      <span aria-hidden className={part} style={{ color: "var(--wm-accent)" }}>
        DS
      </span>
    </span>
  );
}
