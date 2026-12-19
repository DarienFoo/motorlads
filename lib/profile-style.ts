// Profile choices a rider can make. Keys are what is stored; the words live in lib/i18n/en.ts.
export const COVERS = ["orange", "charcoal", "offwhite"] as const;
export type Cover = (typeof COVERS)[number];

export const STYLE_TAGS = [
  "weekend-cruiser", "early-starts", "twisties", "coffee-stops", "touring", "track-days",
  "off-road", "night-rides", "beginner-friendly", "scooters", "classics",
] as const;
export type StyleTag = (typeof STYLE_TAGS)[number];
export const MAX_TAGS = 5;

// Brand colours only: safety orange, charcoal, off-white. `line` is the road-line drawing on the cover.
export const COVER_COLORS: Record<Cover, { bg: string; line: string }> = {
  orange: { bg: "#ff6b1a", line: "#c24a07" },
  charcoal: { bg: "#121417", line: "#ff6b1a" },
  offwhite: { bg: "#f6f5f1", line: "#ff6b1a" },
};
