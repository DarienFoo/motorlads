// English strings. Every user-facing word lives here so other languages can be added later.
export const en = {
  appName: "Motorlads",
  appDescription: "Find and join rides near you. Roll out together.",
  tagline: { line1: "Roll out", line2: "together." },
  signIn: {
    google: "Continue with Google",
    working: "Opening Google...",
    free: "Free for riders and drivers, always.",
    failed: "Sign-in didn't work. Please try again.",
    notConfigured: "Sign-in isn't set up yet. Add the Supabase keys to .env.local.",
  },
  nav: { home: "Home", rides: "Rides", profile: "Profile" },
  home: {
    greeting: (name: string, count: number) =>
      `Hey ${name}, ${count} ${count === 1 ? "ride" : "rides"} near you`,
    greetingNoName: (count: number) =>
      `${count} ${count === 1 ? "ride" : "rides"} near you`,
    seeList: "See list",
    chipTime: "Next 2 hours",
    chipVehicles: "Bikes and cars",
    mapNote: "Areas are approximate. Exact spot after you join.",
    rideNow: "Ride now",
    rideNowSoon: "Ride now is coming in a later update.",
    mapLabel: "Map of nearby rides with approximate areas",
    mockNote: "Sample rides",
  },
  ride: {
    bikes: "Bikes",
    cars: "Cars",
    both: "Bikes and cars",
    going: (n: number) => `${n} going`,
    km: (n: number) => `${n} km`,
  },
  rides: {
    title: "Rides",
    emptyTitle: "Your rides will live here",
    emptyBody: "Rides you join or start show up in this tab. Coming soon.",
  },
  profile: {
    title: "Profile",
    appearance: "Appearance",
    orange: "Orange",
    dark: "Dark",
    signOut: "Sign out",
    deleteAccount: "Delete account",
    confirmTitle: "Delete your account?",
    confirmBody:
      "This removes your profile and the rides you organised. It can't be undone.",
    cancel: "Cancel",
    delete: "Delete",
    deleting: "Deleting...",
    deleteFailed: "We couldn't delete your account. Please try again.",
    fallbackName: "Rider",
  },
} as const;
