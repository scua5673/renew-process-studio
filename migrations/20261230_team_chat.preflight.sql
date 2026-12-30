select to_regclass('public.ps_members') as members, to_regclass('public.ps_workspaces') as workspaces,
 (select count(*) from pg_class where relnamespace='public'::regnamespace and relname in
 ('ps_team_chat','ps_rooms','ps_room_users','ps_message_user','ps_chat_ack','ps_chat_files')) as conflicts,
 to_regprocedure('public.ps_channels(uuid,jsonb)') as existing_rpc;
