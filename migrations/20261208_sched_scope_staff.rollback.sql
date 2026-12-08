-- 3.417 되돌리기 — 일정은 다시 schedEdit 잠금만 본다.
do $mig$
declare
  r record; def text; hit int; new text := 'public.ps_sched_staff_ok(perms, uid)';
begin
  for r in select * from (values
    ('ps_1644_lineage_guard', $a$coalesce(perms ->> 'schedEdit', '') = 'staff'$a$),
    ('ps_kv_team_guard',      $a$coalesce(perms->>'schedEdit','') = 'staff'$a$)
  ) t(fn, old) loop
    select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = r.fn;
    hit := (length(def) - length(replace(def, new, ''))) / length(new);
    if hit <> 1 then raise exception '% : expected 1 place, found %', r.fn, hit; end if;
    execute replace(def, new, r.old);
  end loop;
end $mig$;
drop function if exists public.ps_sched_staff_ok(jsonb, uuid);
