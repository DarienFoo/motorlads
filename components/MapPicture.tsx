import { formatRideTime, type MockRide } from "@/lib/mock-rides";
import { t } from "@/lib/i18n";

// A static picture of a map, drawn in code. It stands in for the real map (MapLibre)
// that arrives with real rides. Each ride is a dashed circle: an approximate area, never
// the exact meeting point.
export function MapPicture({
  rides,
  selectedId,
  onSelect,
  showMe = true,
}: {
  rides: MockRide[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  showMe?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 390 600"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={t.home.mapLabel}
      className="absolute inset-0 h-full w-full"
    >
      <rect width="390" height="600" style={{ fill: "var(--map-land)" }} />
      <path d="M250 -10 L400 -10 L400 90 C340 110 300 70 250 -10Z" style={{ fill: "var(--map-water)" }} />
      <path d="M20 290 C40 255 95 262 105 305 C95 345 40 355 20 325Z" style={{ fill: "var(--map-park)" }} />
      <path d="M300 470 C330 440 380 450 400 480 L400 520 C360 540 310 520 300 470Z" style={{ fill: "var(--map-park)" }} />
      <g fill="none" strokeWidth="3" strokeLinecap="round" style={{ stroke: "var(--map-grid)" }}>
        <path d="M-10 90 L400 70" />
        <path d="M-10 260 L400 300" />
        <path d="M-10 350 L400 340" />
        <path d="M-10 500 L400 520" />
        <path d="M130 -10 L150 600" />
        <path d="M290 -10 L270 600" />
        <path d="M200 120 L360 230" />
        <path d="M40 420 L180 520" />
      </g>
      <g fill="none" strokeLinecap="round" style={{ stroke: "var(--map-road)" }}>
        <path d="M-10 180 C80 160 160 230 260 210 S380 120 400 140" strokeWidth="10" />
        <path d="M60 -10 C90 120 120 260 170 380 S210 520 230 610" strokeWidth="8" />
        <path d="M-10 430 C100 400 200 430 300 380 S380 330 400 320" strokeWidth="6" />
      </g>
      {rides.map((ride) => {
        const selected = ride.id === selectedId;
        return (
          <g
            key={ride.id}
            role={onSelect ? "button" : undefined}
            tabIndex={onSelect ? 0 : undefined}
            aria-label={onSelect ? `${ride.title}, ${formatRideTime(ride).time} ${formatRideTime(ride).period}, ${ride.area}` : undefined}
            onClick={onSelect ? () => onSelect(ride.id) : undefined}
            onKeyDown={
              onSelect
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(ride.id);
                    }
                  }
                : undefined
            }
            className={onSelect ? "cursor-pointer outline-none" : undefined}
          >
            <circle
              cx={ride.pin.x}
              cy={ride.pin.y}
              r="40"
              fillOpacity="0.14"
              strokeOpacity="0.75"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              style={{ fill: "var(--accent)", stroke: "var(--accent)" }}
            />
            <circle
              cx={ride.pin.x}
              cy={ride.pin.y}
              r={selected ? 20 : 17}
              strokeWidth={selected ? 3 : 0}
              style={{ fill: "var(--accent)", stroke: "var(--surface)" }}
            />
            <text
              x={ride.pin.x}
              y={ride.pin.y + 4}
              textAnchor="middle"
              fontWeight="800"
              fontSize="11"
              style={{ fill: "var(--on-accent)", fontFamily: "var(--font-inter), sans-serif" }}
            >
              {formatRideTime(ride).time}
            </text>
          </g>
        );
      })}
      {showMe && (
        <>
          <circle cx="190" cy="318" r="20" fillOpacity="0.22" style={{ fill: "var(--map-user)" }} />
          <circle cx="190" cy="318" r="7.5" strokeWidth="3" style={{ fill: "var(--map-user)", stroke: "var(--surface)" }} />
        </>
      )}
    </svg>
  );
}
