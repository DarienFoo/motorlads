Read CLAUDE.md. Do session 1: project setup and auth.

The folder already has CLAUDE.md, .gitignore, .env.example and
supabase/migrations/0001_profiles.sql (PostGIS in the extensions schema, profiles
with RLS, first-name signup trigger). It has already been reviewed against the
Location and privacy rules in CLAUDE.md: don't add any location fields, and
don't rewrite it without reason.

Goal: a Next.js PWA connected to Supabase where I can sign in with Google, see
a home screen with my first name, sign out, and delete my account.
Deployable to Vercel.

Do:
1. Create the Next.js app (TypeScript, Tailwind, App Router) in THIS folder
   without overwriting CLAUDE.md, .gitignore or supabase/.
2. Make it an installable PWA: manifest, placeholder icons, service worker.
   Mobile-first layout with a bottom nav: Home, Rides, Profile (placeholders).
   Put a large placeholder "Ride Now" button in the bottom thumb zone of Home.
   Don't ask for location permission yet.
3. Add Supabase client setup (SSR-safe) using env vars from .env.example.
   Add SUPABASE_SERVICE_ROLE_KEY to .env.example as a server-only variable
   (no NEXT_PUBLIC_ prefix); it must never reach client code.
4. Implement Google sign-in with Supabase Auth: sign-in page, auth callback,
   protected routes, sign-out.
5. Delete account: a POST route handler that checks the signed-in user, then
   calls auth.admin.deleteUser with the service role client (the profile
   cascades). On the Profile placeholder, a Delete account button with a
   confirm step, then sign out and return to the sign-in page.
6. Make the first git commit.

Don't build anything else. When finished: list the exact manual steps I must
do in the Supabase dashboard (run the migration, enable Google provider, where
to find the service role key) and Google Cloud console (OAuth client, redirect
URL), what to copy into .env.local, how to run it locally, and update Status in
CLAUDE.md.
