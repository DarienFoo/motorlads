import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/push/admin";
import { generateVapidKeys } from "@/lib/push/web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// A new key pair for push, shown only to the team on the admin page (to paste into Vercel). Nothing is stored.
export async function POST() {
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!(await isAdmin(createAdminClient(), user.id))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return NextResponse.json(generateVapidKeys(), { headers: { "Cache-Control": "no-store" } });
}
