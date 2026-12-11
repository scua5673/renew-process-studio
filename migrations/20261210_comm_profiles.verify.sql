-- 20261210_comm_profiles 확인(읽기 전용)
-- 기대: tbl true · rls true · policies 4 · trig true · contact_sel false · name_sel true · anon_ins false · funcs 3 · contact_auth true · contact_anon false · hide_anon false
select to_regclass('public.ps_comm_profiles') is not null tbl,
       (select relrowsecurity from pg_class where oid='public.ps_comm_profiles'::regclass) rls,
       (select count(*) from pg_policy where polrelid='public.ps_comm_profiles'::regclass) policies,
       exists(select 1 from pg_trigger where tgrelid='public.ps_comm_profiles'::regclass and tgname='ps_comm_profile_guard_t' and tgenabled<>'D') trig,
       has_column_privilege('authenticated','public.ps_comm_profiles','contact','select') contact_sel,
       has_column_privilege('anon','public.ps_comm_profiles','name','select') name_sel,
       has_column_privilege('anon','public.ps_comm_profiles','name','insert') anon_ins,
       (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('ps_comm_profile_guard','ps_comm_profile_contact','ps_admin_comm_profile_hide')) funcs,
       has_function_privilege('authenticated','public.ps_comm_profile_contact(uuid)','execute') contact_auth,
       has_function_privilege('anon','public.ps_comm_profile_contact(uuid)','execute') contact_anon,
       has_function_privilege('anon','public.ps_admin_comm_profile_hide(text,boolean,text)','execute') hide_anon;
