-- 20261210 · 커뮤니티 «프로필» 칸 되돌리기. ⚠ 올라온 프로필(ps_comm_profiles)이 모두 지워진다. 신고 줄(ps_comm_reports 의 'pf:…')은 남는다.
BEGIN;
DROP FUNCTION IF EXISTS public.ps_admin_comm_profile_hide(text, boolean, text);
DROP FUNCTION IF EXISTS public.ps_comm_profile_contact(uuid);
DROP TABLE IF EXISTS public.ps_comm_profiles;
DROP FUNCTION IF EXISTS public.ps_comm_profile_guard();
COMMIT;
