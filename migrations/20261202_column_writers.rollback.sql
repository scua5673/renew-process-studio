-- 20261202 · 커뮤니티 «칼럼» 필진 되돌리기. 칼럼 글(ps_community cat 'column')은 지우지 않는다.
BEGIN;
DROP TRIGGER IF EXISTS ps_column_guard ON public.ps_community;
DROP FUNCTION IF EXISTS public.ps_column_guard();
DROP FUNCTION IF EXISTS public.ps_admin_column_writer(text, text, boolean);
DROP TABLE IF EXISTS public.ps_column_writers;
COMMIT;
