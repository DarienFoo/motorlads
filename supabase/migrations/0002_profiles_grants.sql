-- Motorlads migration 0002: let signed-in users use the profiles table.
-- Newer Supabase projects no longer grant new tables to the API roles automatically, so
-- without this, every read or write on profiles fails with "permission denied" (42501),
-- even though the RLS policies in 0001 allow it. RLS still decides which rows each rider
-- can see or change. Guests (anon) get no access on purpose.
-- Every future table needs its own explicit grant like this one.
grant select, insert, update on public.profiles to authenticated;

-- Make the API pick up the change straight away.
notify pgrst, 'reload schema';
