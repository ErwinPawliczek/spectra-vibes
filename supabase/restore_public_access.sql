-- Restore public (anon/authenticated) access to Spectra, undoing the lock-down of 2026-12-10.
-- Captured from the live grants before the lock-down:
--   tables in public: anon and authenticated had ALL (SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER)
--   functions in public: EXECUTE for PUBLIC (default), anon, authenticated, service_role
-- Run in the Supabase SQL editor (or via a migration). Safe to run more than once.

-- Tables
grant all on table public.items, public.directions, public.pca_basis, public.query_cache, public.map_clusters
  to anon, authenticated;

-- RPC functions (PUBLIC had EXECUTE, so grant it back to PUBLIC as well)
grant execute on function public.search_items(text, extensions.vector, text, integer) to public, anon, authenticated;
grant execute on function public.match_items(extensions.vector, text, integer) to public, anon, authenticated;
grant execute on function public.item_scores(bigint) to public, anon, authenticated;
grant execute on function public.trend(extensions.vector, text, double precision) to public, anon, authenticated;
grant execute on function public.echoes(bigint, extensions.vector, integer) to public, anon, authenticated;
grant execute on function public.companions(bigint) to public, anon, authenticated;
grant execute on function public.map_points(text) to public, anon, authenticated;
grant execute on function public.search_chips(text[], extensions.vector, text, integer) to public, anon, authenticated;
grant execute on function public.item_trend(bigint) to public, anon, authenticated;
grant execute on function public.sender_companions(bigint, integer) to public, anon, authenticated;
grant execute on function public.item_echoes(bigint, integer, integer) to public, anon, authenticated;
grant execute on function public.item_freq(bigint, double precision) to public, anon, authenticated;
grant execute on function public.rls_auto_enable() to public, anon, authenticated;

-- The vector type lives in schema extensions; make sure the signatures above resolve.
-- (If "type vector does not exist", run: set search_path = public, extensions;  then re-run.)

-- Also needed to bring Spectra fully back (not SQL):
--   1. Redeploy Edge Functions from the repo (both deployed with --no-verify-jwt):
--        supabase functions deploy embed   --no-verify-jwt --project-ref jbaqyhuzqmqsqqrztmee
--        supabase functions deploy rewrite --no-verify-jwt --project-ref jbaqyhuzqmqsqqrztmee
--   2. Re-add the rewrite function's secret (value from Erwin, never commit it):
--        supabase secrets set ANTHROPIC_API_KEY=... --project-ref jbaqyhuzqmqsqqrztmee
--   3. Recreate the pg_cron warm-up job:
--        select cron.schedule('warm-embed', '*/5 * * * *', $$select net.http_get(url := 'https://jbaqyhuzqmqsqqrztmee.supabase.co/functions/v1/embed', headers := '{"apikey":"sb_publishable_nYCKGVI5wfcFEV1c7CHLGQ_XG6-rMN_"}'::jsonb)$$);
--   4. Unpause the Vercel projects spectra and spectra-clean-1796951934.
