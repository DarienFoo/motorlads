import { SignInScreen } from "@/components/SignInScreen";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return <SignInScreen configured={isSupabaseConfigured()} authFailed={error === "auth"} />;
}
