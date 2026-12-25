-- Motorlads migration 0017: let the server (service role) read and write the tables notifications use.
-- New Supabase projects don't grant API access to new tables automatically, not even to service_role, which
-- only skips Row Level Security. Without these grants the /admin page and the push routes can't read
-- app_admins, push_subscriptions and the rest ("This page is only for the Motorlads team" for a real admin).
-- Safe to run more than once. Riders (anon, authenticated) get nothing new.

grant select on public.app_admins to service_role;
grant select, delete on public.push_subscriptions to service_role;
grant select, insert, update on public.admin_broadcasts to service_role;
grant select on public.profiles, public.rides, public.convoys, public.conversations, public.messages to service_role;

notify pgrst, 'reload schema';
