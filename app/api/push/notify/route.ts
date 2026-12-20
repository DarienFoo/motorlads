import { NextResponse, type NextRequest } from "next/server";
import { NOTIFY_TYPES, notify, type NotifyType } from "@/lib/push/notify";
import { vapidConfigured } from "@/lib/push/web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Called by the app right after a rider does something others should hear about (sends a message, asks to
// be a friend, joins a ride...). The database re-checks that it really happened and who to tell, so asking
// for a notification that didn't happen sends nothing.
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.nextUrl.host) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { type?: string; id?: string } | null;
  const type = body?.type as NotifyType | undefined;
  if (!type || !NOTIFY_TYPES.includes(type) || (type !== "test" && !(body?.id && UUID.test(body.id)))) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  if (!vapidConfigured()) return NextResponse.json({ sent: 0, configured: false });

  try {
    const sent = await notify(createAdminClient(), user.id, type, body?.id ?? null);
    return NextResponse.json({ sent, configured: true });
  } catch (e) {
    console.error("push notify failed", e);
    return NextResponse.json({ sent: 0, configured: true });
  }
}
