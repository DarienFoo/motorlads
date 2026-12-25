# Motorlads
Global mobile-first web app (installable PWA) for riders and drivers (bikes + cars)
to find and join rides. Anyone can create a ride near them and share a link with
friends. Free for users; revenue later from businesses (do NOT build monetization yet).
Core idea: "Ride Now" shows nearby rides starting soon; if none, the user creates one.

## Vision and business model
Long term: the enthusiast super app, where everything motor lives (rides, events,
news, test rides, insurance, parts and gear). Rides come first because they bring
people back every week and every share link brings in new users.
- Free for riders and drivers, forever. No subscriptions, no paywalled features.
  Never charge to ride together (rivals' most hated move).
- No ad networks: no Google/Meta ad SDKs, programmatic ads, video ads or third-party
  ad trackers. All paid placements are sold directly to businesses and follow the
  rules below. Businesses pay; riders never do.
- Goals: DAU and MAU, earned by being useful, not by tricks. No dark patterns,
  fake urgency or notification spam to inflate numbers.
- The UI is the product. Fast, smooth, familiar patterns (bottom nav, standard
  gestures, native-feeling sheets), works one-handed at a meetup with bad signal.
  Polish and reliability beat feature count. If a screen feels clunky, fix it
  before adding the next feature.
- Markets: launch and pilot in APAC, starting in Malaysia, then go global. Build for any
  country from day one (UTC times, local time zones, i18n, no country-only logic).

Later revenue (all paid by businesses; none of it is built in the MVP):
1. Featured events: dealers, brands and organisers (test rides, conventions,
   track days) pay to be pinned at the top of the event browser.
2. Affiliates: insurance quotes, parts and gear links; later our own marketplace.
   Insurance referrals are regulated in many countries: check per market first.
3. Brand takeovers: a sponsor themes a section, hosts a branded event hub, and
   gets the home promo banner and an announcement pop-up (rules below).
4. Media: news and original content, sold to the same business customers.

How paid and promo content stays out of the user's way:
- Home promo banner: one slot on Home, for featured events, takeovers or our own
  feature news. It never covers or pushes down the Ride Now button, never
  autoplays video or sound, and can be dismissed.
- Pop-ups: only for a new feature or a live takeover. Never on first launch, never
  while creating or joining a ride, at most one per campaign per user (remember
  dismissal), one tap to close.
- Paid items are real, relevant things: an event you can RSVP to, an offer for your
  vehicle type. Always labelled "Sponsored" or "Featured", never disguised as a
  rider's ride or post.
- Ride Now results and share links (/r/[id]) stay 100% organic: no paid items there.
  Elsewhere, at most one featured item above the fold in any list.
- Relevance uses only what the user is doing right now (search area passed per query,
  vehicle type), never stored location, history or profiling. No personal data is
  sold or shared with partners; affiliate links carry no user identity.
- Riders can report or hide a sponsored item like any other.

Events supply (early stage): added manually each month, later imported from public
sources. Every event records its source and links back to it. Only import from
sources whose terms allow it (organiser sites, public calendars and feeds);
never scrape Facebook or Instagram.

Usage metrics: a daily activity table (one row per user per day, written on app
open) gives DAU, WAU, MAU, last active and retention. No third-party analytics SDKs.

How the MVP leads there: rides + share links grow users; events (with
organiser_type) become the first paid surface; garage/vehicles makes offers relevant;
business accounts, payments and partners come after we have users.

## Stack
- Next.js (App Router), TypeScript, Tailwind CSS, installable PWA (manifest + service worker).
- Supabase: Auth (Google), Postgres + PostGIS, Row Level Security on every table.
- Hosting: Vercel. No custom backend server; use Supabase + Next.js route handlers.

## Rules
- Mobile-first. Design for a phone screen; primary actions (Ride Now) sit in the
  thumb-reachable bottom area.
- Keep it simple. Smallest working change. No new libraries without asking.
- One feature per session. Don't refactor unrelated code.
- Store all times in UTC; display in the ride location's local time zone.
- No hard-coded user-facing text; use a simple i18n layer (English only for now).
- Every table has RLS, and an explicit `grant ... to authenticated` in its migration (new Supabase projects
  no longer grant API access to new tables automatically; guests get grants only where a rule allows).
- Ride share links (/r/[id]) must work without an account, with per-ride link-preview
  metadata (title, date, place), and allow guest RSVP (name only, rate-limited).
  Guests read ride data and the organiser's display name only through security
  definer functions (e.g. public_ride()), never direct table access.
- Display names default to the first name only, never the full Google name.
- Include report/block on rides and users. Delete-account support is required:
  a server route handler deletes the auth user with the service role key
  (auth.admin.deleteUser); everything user-owned cascades from auth.users.
- Rides and events have organiser_type (individual | business) for future monetization.
- Ride Now is NOT a matching algorithm: it's a query for open rides starting
  within 2h nearby; if none, open the create-ride form prefilled (now + 30 min).
- Secrets go in .env.local, never committed. Keep .env.example updated.
- After each change: run typecheck/lint, and tell me exactly how to test it.

## Location (privacy rules)
We store where rides meet, never where people are.
- No home area, saved position or location history on profiles or anywhere else.
- Ride meet points are PostGIS geography points. "Nearby" = distance query.
- Finding nearby rides: read the phone's position once per search (browser
  geolocation), pass it as a parameter to the query, never save it. Distances are
  shown rounded (whole km) and measured to the ride's approximate point.
- No location permission: list rides soonest first, without distances.
- Exact meet point is visible only to the organiser and people who RSVP'd. After
  RSVP, show buttons that open it in the rider's own nav app (Google Maps, Waze,
  Apple Maps) via their deep links. No in-app turn-by-turn navigation.
- Home shows a map of nearby rides (approved 17 Dec). Each ride is drawn as an
  approximate area (a fuzzy circle), never the exact meet point; the exact point
  appears only on the ride page after RSVP. The user's own position is shown on the
  map from the one-time read for that search and is never stored. Until rides exist
  (build step 3), Home uses mock rides.
- Map stack (changed 18 Dec): Google Maps JavaScript API for every map and Google Places API (New)
  autocomplete for the meet-point search (small cafés matter). Maps and Places cost money, so the Google
  Cloud project has hard daily quota caps and budget alerts (see README). The browser key is restricted to our
  domains. Google's terms: Places content may only be used with a Google map; coordinates that come from
  Places may be cached for at most 30 days (place_id can be kept). So rides are scheduled at most 14 days
  ahead and deleted 7 days after they start (purge_old_rides), and the Google place_id is stored.
  The earlier MapLibre/OpenFreeMap plan is dropped. Never mix Google Places data with a non-Google map.
- Navigation: after RSVP only, build deep links that open the rider's own Google Maps or
  Waze (Apple Maps too) at the exact spot. Never build or expose those links before RSVP,
  and never put the exact point in Home, list or share-preview data.
- Live location only during an active ride, post-MVP (see Out of scope).

## MVP scope (in)
Auth, profiles, rides (scheduled + now), RSVP, share link with guest RSVP,
saved routes / copy-a-past-ride, report/block, manually added events,
daily activity tracking (activity_days, for DAU/MAU).
Added 19 Dec (darien): friends, Convoys (groups) and text chat between friends and inside Convoys.
## Out of scope for now
Ride tracking / live location (later: only between ride start and end, ideally
Supabase Realtime broadcast so positions are never written to a table), photo frames,
countdown timers, "ride starting soon" reminders (no scheduler yet), Facebook scraping, payments, business accounts,
featured/sponsored placements, affiliates, news/media.

## Build order
1 Setup+auth  2 Profiles + daily activity  3 Rides (PostGIS, time zones)  4 Share link + guest RSVP
5 RSVP (signed-in)  6 Ride Now  7 Report/block  8 Events

## Status
- Folder created with CLAUDE.md, initial migration, .env.example. Next.js app NOT yet scaffolded.
- 0001 revised (not yet run): no home_area, first-name display names, PostGIS in the
  extensions schema, nullable vehicle_type, no profile-delete policy (delete account
  goes through auth.users). Later migrations are drafted in the data model doc.
- Vision and business model added (2 Dec); investor one-pager source in docs/.
- Branding mockups (orange, Chakra Petch wordmark with a cap on the A) and a Home-with-map
  layout are on the design canvas. Chosen: Chakra Petch wordmark, snapback cap over the L and A
  at 0.95 of the letter height, on dark, light and orange backgrounds. Branding is parked: app icon
  and whether the app itself goes orange are decided later, so build colours as Tailwind theme tokens.
- Tagline (decided 17 Dec): "Roll out together." Open app: logo splash about 1s, then it slides up to
  the sign-in screen with the tagline. Taglines live in the i18n file so a rebrand is a text change.
- App pages for the start (mocked in dark and orange on the design canvas): splash, sign-in, welcome
  (bikes/cars/both), location primer, Home (map), Home with location off (list), Rides tab, nobody-nearby
  state, ride details before and after RSVP, create ride, share, profile, settings (sign out, delete
  account), report/block sheet, offline state. Dark vs orange as the app's main look is still open.
- Session 1 built (PR open): Next.js app scaffolded; splash + Google sign-in with tagline; protected routes (proxy.ts);
  Home with static map of mock rides and Ride Now placeholder (no location request); bottom nav; Rides placeholder;
  Profile with Orange/Dark switch, sign out and delete account; PWA manifest, placeholder icons, service worker.
  Orange is the default look, dark is the alternative. Welcome and location-primer screens are not built yet.
- Session 1b (merged): "What do you ride?" welcome (saves profiles.vehicle_type; shown while it is null) and location primer
  (only triggers the browser prompt, position discarded); avatar opens Profile; splash plays once per visit (sessionStorage),
  signed in or out; tab switching sped up (getClaims in proxy, name/vehicle read once in the app layout, loading skeleton).
- Rides (PR open): migration 0003 (rides, ride_spots, rsvps; exact spot only for organiser and joined riders;
  functions create_ride/list_rides/ride_detail/join_ride/leave_ride/cancel_ride), Create ride (Google Places
  search + move-the-map pin), ride details, real rides on Home (interactive Google map) and the Rides tab,
  join/leave/cancel. Ride Now opens a sheet of rides starting soon, or New ride set for 30 minutes from now.
- Edit ride (0004_update_ride.sql): organiser-only update_ride function; the form is reused prefilled. New start times stay within 14 days of creation.
- Sharing (0006_sharing.sql): public ride page /r/[id] (link-preview metadata, no exact spot or notes), guest RSVP by name (guest_rsvp, rate-limited per ride and per IP), sign-up sheet pushing "Join now, all features free", shareable profile /u/[id] (first name + vehicle type). Guests read data only through public_ride/public_profile. Guest names are visible to the organiser in the DB only for now; no UI yet.
- Private rides and attendance (0007_private_rides_attendance.sql): rides.visibility public|private chosen by the organiser; private rides are left out of list_rides for everyone but the organiser and joined riders, and the rides table policy shows only public or own rides, so they are reachable only by share link (the id is the invitation). ride_attendees() returns first names (and guest names) only to the organiser and joined riders; everyone else sees the count and a "Join to see who's going" prompt. Home opens on Today, else This week, else All upcoming.
- Profiles (0008_profiles.sql): editable photo (public `avatars` bucket, one file per rider in their own folder, shrunk to 512 px / under 100 KB in the browser, replaced files deleted, folder removed on account delete), name, bio (300), vehicle type and a garage of up to 6 vehicles (bike/car, brand from a dropdown or Other, optional model). /u/[id] shows it to anyone with the link; upcoming public rides only to signed-in riders. update_profile()/set_avatar() are the only writers (riders can update only display_name, vehicle_type and bio directly). The organiser name and Who's going rows open profiles. Never any location on a profile.
- Richer profiles (0009_profile_extras.sql): cover colour (brand colours), up to 5 riding-style tags, one starred main ride, hide-able past rides and garage, and Past rides. Rides are purged 7 days after they start, so purge_old_rides() first copies public, non-cancelled rides into ride_history (user, title, date, vehicle type, hosted/joined, rider count: no place, no coordinates, nothing from Google); profile_past_rides() shows the latest 20 to signed-in riders unless the rider hid them. Seed: supabase/seed/sample_profile.sql.
- Routes and check-in (0010_ride_route.sql): a ride can have up to 6 extra stops after the meet point (ride_stops; stop 0 stays in ride_spots),
  set with set_ride_stops() and read with ride_route() (names and points only for the organiser and joined riders; others get the stop count).
  The host taps Arrived/Departed per stop (ride_stop_status(), from 3h before the start to 24h after); it's a button, no position is read. A ride
  counts as completed (past rides, hosted/joined totals, later badges) only once the host has checked in (ride_checked_in()), so no-show rides never
  enter history. Riders can hide single past rides from their profile (hidden_past_rides, set_past_ride_hidden(); swipe, long-press or the dots).
- Report/block and friends (0011_report_block_friends.sql): reports (user, ride; message and convoy types added with chat/Convoys), blocks (two-way: hides profiles, rides, attendee lists, ends friendship, blocks join), friendships (pending/accepted; mutual requests auto-accept; 20 requests and 20 reports per day). Social tab with Requests/Friends/Sent and a badge; profile bottom bar Add friend + More menu (Remove, Report, Block); Settings > Blocked riders; "Report this ride". All writes via security definer functions.
- Convoys (0012_convoys.sql): convoys, convoy_members (owner/admin/member), convoy_bans (removed riders can't rejoin); invite link only (/c/[id], the id is the invitation; guests see only name, description, rider count and owner first name via public_convoy()); owner/admin edit and remove riders, only the owner makes admins and deletes it; limits 5 owned, 30 joined, 200 members. rides.convoy_id: a Convoy ride is private, listed and opened only for members (list_rides, ride_detail, join_ride, convoy_rides), never on /r/[id] or guest RSVP. Leaving or removal cancels that rider's Convoy rides and drops their RSVPs. Social tab has Friends | Convoys; reports accept 'convoy'.
- Chat (0013_chat.sql): conversations ('dm' between two accepted friends, 'convoy' for a Convoy), messages (text up to 1,000 chars or a shared-ride card, deleted after 90 days on every send), conversation_reads for in-app unread counts (no push). Access is can_chat(): DM = the two friends and not blocked; Convoy = current members; riders can only read (RLS, also used by Realtime) and write through send_message(). Messages from blocked riders are hidden; reporting a message stores a copy of its text in reports.snapshot. The client refreshes on Realtime INSERT events and every 5 s while the chat is open. Social tab: Chats | Friends | Convoys, one badge for friend requests plus unread chats.
- Notifications (0014_notifications.sql): Web Push with no new library (lib/push/web-push.ts uses Node crypto: RFC 8291 payload encryption, VAPID ES256). Tables push_subscriptions (5 devices per rider), notification_settings (chats/rides/friends/announcements, default on), app_admins, push_log, admin_broadcasts. The client fires /api/push/notify after chat messages, friend requests/accepts, ride join/cancel/update and Convoy rides; the route re-checks in the DB (push_for_* functions, service_role only) that the event really happened and the actor did it, skips blocked pairs and riders who turned the category off, dedupes with push_claim, deletes dead subscriptions. Admin page /admin (app_admins only): test to self or announcement to all opted-in riders, 2 per day. Payloads carry no location and no exact meet point. No reminders (no scheduler).
- Ride history kept (0015_keep_ride_history.sql): purge_old_rides() now saves every open ride (public, private, Convoy; checked in or not) into ride_history with the place NAME (no coordinates, no address; place_id is not needed there) plus visibility and checked_in flags. Your own profile lists everything with the place; other riders still see only public + checked-in rides, no place. Why: the first version only kept public checked-in rides, so private rides and unchecked rides never showed on the rider's own profile. Note: the Google 30-day rule covers coordinates; keeping place names in history is the owner's decision (20 Dec) and can be switched to typed-names-only if Google objects.
- Find riders (0016_find_riders.sql): find_riders(query) (2+ chars, first-name prefix, max 20 results, 120 searches/hour via rider_searches) returns first name, vehicle type, photo, member since and friend status only; hides self, blocked pairs and riders with profiles.searchable = false (unless already related); set_searchable()/my_searchable(); Settings > Privacy switch. UI: components/FindRiders.tsx at the top of the Friends tab. Notification settings now explain a missing VAPID key and never wait forever on the service worker.
- Next: onboarding UI with iPhone/Android install tips, activity_days, events.
