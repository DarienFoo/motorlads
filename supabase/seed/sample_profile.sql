-- Motorlads SAMPLE PROFILE (testing only). Paste into the Supabase SQL Editor and run (after migrations 0008 and 0009).
-- Not a migration. Safe to run again.
--
-- Fills in YOUR profile (the oldest account in the project, the same one the sample rides use) so a profile
-- doesn't look empty: a charcoal cover, riding style tags, a short bio, a small garage with a main ride, and a
-- few past rides (hosted and joined). It only fills what is still empty: an existing bio, garage or photo
-- is left alone. Every past ride title starts with "Sample:".
--
-- TO REMOVE THE SAMPLE PAST RIDES LATER:
--   delete from public.ride_history where title like 'Sample:%';

do $$
declare
  uid uuid := (select id from auth.users order by created_at limit 1);
begin
  if uid is null then
    raise exception 'Sign in to the app once first, so there is an account to fill in.';
  end if;

  update public.profiles set
    bio = coalesce(bio, 'Weekend rider from KL. Love sunrise climbs up to Genting and a long teh tarik after. Always happy to ride with newcomers, no one gets left behind.'),
    cover = 'charcoal',
    style_tags = case when cardinality(style_tags) = 0
      then array['weekend-cruiser', 'early-starts', 'twisties', 'coffee-stops']::text[] else style_tags end,
    show_past_rides = true,
    show_garage = true
  where id = uid;

  if not exists (select 1 from public.garage_vehicles where user_id = uid) then
    insert into public.garage_vehicles (user_id, kind, brand, model, is_main) values
      (uid, 'bike', 'Yamaha', 'MT-07', true),
      (uid, 'bike', 'Honda', 'CB650R', false),
      (uid, 'car', 'Proton', 'Saga', false);
  end if;

  delete from public.ride_history where user_id = uid and title like 'Sample:%';
  insert into public.ride_history (user_id, title, vehicle_type, started_at, role, riders) values
    (uid, 'Sample: Putrajaya evening cruise', 'both', now() - interval '12 days', 'hosted', 9),
    (uid, 'Sample: Broga Hill sunrise convoy', 'car', now() - interval '19 days', 'joined', 6),
    (uid, 'Sample: KLCC night photo meet', 'bike', now() - interval '27 days', 'hosted', 12),
    (uid, 'Sample: Fraser''s Hill twisties', 'bike', now() - interval '34 days', 'joined', 8),
    (uid, 'Sample: Genting sunrise climb', 'bike', now() - interval '41 days', 'hosted', 7),
    (uid, 'Sample: Sepang circuit coffee stop', 'car', now() - interval '48 days', 'joined', 5);
end $$;
