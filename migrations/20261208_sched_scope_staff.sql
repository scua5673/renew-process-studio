-- 3.417 — 일정 편집: 권한 창에서 «일정»을 개별 지정받은 코칭스태프는 일정 잠금(schedEdit)과 상관없이 편집한다.
-- 제보 d78d27f4: 감독이 코치 셋에게 «일정»을 체크했는데 일정 잠금(운영진만)이 그것을 덮어 채우기가 열리지 않았다.
-- 가드 본문은 손으로 다시 쓰지 않는다 — pg_get_functiondef 로 읽어 조건 한 곳만 바꾼다(한 곳이 아니면 멈춘다).
create or replace function public.ps_sched_staff_ok(perms jsonb, uid uuid)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(perms ->> 'schedEdit', '') = 'staff'
      or coalesce(jsonb_typeof(perms -> 'members' -> (uid::text) -> 'scopes') = 'array'
          and (perms -> 'members' -> (uid::text) -> 'scopes') ? 'schedule', false);
$$;

do $mig$
declare
  r record; def text; hit int;
begin
  for r in select * from (values
    ('ps_1644_lineage_guard', $a$coalesce(perms ->> 'schedEdit', '') = 'staff'$a$),
    ('ps_kv_team_guard',      $a$coalesce(perms->>'schedEdit','') = 'staff'$a$)
  ) t(fn, old) loop
    select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = r.fn;
    hit := (length(def) - length(replace(def, r.old, ''))) / length(r.old);
    if hit <> 1 then raise exception '% : expected 1 place, found %', r.fn, hit; end if;
    execute replace(def, r.old, 'public.ps_sched_staff_ok(perms, uid)');
  end loop;
end $mig$;
