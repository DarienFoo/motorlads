import { createClient } from "@/lib/supabase/client";

// Starts Google sign-in. `next` is where the rider lands afterwards (a path on this site). It is
// kept in a short-lived cookie, because the sign-in redirect address has to stay exactly as
// registered. Returns false if sign-in couldn't start.
export async function signInWithGoogle(next?: string): Promise<boolean> {
  if (next && next.startsWith("/") && !next.startsWith("//")) {
    document.cookie = `ml-next=${encodeURIComponent(next)}; path=/; max-age=600; samesite=lax`;
  }
  const { error } = await createClient().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${window.location.origin}/auth/callback` },
  });
  return !error;
}
