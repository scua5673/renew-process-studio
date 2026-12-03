-- ══════════════════════════════════════════════════════════════════════
-- 20261202 · 커뮤니티 «감독» 칸 — 경기 주제 · 팀 명단(3.398)
-- 왜: «내가 감독이라면» — 운영자가 경기(A매치 · 해외 빅매치 · K리그)를 주제로 걸면, 누구나 두 팀 중 한 팀의
--     감독이 되어 미팅 자료를 만들어 올린다. 글은 ps_community 의 한 줄(cat 'manager')이라
--     조회 · 좋아요 · 신고 · 관리자 «글 숨기기»가 그대로 따라온다.
-- 무엇:
--   ① ps_mgr_teams(id, name, color, players) — 팀 명단. 읽기는 누구나, 쓰기는 관리자만.
--      players = [{no, name, pos}] (앞의 11명이 기본 선발) — 공개된 프로 · 대표 선수 이름만 넣는다.
--   ② ps_mgr_matches(id, cat, home, away, kickoff, hidden) — 경기 주제. 읽기는 누구나(숨긴 것은 관리자만), 쓰기는 관리자만.
--   ③ 트리거: cat 'manager' 인 글은 item.mgr = {m: 경기 id, s: 'h'|'a'} 가 있어야 하고,
--      그 경기가 숨겨지지 않았고 킥오프 전일 때만 넣고 고친다(조회 · 좋아요 숫자 · 숨기기는 막지 않는다).
--   ④ 한 사람이 한 경기에 글 하나(지우지 않은 것) — 고쳐 올리기는 같은 줄을 고친다.
-- 재실행 안전. 되돌리기: 20261202_manager_matches.rollback.sql
-- ══════════════════════════════════════════════════════════════════════
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';

DO $preflight$
BEGIN
  IF current_user IN ('anon','authenticated') THEN RAISE EXCEPTION 'manager matches: database administrator required'; END IF;
  IF to_regprocedure('public.ps_is_admin()') IS NULL OR to_regclass('public.ps_community') IS NULL THEN
    RAISE EXCEPTION 'manager matches: expected tables or admin helpers missing';
  END IF;
END
$preflight$;

CREATE TABLE IF NOT EXISTS public.ps_mgr_teams (
  id text PRIMARY KEY CHECK (id ~ '^T[0-9a-z]{6,24}$'),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 30),
  color text NOT NULL DEFAULT '#14213d' CHECK (color ~ '^#[0-9a-f]{6}$'),
  players jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(players) = 'array' AND pg_column_size(players) <= 16000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid DEFAULT auth.uid()
);
CREATE TABLE IF NOT EXISTS public.ps_mgr_matches (
  id text PRIMARY KEY CHECK (id ~ '^G[0-9a-z]{6,24}$'),
  cat text NOT NULL CHECK (cat IN ('a','big','k')),
  home text NOT NULL REFERENCES public.ps_mgr_teams(id),
  away text NOT NULL REFERENCES public.ps_mgr_teams(id),
  kickoff timestamptz NOT NULL,
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid DEFAULT auth.uid(),
  CHECK (home <> away)
);
CREATE INDEX IF NOT EXISTS ps_mgr_matches_kickoff ON public.ps_mgr_matches (kickoff DESC);

ALTER TABLE public.ps_mgr_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ps_mgr_matches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mgr_teams_sel ON public.ps_mgr_teams;
DROP POLICY IF EXISTS mgr_teams_ins ON public.ps_mgr_teams;
DROP POLICY IF EXISTS mgr_teams_upd ON public.ps_mgr_teams;
DROP POLICY IF EXISTS mgr_teams_del ON public.ps_mgr_teams;
CREATE POLICY mgr_teams_sel ON public.ps_mgr_teams FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY mgr_teams_ins ON public.ps_mgr_teams FOR INSERT TO authenticated WITH CHECK (public.ps_is_admin());
CREATE POLICY mgr_teams_upd ON public.ps_mgr_teams FOR UPDATE TO authenticated USING (public.ps_is_admin()) WITH CHECK (public.ps_is_admin());
CREATE POLICY mgr_teams_del ON public.ps_mgr_teams FOR DELETE TO authenticated USING (public.ps_is_admin());
DROP POLICY IF EXISTS mgr_matches_sel ON public.ps_mgr_matches;
DROP POLICY IF EXISTS mgr_matches_ins ON public.ps_mgr_matches;
DROP POLICY IF EXISTS mgr_matches_upd ON public.ps_mgr_matches;
DROP POLICY IF EXISTS mgr_matches_del ON public.ps_mgr_matches;
CREATE POLICY mgr_matches_sel ON public.ps_mgr_matches FOR SELECT TO anon, authenticated USING (NOT hidden OR public.ps_is_admin());
CREATE POLICY mgr_matches_ins ON public.ps_mgr_matches FOR INSERT TO authenticated WITH CHECK (public.ps_is_admin());
CREATE POLICY mgr_matches_upd ON public.ps_mgr_matches FOR UPDATE TO authenticated USING (public.ps_is_admin()) WITH CHECK (public.ps_is_admin());
CREATE POLICY mgr_matches_del ON public.ps_mgr_matches FOR DELETE TO authenticated USING (public.ps_is_admin());
REVOKE ALL ON public.ps_mgr_teams, public.ps_mgr_matches FROM anon, authenticated;
GRANT SELECT (id, name, color, players, updated_at) ON public.ps_mgr_teams TO anon, authenticated;
GRANT SELECT (id, cat, home, away, kickoff, hidden, created_at) ON public.ps_mgr_matches TO anon, authenticated;
GRANT INSERT (id, name, color, players), UPDATE (name, color, players, updated_at), DELETE ON public.ps_mgr_teams TO authenticated;
GRANT INSERT (id, cat, home, away, kickoff, hidden), UPDATE (cat, home, away, kickoff, hidden), DELETE ON public.ps_mgr_matches TO authenticated;

-- 앱이 «경기 걸기 · 팀 명단» 단추를 보일지 묻는다(권한 판정은 위 정책이 한다)
CREATE OR REPLACE FUNCTION public.ps_mgr_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$ SELECT auth.uid() IS NOT NULL AND public.ps_is_admin() IS TRUE $$;
REVOKE ALL ON FUNCTION public.ps_mgr_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ps_mgr_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.ps_mgr_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_m text; v_s text;
BEGIN
  IF NEW.cat IS DISTINCT FROM 'manager' THEN
    IF TG_OP = 'UPDATE' AND OLD.cat = 'manager' THEN RAISE EXCEPTION 'manager post keeps its category' USING ERRCODE = '42501'; END IF;
    RETURN NEW;
  END IF;
  v_m := NEW.item->'mgr'->>'m'; v_s := NEW.item->'mgr'->>'s';
  IF v_m IS NULL OR v_s IS NULL OR v_s NOT IN ('h','a') THEN RAISE EXCEPTION 'manager post needs a match and a side' USING ERRCODE = '23514'; END IF;
  IF TG_OP = 'UPDATE' AND OLD.cat = 'manager' AND (OLD.item->'mgr'->>'m') IS DISTINCT FROM v_m THEN
    RAISE EXCEPTION 'manager post keeps its match' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.ps_mgr_matches g WHERE g.id = v_m AND NOT g.hidden AND g.kickoff > now()) THEN
    RAISE EXCEPTION 'match closed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.ps_mgr_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS ps_mgr_guard ON public.ps_community;
CREATE TRIGGER ps_mgr_guard BEFORE INSERT OR UPDATE OF cat, owner, item, title, summary, thumb ON public.ps_community
  FOR EACH ROW EXECUTE FUNCTION public.ps_mgr_guard();

CREATE UNIQUE INDEX IF NOT EXISTS ps_community_mgr_one ON public.ps_community (owner, ((item->'mgr'->>'m')))
  WHERE cat = 'manager' AND NOT deleted;
CREATE INDEX IF NOT EXISTS ps_community_mgr_match ON public.ps_community (((item->'mgr'->>'m')))
  WHERE cat = 'manager';
COMMIT;
