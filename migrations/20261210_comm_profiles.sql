-- ══════════════════════════════════════════════════════════════════════
-- 20261210 · 커뮤니티 «프로필» 칸 — 팀을 찾는 선수 · 자리를 찾는 코치
-- 왜: 프로필 앱(3.280)은 만든 기기에만 저장된다. 그 한 장을 골라 커뮤니티에 올려
--     감독 · 스카우트가 훑어볼 수 있게 한다(사용자 12/10 «커뮤니티에 본인 프로필 · 취업할 수 있게»).
-- 무엇:
--   ① ps_comm_profiles — 한 계정에 한 줄(owner 가 기본 키). 계정을 지우면 같이 지워진다.
--      · 생일은 받지 않는다 — 출생 연도(birth_year)만.
--      · 연락처(contact)는 읽기 권한을 주지 않는다. 로그인한 사람이 ps_comm_profile_contact 로 한 건씩 읽는다.
--      · 올리거나 고칠 때마다 서버가 «지금부터 90일»로 expires_at 을 다시 적는다. 지나면 목록에서 내려간다(주인에게는 보인다).
--   ② 읽기: 누구나 — 숨기지 않았고 기간이 남은 줄. 주인 · 관리자는 자기 줄 · 모든 줄.
--      쓰기: 로그인한 주인만 자기 줄. 숨김 칸 · 주인 · 날짜 칸은 앱 계정이 못 바꾼다(칸 권한 + 트리거).
--   ③ 신고: 기존 ps_comm_reports 에 pub_id 'pf:<owner>' 로 쌓인다(표는 그대로).
--      ps_admin_comm_profile_hide(pub_id, hidden, reason) — 관리자 «프로필 숨기기» · 되살리기. ps_admin_actions 에 남긴다.
-- 재실행 안전. 되돌리기: 20261210_comm_profiles.rollback.sql
-- ══════════════════════════════════════════════════════════════════════
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';

DO $preflight$
BEGIN
  IF current_user IN ('anon','authenticated') THEN RAISE EXCEPTION 'comm profiles: database administrator required'; END IF;
  IF to_regprocedure('public.ps_is_admin()') IS NULL OR to_regclass('public.ps_comm_reports') IS NULL OR to_regclass('public.ps_admin_actions') IS NULL THEN
    RAISE EXCEPTION 'comm profiles: expected tables or admin helpers missing';
  END IF;
END
$preflight$;

CREATE TABLE IF NOT EXISTS public.ps_comm_profiles (
  owner uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('player','coach')),
  status text NOT NULL DEFAULT 'seek' CHECK (status IN ('seek','open')),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 40),
  role text NOT NULL DEFAULT '' CHECK (char_length(role) <= 80),
  team text NOT NULL DEFAULT '' CHECK (char_length(team) <= 80),
  want text NOT NULL DEFAULT '' CHECK (char_length(want) <= 60),
  regions text[] NOT NULL CHECK (cardinality(regions) BETWEEN 1 AND 3 AND char_length(array_to_string(regions,',')) <= 40),
  birth_year integer CHECK (birth_year BETWEEN 1940 AND 2030),
  body jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(body) = 'object' AND pg_column_size(body) <= 12000),
  photo text NOT NULL DEFAULT '' CHECK (photo = '' OR (photo ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' AND char_length(photo) <= 90000)),
  contact text NOT NULL DEFAULT '' CHECK (char_length(contact) <= 160),
  has_contact boolean GENERATED ALWAYS AS (btrim(contact) <> '') STORED,
  consent boolean NOT NULL CHECK (consent),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '90 days'),
  hidden_at timestamptz,
  hidden_by uuid,
  hidden_reason text
);
CREATE INDEX IF NOT EXISTS ps_comm_profiles_live ON public.ps_comm_profiles (updated_at DESC) WHERE hidden_at IS NULL;

-- 앱 계정이 올리거나 고칠 때: 주인은 늘 자기 자신 · 날짜는 서버가 적는다 · 숨김 칸은 그대로 둔다
CREATE OR REPLACE FUNCTION public.ps_comm_profile_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF current_setting('ps.comm_profile_moderation', true) = 'on' THEN RETURN NEW; END IF;
  IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='login_required'; END IF;
  NEW.owner := auth.uid();
  NEW.updated_at := clock_timestamp();
  NEW.expires_at := clock_timestamp() + interval '90 days';
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := clock_timestamp(); NEW.hidden_at := NULL; NEW.hidden_by := NULL; NEW.hidden_reason := NULL;
  ELSE
    NEW.created_at := OLD.created_at; NEW.hidden_at := OLD.hidden_at; NEW.hidden_by := OLD.hidden_by; NEW.hidden_reason := OLD.hidden_reason;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.ps_comm_profile_guard() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER ps_comm_profile_guard_t BEFORE INSERT OR UPDATE ON public.ps_comm_profiles
  FOR EACH ROW EXECUTE FUNCTION public.ps_comm_profile_guard();

ALTER TABLE public.ps_comm_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS comm_profiles_sel ON public.ps_comm_profiles;
DROP POLICY IF EXISTS comm_profiles_ins ON public.ps_comm_profiles;
DROP POLICY IF EXISTS comm_profiles_upd ON public.ps_comm_profiles;
DROP POLICY IF EXISTS comm_profiles_del ON public.ps_comm_profiles;
CREATE POLICY comm_profiles_sel ON public.ps_comm_profiles FOR SELECT TO anon, authenticated
  USING ((hidden_at IS NULL AND expires_at > now()) OR owner = auth.uid() OR public.ps_is_admin());
CREATE POLICY comm_profiles_ins ON public.ps_comm_profiles FOR INSERT TO authenticated WITH CHECK (owner = auth.uid());
CREATE POLICY comm_profiles_upd ON public.ps_comm_profiles FOR UPDATE TO authenticated USING (owner = auth.uid()) WITH CHECK (owner = auth.uid());
CREATE POLICY comm_profiles_del ON public.ps_comm_profiles FOR DELETE TO authenticated USING (owner = auth.uid());
REVOKE ALL ON public.ps_comm_profiles FROM anon, authenticated;
GRANT SELECT (owner, kind, status, name, role, team, want, regions, birth_year, body, photo, has_contact, created_at, updated_at, expires_at, hidden_at) ON public.ps_comm_profiles TO anon, authenticated;
GRANT INSERT (kind, status, name, role, team, want, regions, birth_year, body, photo, contact, consent) ON public.ps_comm_profiles TO authenticated;
GRANT UPDATE (kind, status, name, role, team, want, regions, birth_year, body, photo, contact, consent) ON public.ps_comm_profiles TO authenticated;
GRANT DELETE ON public.ps_comm_profiles TO authenticated;

-- 연락처 한 건: 로그인한 사람만. 보이는 줄(또는 자기 줄)의 것만 준다
CREATE OR REPLACE FUNCTION public.ps_comm_profile_contact(p_owner uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='login_required'; END IF;
  SELECT contact INTO v FROM public.ps_comm_profiles
    WHERE owner = p_owner AND ((hidden_at IS NULL AND expires_at > now()) OR owner = auth.uid());
  RETURN coalesce(v, '');
END $$;
REVOKE ALL ON FUNCTION public.ps_comm_profile_contact(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ps_comm_profile_contact(uuid) TO authenticated;

-- 관리자: 프로필 숨기기 · 되살리기(pub_id = 'pf:<owner>' — 신고함의 pub_id 그대로)
CREATE OR REPLACE FUNCTION public.ps_admin_comm_profile_hide(p_pub_id text, p_hidden boolean, p_reason text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE actor uuid := auth.uid(); who uuid; reason text := nullif(btrim(coalesce(p_reason,'')),''); closed integer := 0; hid timestamptz;
BEGIN
  IF actor IS NULL OR public.ps_is_admin() IS NOT TRUE THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='admin_required'; END IF;
  IF p_hidden IS NULL OR p_pub_id IS NULL OR p_pub_id !~ '^pf:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='invalid_request'; END IF;
  IF reason IS NOT NULL AND char_length(reason) > 200 THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='reason_too_long'; END IF;
  who := substr(p_pub_id, 4)::uuid;
  PERFORM 1 FROM public.ps_comm_profiles WHERE owner = who FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='PT404', MESSAGE='post_not_found'; END IF;
  PERFORM set_config('ps.comm_profile_moderation', 'on', true);
  IF p_hidden THEN
    UPDATE public.ps_comm_profiles SET hidden_at = coalesce(hidden_at, clock_timestamp()), hidden_by = actor, hidden_reason = reason WHERE owner = who RETURNING hidden_at INTO hid;
    UPDATE public.ps_comm_reports SET resolved_at = clock_timestamp(), resolved_by = actor WHERE pub_id = p_pub_id AND resolved_at IS NULL;
    GET DIAGNOSTICS closed = ROW_COUNT;
  ELSE
    UPDATE public.ps_comm_profiles SET hidden_at = NULL, hidden_by = NULL, hidden_reason = NULL WHERE owner = who;
  END IF;
  PERFORM set_config('ps.comm_profile_moderation', 'off', true);
  INSERT INTO public.ps_admin_actions(admin_id, action, workspace_id, target_id, meta)
    VALUES (actor, CASE WHEN p_hidden THEN 'community_profile_hide' ELSE 'community_profile_unhide' END, NULL, p_pub_id, jsonb_build_object('reason', reason, 'reports_closed', closed));
  RETURN jsonb_build_object('pub_id', p_pub_id, 'hidden_at', hid, 'reports_closed', closed);
END $$;
REVOKE ALL ON FUNCTION public.ps_admin_comm_profile_hide(text, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ps_admin_comm_profile_hide(text, boolean, text) TO authenticated;
COMMIT;
