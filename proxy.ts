import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, supabasePublicKey, supabaseUrl } from "@/lib/supabase/env";

// Paths anyone can open without signing in: ride share links (/r/...), shared profiles (/u/...) and
// Convoy invite links (/c/...).
const PUBLIC_PREFIXES = ["/sign-in", "/auth", "/r/", "/u/", "/c/"];

function isPublic(pathname: string) {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!isSupabaseConfigured()) {
    // Without keys nothing can be signed in: only the sign-in page (which explains why) opens.
    if (pathname === "/sign-in") return NextResponse.next();
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl()!, supabasePublicKey()!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  // getClaims() checks the token's signature against Supabase's public keys (cached), so a
  // forged cookie doesn't pass and a tap doesn't wait on a round trip to Supabase.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ?? null;

  if (!user && !isPublic(pathname)) {
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }
  if (user && pathname === "/sign-in") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    // Skip Next internals and static files (icons, manifest, service worker, offline page).
    "/((?!_next/static|_next/image|icons/|manifest.webmanifest|sw.js|offline.html|favicon.ico).*)",
  ],
};
