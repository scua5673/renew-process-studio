select to_regprocedure('public.ps_channels(uuid,jsonb)') is not null as chat_ready,
 has_function_privilege('authenticated','public.ps_channels(uuid,jsonb)','execute') as member_rpc,
 not has_function_privilege('anon','public.ps_channels(uuid,jsonb)','execute') as guest_denied,
 not has_table_privilege('authenticated','public.ps_team_chat','select') as direct_read_denied;
