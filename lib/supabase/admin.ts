import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./env";

// Server-only. Uses the service role key, which bypasses RLS. Import this file only
// from route handlers. The key has no NEXT_PUBLIC_ prefix, so it never ships to the browser.
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("The admin client must never run in the browser.");
  }
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set.");

  return createClient(supabaseUrl()!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
