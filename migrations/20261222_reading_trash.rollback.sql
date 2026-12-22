-- Retain the timestamps and keep any trashed posts hidden while older clients are in use.
begin;
set local lock_timeout='5s';
revoke update (deleted_at) on public.ps_reading_posts from authenticated;
notify pgrst,'reload schema';
commit;
