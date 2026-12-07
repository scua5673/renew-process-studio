-- 3.413 뒤(12/7) — 경기 문서(cs_team_matches_v1) 거절에 «어느 규칙»인지 꼬리표를 붙인다.
-- 판정은 그대로 ps_1644_matches_canonical_ok 가 한다(이 파일은 받는 것 · 거절하는 것을 하나도 바꾸지 않는다).
-- 거절된 뒤에만 ps_1644_matches_reason_tag 가 같은 차례로 다시 따져 ps_kv_denied.reason 끝에 « [r5·I]» 꼴로 적는다.
--   r0a 새 문서가 객체 아님 · r0b 일정 구조 · r0c matches 가 배열 아님 · r1 일정에 같은 mid 둘
--   r2 같은 sourceId 둘 · r3d 날짜 · r3t 시간 · r3o 상대 · r4 일정 경기 줄을 말없이 뺌
--   r5 일정에도 OLD 에도 없는 sched:* 줄 · ex 검사 중 예외 · ok? 다시 따지니 통과(경합)
--   뒤의 I/U = INSERT/UPDATE, r3*·r5 는 «:걸린 줄 수» 도.
-- 보기: select reason, at from ps_kv_denied where k='cs_team_matches_v1' order by at desc;

create or replace function public.ps_1644_matches_reason_tag(p_op text, p_old_doc jsonb, p_new_doc jsonb, p_schedule_doc jsonb)
returns text
language plpgsql
stable
set search_path to 'pg_catalog', 'public'
as $fn$
declare
  old_matches jsonb;
  new_matches jsonb;
  hidden_sched jsonb;
  code text := 'ok?';
  cnt integer;
begin
  begin
    if p_new_doc is null or jsonb_typeof(p_new_doc) <> 'object' then
      code := 'r0a';
    elsif not public.ps_1644_schedule_structure_ok(p_schedule_doc) then
      code := 'r0b';
    elsif jsonb_typeof(p_new_doc -> 'matches') <> 'array' then
      code := 'r0c';
    else
      old_matches := case when jsonb_typeof(p_old_doc -> 'matches') = 'array' then p_old_doc -> 'matches' else '[]'::jsonb end;
      new_matches := p_new_doc -> 'matches';
      hidden_sched := case when jsonb_typeof(p_new_doc -> 'hiddenSched') = 'array' then p_new_doc -> 'hiddenSched' else '[]'::jsonb end;

      if exists (
        select 1 from public.ps_1644_schedule_links(p_schedule_doc) l
        group by l.source_id having count(*) > 1
      ) then
        code := 'r1';
      elsif exists (
        select 1 from jsonb_array_elements(new_matches) n(item)
        join public.ps_1644_schedule_links(p_schedule_doc) l on l.source_id = n.item ->> 'sourceId'
        group by n.item ->> 'sourceId' having count(*) > 1
      ) then
        code := 'r2';
      else
        select count(*) into cnt from jsonb_array_elements(new_matches) n(item)
          join public.ps_1644_schedule_links(p_schedule_doc) l on l.source_id = n.item ->> 'sourceId'
          where coalesce(n.item ->> 'date', '') is distinct from l.match_date;
        if cnt > 0 then code := 'r3d:' || cnt;
        else
          select count(*) into cnt from jsonb_array_elements(new_matches) n(item)
            join public.ps_1644_schedule_links(p_schedule_doc) l on l.source_id = n.item ->> 'sourceId'
            where btrim(coalesce(n.item ->> 'time', '')) is distinct from l.match_time;
          if cnt > 0 then code := 'r3t:' || cnt;
          else
            select count(*) into cnt from jsonb_array_elements(new_matches) n(item)
              join public.ps_1644_schedule_links(p_schedule_doc) l on l.source_id = n.item ->> 'sourceId'
              where l.opponent <> '' and public.ps_1644_schedule_text(n.item ->> 'opponent') is distinct from l.opponent;
            if cnt > 0 then code := 'r3o:' || cnt;
            elsif exists (
              select 1 from jsonb_array_elements(old_matches) o(item)
              join public.ps_1644_schedule_links(p_schedule_doc) l on l.source_id = o.item ->> 'sourceId'
              where not exists (select 1 from jsonb_array_elements(new_matches) n(item) where n.item ->> 'sourceId' = l.source_id)
                and not exists (select 1 from jsonb_array_elements(hidden_sched) h(item) where h.item ->> 'sid' = l.source_id)
            ) then
              code := 'r4';
            else
              select count(*) into cnt from jsonb_array_elements(new_matches) n(item)
                where coalesce(n.item ->> 'sourceId', '') like 'sched:%'
                  and not exists (select 1 from public.ps_1644_schedule_links(p_schedule_doc) l where l.source_id = n.item ->> 'sourceId')
                  and not exists (select 1 from jsonb_array_elements(old_matches) o(item) where o.item ->> 'sourceId' = n.item ->> 'sourceId');
              if cnt > 0 then code := 'r5:' || cnt || '/' || jsonb_array_length(new_matches); end if;
            end if;
          end if;
        end if;
      end if;
    end if;
  exception when others then
    code := 'ex';
  end;
  return ' [' || code || '·' || left(coalesce(p_op, '?'), 1) || ']';
exception when others then
  return ' [?]';
end;
$fn$;

revoke all on function public.ps_1644_matches_reason_tag(text, jsonb, jsonb, jsonb) from public, anon, authenticated;

-- 가드 본문은 지금 것을 그대로 읽어 거절 문구 한 곳에만 꼬리표를 잇는다(다른 줄은 글자 그대로).
do $mig$
declare
  d text;
  old_s text := '달라 저장을 보류했습니다 — 먼저 일정을 동기화하세요'');';
  new_s text := '달라 저장을 보류했습니다 — 먼저 일정을 동기화하세요'' || public.ps_1644_matches_reason_tag(tg_op, old_doc, new_doc, schedule_doc));';
begin
  select pg_get_functiondef('public.ps_1644_lineage_guard()'::regprocedure) into d;
  if position('ps_1644_matches_reason_tag' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, old_s, ''))) / length(old_s) <> 1 then
    raise exception 'ps_1644_lineage_guard: 거절 문구 자리를 찾지 못했습니다';
  end if;
  execute replace(d, old_s, new_s);
end;
$mig$;
