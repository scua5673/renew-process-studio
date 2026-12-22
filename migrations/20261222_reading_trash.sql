-- The existing admin update policy covers this column. Deleted posts must also be hidden.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
alter table public.ps_reading_posts add column if not exists deleted_at timestamptz;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.ps_reading_posts'::regclass
                 and conname='ps_reading_trash_private') then
    alter table public.ps_reading_posts add constraint ps_reading_trash_private
      check (deleted_at is null or hidden);
  end if;
end $$;
grant update (deleted_at) on public.ps_reading_posts to authenticated;

-- Keep trash out of both old and new clients, including the admin's normal list.
create or replace function public.ps_reading_feed() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('admin',public.ps_is_admin(),'posts',coalesce(jsonb_agg(to_jsonb(f) order by f.number desc),'[]'::jsonb))
 from (select number,speaker,title,topic,source_url,audio_path,seconds,hidden,revision,
        body is not null as written,ceil(length(body)/450.0)::int as minutes
       from public.ps_reading_posts where deleted_at is null) f
$$;
notify pgrst,'reload schema';
commit;
