import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Google sends the rider back here with a one-time code. We swap it for a session.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  // Where to land afterwards: ?next=..., or the short-lived cookie a share-link page set before
  // sign-in. Only a path on this site is allowed.
  const cookieNext = request.cookies.get("ml-next")?.value;
  const next = searchParams.get("next") ?? (cookieNext ? decodeURIComponent(cookieNext) : "/");
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const res = NextResponse.redirect(`${origin}${safeNext}`);
      res.cookies.delete("ml-next");
      return res;
    }
  }

  return NextResponse.redirect(`${origin}/sign-in?error=auth`);
}
