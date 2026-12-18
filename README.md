# Motorlads

Roll out together. Mobile-first PWA for riders and drivers (see `CLAUDE.md` for the product rules).

## Run locally

```bash
cp .env.example .env.local   # then fill in the three Supabase values
npm install
npm run dev                  # http://localhost:3000
```

Checks: `npm run typecheck`, `npm run lint`, `npm run build`.

## One-time setup

**Supabase** (project dashboard)
1. SQL Editor: run `supabase/migrations/0001_profiles.sql`, then `supabase/migrations/0002_profiles_grants.sql`.
2. Authentication > Providers > Google: enable it and paste the Google client ID and secret.
3. Authentication > URL Configuration: set the Site URL to your Vercel production URL and add these Redirect URLs:
   - `http://localhost:3000/auth/callback`
   - `https://<your-project>.vercel.app/auth/callback`
   - `https://*-<your-vercel-team>.vercel.app/auth/callback` (preview deployments)
4. Project Settings > API: copy the project URL, the publishable (anon) key and the secret (service_role) key.

**Google Cloud console** > APIs & Services > Credentials: create an OAuth client (Web application) and add this authorised redirect URI: `https://<your-supabase-ref>.supabase.co/auth/v1/callback`.

**Vercel**
1. Add New > Project, import this repo, branch `main`. Framework preset: Next.js (auto-detected).
2. Settings > Environment Variables (Production and Preview):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the anon key works too)
   - `SUPABASE_SERVICE_ROLE_KEY` (server only, never add a `NEXT_PUBLIC_` prefix)
3. Deploy. Open the URL on your phone, sign in, then use the browser menu > Add to Home Screen.

## Test checklist
- Open the app in a fresh tab (or relaunch the installed app): logo splash for about 1 second, then it slides up. Signed out you land on sign-in with "Roll out together."; signed in you land on Home. A refresh in the same tab doesn't replay it.
- Continue with Google. The first time, "What do you ride?" (Bikes, Cars, Both) appears, then the location primer. Allow location or Not now both lead to Home.
- Home shows your first name, a map of sample rides and the Ride Now button at the bottom. The round initial at the top right opens Profile.
- Switching Home, Rides and Profile is instant (a skeleton shows while a tab loads).
- Rides tab: Nearby, Going and Mine with sample rides grouped by day. Profile has rows for My rides, Saved routes, Garage and Settings; the moon/sun button switches Orange/Dark, and Settings holds Look, What you ride, Sign out and Delete account.
- (old) Profile > Orange/Dark switches the look. Sign out returns to sign-in. Signed out, opening `/` redirects to sign-in.
- Delete account asks to confirm, removes the auth user (and the profile row) and returns to sign-in.
- To see "What do you ride?" again, run `update public.profiles set vehicle_type = null where id = '<your user id>';` in the Supabase SQL editor.
