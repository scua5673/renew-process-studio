select count(*) as posts, count(*) filter (where deleted_at is not null) as trashed,
  count(*) filter (where deleted_at is not null and not hidden) as leaks,
  has_column_privilege('authenticated','public.ps_reading_posts','deleted_at','UPDATE') as authenticated_update,
  has_column_privilege('anon','public.ps_reading_posts','deleted_at','UPDATE') as anon_update,
  has_table_privilege('authenticated','public.ps_reading_posts','DELETE') as hard_delete,
  position('where deleted_at is null' in pg_get_functiondef('public.ps_reading_feed()'::regprocedure))>0 as feed_filters
from public.ps_reading_posts;
