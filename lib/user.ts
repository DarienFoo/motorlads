import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

// First name only, never the full Google name. Uses the profile row when it exists
// (the migration creates it at signup), otherwise the first word of the Google name.
export async function currentFirstName(user: User): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();
  if (data?.display_name) return data.display_name;

  const meta = user.user_metadata ?? {};
  const raw = (meta.given_name ?? meta.full_name ?? meta.name ?? "") as string;
  return raw.trim().split(/\s+/)[0] || t.profile.fallbackName;
}
