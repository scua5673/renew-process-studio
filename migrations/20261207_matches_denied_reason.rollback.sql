-- 20261207_matches_denied_reason 되돌리기: 가드의 거절 문구에서 꼬리표를 떼고 함수를 지운다.
do $mig$
declare
  d text;
  new_s text := ' || public.ps_1644_matches_reason_tag(tg_op, old_doc, new_doc, schedule_doc));';
begin
  select pg_get_functiondef('public.ps_1644_lineage_guard()'::regprocedure) into d;
  if position(new_s in d) = 0 then return; end if;
  execute replace(d, new_s, ');');
end;
$mig$;
drop function if exists public.ps_1644_matches_reason_tag(text, jsonb, jsonb, jsonb);
