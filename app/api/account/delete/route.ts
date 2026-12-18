import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Deletes the signed-in rider's login. The profile and everything they own cascade
// from auth.users; only their profile photo (storage) is removed here by hand.
export async function POST(request: NextRequest) {
  // Only accept requests made from our own pages.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.nextUrl.host) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  // Photos live in storage, which doesn't cascade from auth.users: remove the rider's folder first.
  // Best effort: a leftover file is harmless, so the account is still deleted if this fails.
  try {
    const { data: files } = await admin.storage.from("avatars").list(user.id);
    if (files?.length) await admin.storage.from("avatars").remove(files.map((f) => `${user.id}/${f.name}`));
  } catch {}
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }

  // Clear the cookies on this device. The login no longer exists, so ignore failures.
  await supabase.auth.signOut().catch(() => {});
  return NextResponse.json({ ok: true });
}
