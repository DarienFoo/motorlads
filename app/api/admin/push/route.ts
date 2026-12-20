import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "@/lib/push/admin";
import { deliver } from "@/lib/push/notify";
import { vapidConfigured } from "@/lib/push/web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type Device = { user_id: string; endpoint: string; p256dh: string; auth: string };

// The team's announcement. mode "test" goes to the sender's own devices; "all" goes to every device whose
// owner kept Announcements on (at most 2 a day, at most 2,000 devices per send for now).
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.nextUrl.host) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  if (!(await isAdmin(admin, user.id))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!vapidConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 409 });

  const body = (await request.json().catch(() => null)) as { title?: string; body?: string; url?: string; mode?: string } | null;
  const title = String(body?.title ?? "").trim();
  const text = String(body?.body ?? "").trim();
  const rawUrl = String(body?.url ?? "").trim();
  // Only paths inside the app (so an announcement can't send people elsewhere).
  const url = rawUrl.startsWith("/") && !rawUrl.startsWith("//") ? rawUrl.slice(0, 200) : "/";
  if (!title || title.length > 60 || !text || text.length > 180 || (body?.mode !== "test" && body?.mode !== "all")) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const payload = { title, body: text, url, tag: "announcement" };

  if (body?.mode === "test") {
    const { data } = await admin.from("push_subscriptions").select("user_id, endpoint, p256dh, auth").eq("user_id", user.id);
    return NextResponse.json({ sent: await deliver(admin, (data ?? []) as Device[], payload) });
  }

  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { count } = await admin.from("admin_broadcasts").select("id", { count: "exact", head: true }).gte("created_at", since);
  if ((count ?? 0) >= 2) return NextResponse.json({ error: "too_many" }, { status: 429 });

  const { data: devices } = await admin.rpc("push_announcement_devices");
  const list = ((devices ?? []) as Device[]).slice(0, 2000);
  const { data: row } = await admin
    .from("admin_broadcasts")
    .insert({ sent_by: user.id, title, body: text, url })
    .select("id")
    .single();
  const sent = await deliver(admin, list, payload);
  if (row) await admin.from("admin_broadcasts").update({ recipients: sent }).eq("id", row.id);
  return NextResponse.json({ sent });
}
