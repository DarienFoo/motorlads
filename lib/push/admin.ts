import type { SupabaseClient } from "@supabase/supabase-js";

// Is this signed-in rider on the team list (public.app_admins)? Server only (service role).
export async function isAdmin(admin: SupabaseClient, userId: string) {
  const { data, error } = await admin.from("app_admins").select("user_id").eq("user_id", userId).maybeSingle();
  // A failed read (for example a missing grant for the service role) looks like "not an admin"; leave a trace.
  if (error) console.error("isAdmin: could not read app_admins", error.code, error.message);
  return Boolean(data);
}
