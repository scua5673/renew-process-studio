-- ══════════════════════════════════════════════════════════════════════
-- 20261202 · 커뮤니티 «칼럼» 필진(3.396)
-- 왜: 커뮤니티 «칼럼» 칸은 정한 필진만 쓴다. 칼럼은 ps_community 의 한 줄(cat 'column')이라
--     조회 · 좋아요 · 신고 · 관리자 «글 숨기기»가 그대로 따라오지만, ps_community 는 로그인한 누구나 쓸 수 있다.
-- 무엇:
--   ① ps_column_writers(uid, name) — 필진 표. 읽기는 누구나(앱이 목록을 그 계정으로 거른다), 쓰기 정책 없음.
--   ② 트리거: cat 'column' 인 글은 필진만 넣고 고친다(필진이 아니면 42501 → 앱에 403).
--   ③ 관리자 함수 ps_admin_column_writer(메일, 표시 이름, 넣기/빼기) — ps_admin_actions 에 남긴다.
--      필진에서 빼도 쓴 글은 지우지 않는다(앱 목록에서만 빠진다).
-- 재실행 안전. 되돌리기: 20261202_column_writers.rollback.sql
-- ══════════════════════════════════════════════════════════════════════
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';

DO $preflight$
BEGIN
  IF current_user IN ('anon','authenticated') THEN RAISE EXCEPTION 'column writers: database administrator required'; END IF;
  IF to_regprocedure('public.ps_is_admin()') IS NULL OR to_regclass('public.ps_community') IS NULL
     OR to_regclass('public.ps_admin_actions') IS NULL OR to_regclass('auth.users') IS NULL THEN
    RAISE EXCEPTION 'column writers: expected tables or admin helpers missing';
  END IF;
END
$preflight$;

CREATE TABLE IF NOT EXISTS public.ps_column_writers (
  uid uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 30),
  added_at timestamptz NOT NULL DEFAULT now(),
  added_by uuid
);
ALTER TABLE public.ps_column_writers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS column_writers_sel ON public.ps_column_writers;
CREATE POLICY column_writers_sel ON public.ps_column_writers FOR SELECT TO anon, authenticated USING (true);
REVOKE ALL ON public.ps_column_writers FROM anon, authenticated;
GRANT SELECT (uid, name) ON public.ps_column_writers TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.ps_column_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.cat = 'column' AND NOT EXISTS (SELECT 1 FROM public.ps_column_writers w WHERE w.uid = NEW.owner) THEN
    RAISE EXCEPTION 'column writers only' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.ps_column_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS ps_column_guard ON public.ps_community;
CREATE TRIGGER ps_column_guard BEFORE INSERT OR UPDATE OF cat, owner ON public.ps_community
  FOR EACH ROW EXECUTE FUNCTION public.ps_column_guard();

CREATE OR REPLACE FUNCTION public.ps_admin_column_writer(p_email text, p_name text DEFAULT '', p_on boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_uid uuid;
BEGIN
  IF NOT public.ps_is_admin() THEN RAISE EXCEPTION 'admin only' USING ERRCODE = '42501'; END IF;
  SELECT id INTO v_uid FROM auth.users WHERE lower(email) = lower(btrim(p_email)) LIMIT 1;
  IF v_uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_user'); END IF;
  IF p_on THEN
    INSERT INTO public.ps_column_writers(uid, name, added_by) VALUES (v_uid, left(btrim(coalesce(p_name, '')), 30), auth.uid())
    ON CONFLICT (uid) DO UPDATE SET name = EXCLUDED.name;
  ELSE
    DELETE FROM public.ps_column_writers WHERE uid = v_uid;
  END IF;
  INSERT INTO public.ps_admin_actions(admin_id, action, target_id, meta)
    VALUES (auth.uid(), CASE WHEN p_on THEN 'column_writer_add' ELSE 'column_writer_remove' END, v_uid::text, jsonb_build_object('name', left(btrim(coalesce(p_name, '')), 30)));
  RETURN jsonb_build_object('ok', true, 'uid', v_uid, 'on', p_on);
END
$$;
REVOKE ALL ON FUNCTION public.ps_admin_column_writer(text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ps_admin_column_writer(text, text, boolean) TO authenticated;
COMMIT;
