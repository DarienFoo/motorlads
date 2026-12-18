-- Motorlads SAMPLE RIDES (testing only). Paste into the Supabase SQL Editor and run.
-- Not a migration: it only adds rows. Safe to run again (it replaces its own sample rides first).
--
-- 11 made-up rides around Kuala Lumpur and the Klang Valley, a mix of bikes, cars and both, all
-- upcoming within 14 days (one starts in 45 minutes so Ride Now has something to show). Each is owned by
-- the oldest account in the project (sign in to the app once first), so you can open, edit and cancel
-- them like your own. Every title starts with "Sample:" and every note starts with "SAMPLE RIDE".
-- The places are real and well known (Genting Sempah, Fraser's Hill, Sepang Circuit, Putrajaya and so on) with
-- coordinates taken from Wikipedia and GeoNames. They are place-level pins, so they can be a few hundred metres
-- from the exact car park or petrol station riders use: an organiser can fix that with Edit ride. The rides and
-- times themselves are made up, not real group rides.
--
-- TO REMOVE THEM LATER, run this one line:
--   delete from public.rides where notes like 'SAMPLE RIDE%';

do $$
declare
  uid uuid := (select id from auth.users order by created_at limit 1);
  today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  s record;
  rid uuid;
  exact extensions.geometry;
begin
  if uid is null then
    raise exception 'Sign in to the app once first, so there is an account to own the sample rides.';
  end if;

  delete from public.rides where notes like 'SAMPLE RIDE%';

  for s in
    select * from (values
      -- title, vehicle, day offset (null = in 45 minutes), local time, lat, lng, place, address, area, note
      ('Sample: Putrajaya evening cruise', 'both', null, null, 2.93528, 101.68893, 'Dataran Putrajaya (Putra Square)', 'Presint 1, Putrajaya', 'Putrajaya', 'Easy 40 km loop around the lakes. All bikes and cars welcome.'),
      ('Sample: Genting sunrise climb', 'bike', 1, '07:00', 3.35078, 101.79186, 'Genting Sempah (R&R and pass)', 'Lebuhraya Karak, Genting Sempah, Pahang', 'Genting Sempah', 'Up the highlands for sunrise, coffee at the top. Smooth pace, regroup at the toll.'),
      ('Sample: Bukit Tinggi breakfast run', 'both', 2, '08:00', 3.39433, 101.83880, 'Berjaya Hills (Colmar Tropicale)', 'Bukit Tinggi, Bentong, Pahang', 'Bentong', 'Scenic back roads, then a slow breakfast. Cars and bikes both fine.'),
      ('Sample: KLCC night photo meet', 'bike', 3, '21:00', 3.15780, 101.71170, 'Petronas Twin Towers (KLCC)', 'Kuala Lumpur City Centre, Kuala Lumpur', 'KLCC', 'Parking and photos with the towers behind us. No racing.'),
      ('Sample: Broga Hill sunrise convoy', 'car', 4, '05:45', 2.93722, 101.91111, 'Broga village', 'Broga, Semenyih, Selangor', 'Semenyih', 'Early start, meet in the village and convoy to the trailhead. Bring a torch if you plan to hike.'),
      ('Sample: Fraser''s Hill twisties', 'bike', 5, '07:00', 3.71194, 101.73639, 'Fraser''s Hill town', 'Bukit Fraser, Pahang', 'Kuala Kubu Bharu', 'Intermediate riders. Meet at the top, then ride the loop together in groups of five.'),
      ('Sample: Sepang circuit coffee stop', 'car', 6, '09:00', 2.76056, 101.73750, 'Sepang International Circuit', 'Sepang, Selangor', 'Sepang', 'Meet at the circuit, coffee, then a relaxed drive to the coast.'),
      ('Sample: Kuala Selangor sunset ride', 'bike', 8, '16:30', 3.33320, 101.25420, 'Kuala Selangor town', 'Kuala Selangor, Selangor', 'Kuala Selangor', 'Meet in town, coastal road out, seafood after. Back by 9pm.'),
      ('Sample: Shah Alam lake gardens meet', 'both', 10, '17:00', 3.07583, 101.51611, 'Taman Tasik Shah Alam', 'Shah Alam, Selangor', 'Shah Alam', 'Casual meet and chat before a short drive. Newcomers welcome.'),
      ('Sample: Janda Baik cafe convoy', 'car', 12, '08:00', 3.32786, 101.85606, 'Janda Baik', 'Janda Baik, Bentong, Pahang', 'Janda Baik', 'Cool-air drive, riverside cafes. Meet in the village.'),
      ('Sample: Bukit Jalil morning loop', 'bike', 13, '06:30', 3.05467, 101.69117, 'National Stadium Bukit Jalil', 'Bukit Jalil, Kuala Lumpur', 'Bukit Jalil', 'Quick weekend loop before the traffic. Groups by pace.')
    ) as v(title, vehicle, d, t, lat, lng, place, addr, area, note)
  loop
    exact := extensions.st_setsrid(extensions.st_makepoint(s.lng, s.lat), 4326);

    insert into public.rides (organiser_id, title, vehicle_type, starts_at, time_zone, area_label, notes, approx_point, created_at)
    values (
      uid, s.title, s.vehicle::public.vehicle_type,
      case when s.d is null then now() + interval '45 minutes'
           else ((today + s.d) + s.t::time) at time zone 'Asia/Kuala_Lumpur' end,
      'Asia/Kuala_Lumpur', s.area, 'SAMPLE RIDE - not a real ride. ' || s.note,
      extensions.st_snaptogrid(exact, 0.01)::extensions.geography,
      -- Backdated so these don't count toward the 10-new-rides-a-day limit in create_ride.
      now() - interval '2 days'
    )
    returning id into rid;

    insert into public.ride_spots (ride_id, meet_point, place_name, place_address)
    values (rid, exact::extensions.geography, s.place, s.addr);

    insert into public.rsvps (ride_id, user_id) values (rid, uid);
  end loop;
end $$;

-- Needs migration 0007. Makes 6 of the 11 sample rides private so Home and the map are less crowded:
-- you still see them (they are yours) under Rides > Mine, but nobody else's Home or Ride now lists them.
-- To change your already-loaded sample rides without reloading, run just this statement.
update public.rides set visibility = 'private'
where notes like 'SAMPLE RIDE%'
  and title in (
    'Sample: Bukit Tinggi breakfast run',
    'Sample: KLCC night photo meet',
    'Sample: Fraser''s Hill twisties',
    'Sample: Kuala Selangor sunset ride',
    'Sample: Janda Baik cafe convoy',
    'Sample: Bukit Jalil morning loop'
  );
