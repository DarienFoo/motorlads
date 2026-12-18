import { redirect } from "next/navigation";
import { EditProfileForm } from "@/components/EditProfileForm";
import { fetchPublicProfile } from "@/lib/rides";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

// Edit your own profile: photo, name, bio, what you ride and your garage.
export default async function EditProfilePage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const profile = await fetchPublicProfile(await createClient(), session.userId);
  if (!profile) redirect("/profile");
  return <EditProfileForm userId={session.userId} profile={profile} />;
}
