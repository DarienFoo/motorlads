import { SignInScreen } from "@/components/SignInScreen";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ s?: string; error?: string }>;
}) {
  const { s, error } = await searchParams;
  return (
    <SignInScreen
      // The splash plays when the app opens. Redirects inside the app pass ?s=0 to skip it.
      showSplash={s !== "0"}
      configured={isSupabaseConfigured()}
      authFailed={error === "auth"}
    />
  );
}
