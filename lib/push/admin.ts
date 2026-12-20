import type { SupabaseClient } from "@supabase/supabase-js";

// Is this signed-in rider on the team list (public.app_admins)? Server only (service role).
export async function isAdmin(admin: SupabaseClient, userId: string) {
  const { data } = await admin.from("app_admins").select("user_id").eq("user_id", userId).maybeSingle();
  return Boolean(data);
}
