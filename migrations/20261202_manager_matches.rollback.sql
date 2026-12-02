-- 20261202 · 커뮤니티 «감독» 칸 되돌리기. 올라온 미팅 글(ps_community cat 'manager')은 지우지 않는다.
BEGIN;
DROP TRIGGER IF EXISTS ps_mgr_guard ON public.ps_community;
DROP FUNCTION IF EXISTS public.ps_mgr_guard();
DROP FUNCTION IF EXISTS public.ps_mgr_admin();
DROP INDEX IF EXISTS public.ps_community_mgr_one;
DROP INDEX IF EXISTS public.ps_community_mgr_match;
DROP TABLE IF EXISTS public.ps_mgr_matches;
DROP TABLE IF EXISTS public.ps_mgr_teams;
COMMIT;
