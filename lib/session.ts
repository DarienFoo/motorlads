import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

export type VehicleType = "bike" | "car" | "both";

export type Session = {
  userId: string;
  // First name only, never the full Google name.
  name: string;
  email: string;
  // null until the rider answers "What do you ride?"
  vehicleType: VehicleType | null;
  avatarPath: string | null;
  bio: string | null;
  // True when the profiles table couldn't be read (for example the migration hasn't been run).
  // The app still opens; onboarding is skipped because it couldn't be saved anyway.
  profileUnavailable: boolean;
};

// Who is signed in, read once per request (React cache). getClaims() checks the token's
// signature locally, so it doesn't wait on a round trip to Supabase on every page.
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("display_name, vehicle_type, avatar_path, bio")
    .eq("id", claims.sub)
    .maybeSingle();

  const meta = (claims.user_metadata ?? {}) as Record<string, unknown>;
  const raw = String(meta.given_name ?? meta.full_name ?? meta.name ?? "");
  const name = profile?.display_name || raw.trim().split(/\s+/)[0] || t.profile.fallbackName;

  return {
    userId: claims.sub,
    name,
    email: String(claims.email ?? meta.email ?? ""),
    vehicleType: (profile?.vehicle_type as VehicleType | null) ?? null,
    avatarPath: (profile?.avatar_path as string | null) ?? null,
    bio: (profile?.bio as string | null) ?? null,
    profileUnavailable: Boolean(error),
  };
});
