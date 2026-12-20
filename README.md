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
1. SQL Editor: run `supabase/migrations/0001_profiles.sql`, then `0002_profiles_grants.sql`, then `0003_rides.sql`, then `0004_update_ride.sql`, then `0005_ride_limit.sql`, then `0006_sharing.sql`, then `0007_private_rides_attendance.sql`, then `0008_profiles.sql`, then `0009_profile_extras.sql`, then `0010_ride_route.sql`, then `0011_report_block_friends.sql`, then `0012_convoys.sql`, then `0013_chat.sql`, then `0014_notifications.sql`, then `0015_keep_ride_history.sql` (all in `supabase/migrations/`).
2. Authentication > Providers > Google: enable it and paste the Google client ID and secret.
3. Authentication > URL Configuration: set the Site URL to your Vercel production URL and add these Redirect URLs:
   - `http://localhost:3000/auth/callback`
   - `https://<your-project>.vercel.app/auth/callback`
   - `https://*-<your-vercel-team>.vercel.app/auth/callback` (preview deployments)
4. Project Settings > API: copy the project URL, the publishable (anon) key and the secret (service_role) key.

**Google Cloud console** > APIs & Services > Credentials: create an OAuth client (Web application) and add this authorised redirect URI: `https://<your-supabase-ref>.supabase.co/auth/v1/callback`.

**Google Maps and Places** (Google Cloud console; costs money if unchecked, so set the caps first)
1. Create a project, link a billing account, then APIs & Services > Library: enable **Maps JavaScript API** and **Places API (New)**.
2. Credentials > Create credentials > API key. Restrict it: Application restrictions = Websites, referrers `motorlads.vercel.app/*`, `*-motorlads.vercel.app/*` (previews) and `localhost:3000/*`; API restrictions = only those two APIs.
3. Quotas (APIs & Services > the API > Quotas): set a hard per-day limit on each, inside the free monthly allowance: map loads about 300/day, Places autocomplete requests about 300/day, Place Details about 300/day. These caps stop charges; budget alerts only email.
4. Billing > Budgets & alerts: create a budget with alerts starting at $1.
5. Add `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` in Vercel (Production and Preview) and redeploy.
Google's terms: Places results may only be shown on a Google map, and Places coordinates may be cached at most 30 days, which is why rides are scheduled at most 14 days ahead and deleted 7 days after they start.

**Vercel**
1. Add New > Project, import this repo, branch `main`. Framework preset: Next.js (auto-detected).
2. Settings > Environment Variables (Production and Preview):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the anon key works too)
   - `SUPABASE_SERVICE_ROLE_KEY` (server only, never add a `NEXT_PUBLIC_` prefix)
   - `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (browser key, restricted as above)
3. Deploy. Open the URL on your phone, sign in, then use the browser menu > Add to Home Screen.

## Test checklist
- Edit ride (after running 0004): open a ride you organise, tap Edit ride, change the name, time or spot, Save changes. Another rider can't see Edit ride, and opening its /edit address sends them back to the ride.
- Share links (after running 0006): open any ride, tap Share (top right) to copy or send the link. Open that link signed out (private window): you see the ride name, time and area, but not the exact spot or notes. Tap Join this ride: the big button signs in with Google and joins you; "Continue as guest" asks for a name and adds you to the list. Opened while signed in, the link takes you to the normal ride page.
- Private rides and attendance (after running 0007): New ride has a Public / Private switch (Edit ride too). A private ride is missing from Home, the map and Ride now for everyone else, and only appears under Rides for you and riders who joined (with a lock). Anyone with its share link can still open it and join. On a ride you joined or organise, "Who's going" lists first names (guests are tagged Guest). Signed out, or signed in but not joined, you only see the count and "Join to see who's going".
- Rides tab, Nearby: every upcoming public ride, soonest first (rides you started or joined show a tick); distances appear if location is already allowed. Going and Mine are your own rides, private ones included.
- Home opens on Today (or This week if nothing is on today, or All upcoming if nothing is this week); the chips switch it.
- Profiles (after running 0008, which also creates the public `avatars` storage bucket): Profile > Edit profile. Add a photo (it is shrunk to 512 px and under about 100 KB, and replacing or removing it deletes the old file, so storage stays tiny), change your name, write a bio (300 characters), pick what you ride, and add up to 6 vehicles to your garage (Bike or Car, brand from the list or Other, optional model). Save profile. View my profile shows what others see. Tap the organiser or a name under Who's going on a ride to open their profile: signed-in riders also see that rider's upcoming public rides, guests (profile link, signed out) see everything except rides and a Join prompt.
- Richer profiles (after running 0009; optionally `supabase/seed/sample_profile.sql` to fill your own profile): Edit profile now also has a cover colour (orange, charcoal or off-white), up to 5 riding-style tags, a star to make one garage vehicle your main ride, and switches to hide your past rides or garage. The profile page shows the cover, tags, stats (rides hosted and joined), main ride, garage, rides they're hosting, and Past rides (public rides only: name, date, rider count, no places). Check a brand-new account's profile too: it shows a friendly "just getting started" card instead of looking blank. Past rides are copied into your history just before a ride is deleted (7 days after it starts).
- Pin lock: after you pick a place in New ride / Edit ride (or in Add a stop), the map is locked: scrolling the page over it never moves the pin, and the Google Maps / Waze / Apple Maps buttons can't be sent to a nudged spot. Tap "Adjust pin" to move it, then "Lock pin here". When you choose "Use my current location" or "Choose on the map" the pin starts unlocked so you can place it. Editing a ride starts locked.
- Routes and check-in (after running 0010): in New ride or Edit ride, "Add a stop" under the meet point adds regroup points and a destination (up to 6 stops after the meetup; move them up/down or remove them). Only people who join see the stops; anyone else with the link sees "3 stops on the route, Join to see every stop". On the ride page the joined riders see the whole route on the map and as a list with Google Maps / Waze / Apple Maps buttons per stop. As the organiser, from 3 hours before the start (until 24 hours after) each stop gets Arrived and Departed buttons plus Undo; the status line ("Group is at ...", "Left X, heading to Y") updates for riders about every 30 seconds while they have the ride open. Nothing reads anyone's location: the host taps the buttons.
- Report, block and friends (after running 0011): open another rider's profile (from Who's going, the organiser name or a shared link). The bottom bar has Add friend; the "..." menu has Report and Block (and Remove friend once you're friends). Report asks for a reason (and optional details); one report per rider per target. Block removes them from each other's rides, profiles and attendee lists both ways, ends any friendship and sends you back to Rides; undo it in Profile > Settings > Blocked riders. On any ride you don't organise, "Report this ride" sits under the details. The Social tab (new 4th tab) shows Requests (Accept/Decline), Friends and Sent requests, with a number badge when someone has asked to be your friend. Test with a second account: send a request from one, accept on the other.
- Convoys (after running 0012): Social tab > Convoys > New Convoy (name, short description, bikes/cars/both). On the Convoy page, "Invite link" shares `/c/<id>`: someone without an account sees the name, description and rider count and signs in to join; a signed-in rider opens the Convoy page and taps Join. Members see the rider list and the Convoy's rides; the owner can make admins, owner and admins can edit it and remove riders (a removed rider can't rejoin with the link). Members can leave; the owner deletes the Convoy (which deletes its rides). "+ New ride" on a Convoy page, or the new Convoy choice in New ride > Who can find it, makes a Convoy ride: only members see it (Home, Rides, the ride page), it has no share link, and anyone else gets "We couldn't find that ride". "Report this Convoy" is in the ... menu. Test with two accounts.
- Chat (after running 0013): the Social tab now opens on Chats (the list, with an unread number per chat and a combined number on the tab). Start a chat with a friend from the chat button on their row in Friends, or the Message button on their profile; Convoy members get "Open chat" on the Convoy page. In a chat: type and tap Send (up to 1,000 characters), tap + to share a ride you host or joined (it shows as a card that opens the ride; a Convoy ride can only be shared into that Convoy's chat), tap someone else's message to report it. New messages show up within a few seconds (instantly where Realtime works). Unfriending, blocking, leaving or being removed from a Convoy ends access to that chat straight away. Messages are deleted 90 days after they're sent (cleaned up whenever someone sends a message). Unread numbers also show inside the app. Test with two accounts that are friends. If new messages only appear after a few seconds, check in Supabase > Database > Replication that `messages` is on for Realtime (the migration turns it on).
- Notifications (after running 0014 and the setup below): install the app to the Home Screen (on iPhone this is required; on Android Chrome it also works in the browser), open Settings > Notifications > Turn on, and allow the prompt. Four switches: Chats, Rides (someone joins your ride, a ride you joined is changed or cancelled, a new Convoy ride), Friend requests, Announcements. "Send a test notification" checks the device. With two accounts: send a chat message, a friend request, join a ride, and the other phone gets a push; tapping it opens that page. Nothing is sent to someone who is looking at that exact page, who turned the category off, or who blocked or was blocked. There are no "ride starting soon" reminders yet (they need a scheduler).
- Send a notification to everyone (admin): first make yourself an admin in the SQL Editor: `insert into public.app_admins select id from auth.users where email = 'YOUR_EMAIL';`. Then Settings > "Admin: send a notification". If the keys are not set yet, that page has a "Generate keys" button: copy `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` into Vercel > Settings > Environment Variables (and into `.env.local`), then redeploy. `SUPABASE_SERVICE_ROLE_KEY` must already be set there (delete account uses it). "Send to me only" tests; "Send to everyone" asks to confirm and reaches only riders who turned on notifications and kept Announcements on. Limit: 2 broadcasts a day.
- Past rides (after running 0015): your own profile lists every finished ride you hosted or joined, public, private or Convoy, whether or not the host tapped Arrived, with the place name. Other riders see only public rides the host checked in at (tap Arrived on a stop), with no place. Rides that haven't been purged yet reappear straight away. Ride coordinates are still deleted 7 days after the ride (Google's rule), but a history row (name, date, vehicle type, rider count, place name) is kept for good.
- Hide single past rides: on your own profile, swipe a past ride left (or press and hold, or tap the three dots) to reveal Hide. Hidden rides leave your profile for everyone else and drop out of your Hosted/Joined totals; you still see them under "Hidden from your profile" and can Show them again. Use it to clear out the `Sample:` rides.
- Profile link: Profile, Share my profile copies a link to a small public page with your first name and vehicle type only.
- Rides (after running 0003 and setting the Google key): Home map is real and draggable; Ride Now (bottom) lists rides starting within 2 hours, or "Start my own ride". New ride (Rides tab > New, or Ride Now): name, when, search a café (or drop a pin), Create. The ride page shows the exact spot to you as organiser. A second account sees only the approximate area until "I'm in", then Google Maps / Waze / Apple Maps buttons appear; "Can't make it" hides them again. Organiser can cancel.
- Open the app in a fresh tab (or relaunch the installed app): logo splash for about 1 second, then it slides up. Signed out you land on sign-in with "Roll out together."; signed in you land on Home. A refresh in the same tab doesn't replay it.
- Continue with Google. The first time, "What do you ride?" (Bikes, Cars, Both) appears, then the location primer. Allow location or Not now both lead to Home.
- Home shows your first name, a map of sample rides and the Ride Now button at the bottom. The round initial at the top right opens Profile.
- Switching Home, Rides and Profile is instant (a skeleton shows while a tab loads).
- Rides tab: Nearby, Going and Mine with sample rides grouped by day. Profile has rows for My rides, Saved routes, Garage and Settings; the moon/sun button switches Orange/Dark, and Settings holds Look, What you ride, Sign out and Delete account.
- (old) Profile > Orange/Dark switches the look. Sign out returns to sign-in. Signed out, opening `/` redirects to sign-in.
- Delete account asks to confirm, removes the auth user (and the profile row) and returns to sign-in.
- To see "What do you ride?" again, run `update public.profiles set vehicle_type = null where id = '<your user id>';` in the Supabase SQL editor.
