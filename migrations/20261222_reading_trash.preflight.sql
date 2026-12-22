select (select count(*) from public.ps_reading_posts) as posts,
 (select relrowsecurity from pg_class where oid='public.ps_reading_posts'::regclass) as rls,
 (select count(*) from information_schema.columns where table_schema='public' and table_name='ps_reading_posts' and column_name='deleted_at') as trash_column,
 (select count(*) from pg_policies where schemaname='public' and tablename='ps_reading_posts' and policyname in ('reading_view','reading_edit','reading_publish')) as policies,
 position('from public.ps_reading_posts) f' in pg_get_functiondef('public.ps_reading_feed()'::regprocedure))>0 as feed_matches;
