begin;
create table public.ps_team_chat (
 id bigint generated always as identity primary key,
 wid uuid not null references public.ps_workspaces(id) on delete cascade,
 sender uuid not null references auth.users(id) on delete cascade, nonce uuid not null,
 channel text not null default 'general',
 parent bigint references public.ps_team_chat(id) on delete set null,
 mention uuid references auth.users(id) on delete set null,
 body text not null check (length(body) between 1 and 1000 and body ~ '[^[:space:]]'),
 sent_at timestamptz not null default now(),
 unique(wid,sender,nonce)
);
create index ps_team_chat_recent on public.ps_team_chat(wid,id desc);
alter table public.ps_team_chat enable row level security;
revoke all on public.ps_team_chat from public,anon,authenticated;
create index chat_channel_idx on public.ps_team_chat(wid,channel,parent,id desc);
create index chat_mention_idx on public.ps_team_chat(wid,mention,id desc);
create table public.ps_chat_ack(
 mid bigint references public.ps_team_chat(id) on delete cascade,
 member uuid not null references auth.users(id) on delete cascade,primary key(mid,member)
);
alter table public.ps_chat_ack enable row level security;
revoke all on public.ps_chat_ack from public,anon,authenticated;
create index ps_chat_sender_time on public.ps_team_chat(wid,sender,sent_at desc);
create table public.ps_rooms(
 wid uuid references public.ps_workspaces on delete cascade,
 code text, title text not null check(length(btrim(title)) between 1 and 40),
 kind text not null check(kind in ('open','private','dm')), creator uuid references auth.users(id) on delete set null,
 primary key(wid,code)
);
create table public.ps_room_users(
 wid uuid,code text,uid uuid, invited boolean not null default false,
 starred boolean default false, muted boolean default false, seen bigint default 0,
 primary key(wid,code,uid),
 foreign key(wid,code) references public.ps_rooms on delete cascade,
 foreign key(wid,uid) references public.ps_members(workspace_id,user_id) on delete cascade
);
create table public.ps_message_user(
 mid bigint references public.ps_team_chat on delete cascade,uid uuid references auth.users(id) on delete cascade,
 saved boolean default false, emoji text, vote int, remind timestamptz,
 primary key(mid,uid)
);
create table public.ps_chat_files(
 mid bigint primary key references public.ps_team_chat on delete cascade,
 filename text check(length(filename) between 1 and 160), payload bytea not null check(octet_length(payload) between 1 and 2097152)
);
alter table public.ps_rooms enable row level security;
alter table public.ps_room_users enable row level security;
alter table public.ps_message_user enable row level security;
alter table public.ps_chat_files enable row level security;
revoke all on public.ps_rooms,public.ps_room_users,public.ps_message_user,public.ps_chat_files from public,anon,authenticated;
alter table public.ps_team_chat
 add column pinned boolean default false, add column edited timestamptz,
 add column removed boolean default false, add column choices text[];
-- Public beta: all chat operations check current team membership.
create function public.ps_channels(p_wid uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); ch text:=p->>'channel'; root_id bigint:=(p->>'parent')::bigint;
 target uuid:=(p->>'mention')::uuid; term text:=btrim(coalesce(p->>'query',''));
 op text:=p->>'op'; item bigint:=coalesce(p->>'mid',p->>'ack')::bigint;
 visible text[]; recipients uuid[]; newcode text; newkind text:=p->>'kind';
 entry public.ps_team_chat%rowtype; opts text[]; inserted bigint;
 result jsonb; directory jsonb; people jsonb; attachment jsonb;
begin
 perform 1 from public.ps_members m join public.ps_workspaces w on w.id=m.workspace_id
 where w.id=p_wid and w.kind='team' and m.user_id=actor for share of m,w;
 if not found then raise exception 'team membership required' using errcode='42501'; end if;
 if not exists(select 1 from public.ps_rooms where wid=p_wid and code='general') then
  insert into public.ps_rooms(wid,code,title,kind) values
  (p_wid,'general','전체','open'),(p_wid,'training','훈련','open'),
  (p_wid,'match','경기','open'),(p_wid,'tactics','전술','open') on conflict do nothing;
 end if;
 if op='create' then
  if (select count(*) from public.ps_rooms where wid=p_wid and creator=actor)>=100 then raise exception 'room limit'; end if;
  select array_agg(distinct x::uuid order by x::uuid) into recipients
  from jsonb_array_elements_text(p->'users') as q(x) where x::uuid<>actor;
  if newkind in ('private','dm') and (coalesce(cardinality(recipients),0)=0 or exists(
    select 1 from unnest(recipients) u where not exists(select 1 from public.ps_members where workspace_id=p_wid and user_id=u)
  )) then raise exception 'invalid invitation'; end if;
  if newkind='dm' then
   select code into newcode from public.ps_rooms r where wid=p_wid and kind='dm'
    and (select array_agg(uid order by uid) from public.ps_room_users u where u.wid=p_wid and u.code=r.code and invited)
       =(select array_agg(x order by x) from unnest(recipients||actor) x) limit 1;
  end if;
  if newcode is null then
   newcode:=gen_random_uuid()::text;
   insert into public.ps_rooms values(p_wid,newcode,case when newkind='dm' then '다이렉트 메시지' else btrim(p->>'title') end,newkind,actor);
   if newkind<>'open' then
    insert into public.ps_room_users(wid,code,uid,invited) select p_wid,newcode,x,true from unnest(recipients||actor) x;
   end if;
  end if;
  ch:=newcode;
 end if;
 select array_agg(r.code) into visible from public.ps_rooms r left join public.ps_room_users u
 on u.wid=r.wid and u.code=r.code and u.uid=actor where r.wid=p_wid and (r.kind='open' or u.invited);
 if ch is null or not(ch=any(visible) or ch in ('inbox','saved','pins','threads','files','later','unread','mine','polls')) then raise exception 'invalid room'; end if;
 if root_id is not null and not exists(select 1 from public.ps_team_chat where id=root_id and wid=p_wid and channel=ch and parent is null)
 then raise exception 'invalid thread'; end if;
 if target is not null and not exists(select 1 from public.ps_members m join public.ps_rooms r on r.wid=m.workspace_id and r.code=ch
 left join public.ps_room_users u on u.wid=r.wid and u.code=ch and u.uid=target
 where m.workspace_id=p_wid and m.user_id=target and (r.kind='open' or u.invited))
 then raise exception 'invalid mention'; end if;
 if p->>'body' is not null then
  if (select count(*) from public.ps_team_chat c where c.wid=p_wid and c.sender=actor and c.sent_at>now()-interval '1 minute')>=40 then raise exception 'slow down'; end if;
  if not ch=any(visible) then raise exception 'invalid destination'; end if;
  if p->'choices' is not null then
   select array_agg(btrim(x) order by n) into opts from jsonb_array_elements_text(p->'choices') with ordinality q(x,n);
   if coalesce(cardinality(opts),0) not between 2 and 8 or exists(select 1 from unnest(opts) x where x is null or length(x) not between 1 and 60)
    or cardinality(opts)<>(select count(distinct x) from unnest(opts) x) then raise exception 'invalid choices'; end if;
  end if;
  insert into public.ps_team_chat(wid,sender,nonce,body,channel,parent,mention,choices)
  values(p_wid,actor,(p->>'nonce')::uuid,btrim(p->>'body'),ch,root_id,target,opts)
  on conflict(wid,sender,nonce) do nothing returning id into inserted;
  if inserted is not null and p->>'file' is not null then
   if length(p->>'file')>2796204 or coalesce(p->>'filename','') !~* '^[^/]+[.](png|jpe?g|webp|pdf|txt|csv)$' then raise exception 'unsupported attachment'; end if;
   perform pg_advisory_xact_lock(hashtext('ps_chat_files'),hashtext(p_wid::text));
   if (select coalesce(sum(octet_length(f.payload)),0) from public.ps_chat_files f join public.ps_team_chat m on m.id=f.mid where m.wid=p_wid) + octet_length(decode(p->>'file','base64'))>104857600 then raise exception 'attachment quota';end if;
   insert into public.ps_chat_files values(inserted,coalesce(p->>'filename','첨부'),decode(p->>'file','base64'));
  end if;
 end if;
 if item is not null then
  select * into entry from public.ps_team_chat where wid=p_wid and id=item and channel=any(visible) and not removed for update;
  if not found then raise exception 'invalid message'; end if;
  if p->>'ack' is not null then
   if (p->>'checked')::boolean then insert into public.ps_chat_ack values(item,actor) on conflict do nothing;
   else delete from public.ps_chat_ack where mid=item and member=actor; end if;
  elsif op='download' then
   select jsonb_build_object('name',filename,'data',encode(payload,'base64')) into attachment from public.ps_chat_files where mid=item;
  elsif op='pin' then update public.ps_team_chat set pinned=(p->>'value')::boolean where id=item;
  elsif op in ('edit','delete') then
   if entry.sender<>actor then raise exception 'author only'; end if;
   if op='edit' then
    if entry.choices is not null then raise exception 'poll locked'; end if;
    update public.ps_team_chat set body=btrim(p->>'value'),edited=now() where id=item;
   else
    update public.ps_team_chat set removed=true,pinned=false,body='삭제된 메시지',choices=null,mention=null where id=item;
    delete from public.ps_message_user where mid=item;
    delete from public.ps_chat_files where mid=item;
    delete from public.ps_chat_ack where mid=item;
   end if;
  elsif op in ('save','emoji','vote','remind') then
   insert into public.ps_message_user(mid,uid) values(item,actor) on conflict do nothing;
   if op='save' then update public.ps_message_user set saved=(p->>'value')::boolean where mid=item and uid=actor;
   elsif op='emoji' and p->>'value' in ('','👍','🔥','👀','❤️','🙌','⚽') then
    update public.ps_message_user set emoji=nullif(p->>'value','') where mid=item and uid=actor;
   elsif op='vote' and (p->>'value')::int between 0 and cardinality(entry.choices) then
    update public.ps_message_user set vote=nullif((p->>'value')::int,0) where mid=item and uid=actor;
   elsif op='remind' and (p->>'value')::int between 0 and 43200 then
    update public.ps_message_user set remind=now()+nullif((p->>'value')::int,0)*interval '1 minute' where mid=item and uid=actor;
   else raise exception 'invalid action'; end if;
  end if;
 end if;
 if op in ('star','mute','read') and ch=any(visible) then
  insert into public.ps_room_users(wid,code,uid) values(p_wid,ch,actor) on conflict do nothing;
  update public.ps_room_users set
   starred=case when op='star' then (p->>'value')::boolean else starred end,
   muted=case when op='mute' then (p->>'value')::boolean else muted end,
   seen=case when op='read' then coalesce((select max(id) from public.ps_team_chat where wid=p_wid and channel=ch),0) else seen end
   where wid=p_wid and code=ch and uid=actor;
 end if;
 select jsonb_agg(jsonb_build_object('code',r.code,'kind',r.kind,
  'title',case when r.kind='dm' then coalesce((select string_agg(coalesce(nullif(m.name,''),'팀원'),', ' order by m.name)
    from public.ps_room_users d join public.ps_members m on m.workspace_id=d.wid and m.user_id=d.uid
    where d.wid=p_wid and d.code=r.code and d.invited and d.uid<>actor),'상대방 없음') else r.title end,
  'star',coalesce(u.starred,false),'mute',coalesce(u.muted,false),
  'unread',(select count(*) from public.ps_team_chat c where c.wid=p_wid and c.channel=r.code and c.id>coalesce(u.seen,0) and c.sender<>actor and not c.removed)
 ) order by coalesce(u.starred,false) desc,case r.code when 'general' then 1 when 'training' then 2 when 'match' then 3 when 'tactics' then 4 else 5 end,r.title)
 into directory from public.ps_rooms r left join public.ps_room_users u on u.wid=r.wid and u.code=r.code and u.uid=actor
 where r.wid=p_wid and r.code=any(visible);
 select coalesce(jsonb_agg(jsonb_build_object('id',user_id,'name',coalesce(nullif(btrim(name),''),'팀원'),
 'allowed',coalesce((r.kind='open' or u.invited),false)) order by name,user_id),'[]'::jsonb) into people
 from public.ps_members m left join public.ps_rooms r on r.wid=m.workspace_id and r.code=ch
 left join public.ps_room_users u on u.wid=p_wid and u.code=ch and u.uid=m.user_id
 where m.workspace_id=p_wid and m.user_id<>actor;
 with recent as (
  select c.* from public.ps_team_chat c
  left join public.ps_message_user me on me.mid=c.id and me.uid=actor
  left join public.ps_room_users ru on ru.wid=p_wid and ru.code=c.channel and ru.uid=actor
  where c.wid=p_wid and c.channel=any(visible) and
  case when term<>'' then not c.removed and strpos(lower(c.body),lower(term))>0
       when ch='inbox' then c.mention=actor
       when ch='saved' then me.saved
       when ch='later' then me.remind is not null
       when ch='pins' then c.pinned
       when ch='mine' then c.sender=actor and not c.removed
       when ch='polls' then c.choices is not null
       when ch='files' then exists(select 1 from public.ps_chat_files f where f.mid=c.id)
       when ch='threads' then c.parent is not null and not c.removed and (c.sender=actor or exists(select 1 from public.ps_team_chat a where (a.id=c.parent or a.parent=c.parent) and a.sender=actor and a.wid=p_wid and a.channel=c.channel))
       when ch='unread' then c.id>coalesce(ru.seen,0) and c.sender<>actor and not c.removed and not coalesce(ru.muted,false)
       when root_id is not null then c.parent=root_id
       else c.channel=ch and c.parent is null end
  order by c.id desc limit 50
 ), items as (
  select * from recent union all select * from public.ps_team_chat where wid=p_wid and id=root_id and term='' and channel=ch
 )
 select jsonb_agg(jsonb_build_object(
  'id',c.id::text,'channel',c.channel,'parent',c.parent::text,'message',c.body,'created',c.sent_at,
  'author',coalesce(nullif(btrim(m.name),''),'팀원'),'mine',c.sender=actor,'deleted',c.removed,'edited',c.edited,
  'tag',case when c.mention is not null then coalesce(nullif(btrim(t.name),''),'팀원') end,
  'saved',coalesce(me.saved,false),'remind',me.remind,'pinned',c.pinned,'emoji',me.emoji,'vote',me.vote,
  'filename',(select filename from public.ps_chat_files where mid=c.id),
  'reactions',(select jsonb_object_agg(emoji,n) from (select emoji,count(*) n from public.ps_message_user where mid=c.id and emoji is not null group by emoji) e),
  'poll',(select jsonb_agg(jsonb_build_object('text',x,'count',(select count(*) from public.ps_message_user v where v.mid=c.id and v.vote=n)) order by n)
    from unnest(c.choices) with ordinality q(x,n)),
  'replies',(select count(*) from public.ps_team_chat r where r.wid=p_wid and r.parent=c.id),
  'checks',(select count(*) from public.ps_chat_ack a where a.mid=c.id),
  'checked',exists(select 1 from public.ps_chat_ack a where a.mid=c.id and a.member=actor)
 ) order by c.id) into result from items c
 left join public.ps_members m on m.workspace_id=p_wid and m.user_id=c.sender
 left join public.ps_members t on t.workspace_id=p_wid and t.user_id=c.mention
 left join public.ps_message_user me on me.mid=c.id and me.uid=actor;
 return jsonb_build_object('rows',coalesce(result,'[]'::jsonb),'members',people,'rooms',directory,'created',newcode,'attachment',attachment,
 'due',(select count(*) from public.ps_message_user a join public.ps_team_chat c on c.id=a.mid where a.uid=actor and c.wid=p_wid and c.channel=any(visible) and a.remind<=now()));
end $$;
revoke all on function public.ps_channels(uuid,jsonb) from public,anon;
grant execute on function public.ps_channels(uuid,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
select to_regprocedure('public.ps_channels(uuid,jsonb)') is not null as chat_ready,
 has_function_privilege('authenticated','public.ps_channels(uuid,jsonb)','execute') as member_rpc,
 not has_function_privilege('anon','public.ps_channels(uuid,jsonb)','execute') as guest_denied,
 not has_table_privilege('authenticated','public.ps_team_chat','select') as direct_read_denied;
