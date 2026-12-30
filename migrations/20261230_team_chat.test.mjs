import {PGlite} from '@electric-sql/pglite'
const A='11111111-1111-4111-8111-111111111111',COACH='22222222-2222-4222-8222-222222222222',WT='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',WP='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const db=new PGlite()
await db.exec(`create role authenticated;create role anon;create schema auth;create table auth.users(id uuid primary key);
 insert into auth.users values('${A}'),('${COACH}'),('${WP}'),('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create table ps_members(workspace_id uuid,user_id uuid,name text,primary key(workspace_id,user_id));
create table ps_workspaces(id uuid primary key,kind text);
insert into ps_workspaces values('${WT}','team'),('${WP}','personal');
insert into ps_members values('${WT}','${A}','가상 감독'),('${WT}','${COACH}','가상 코치'),('${WP}','${A}','테스트');`)
await db.exec(fs.readFileSync('migrations/20261230_team_chat.sql','utf8'))
const msg={p_body:'오늘 훈련은 9명입니다. 4 대 4에 중립 한 명으로 할까요?',p_nonce:A}
const channels=(uid,{p_wid=WT,p})=>db.transaction(async tx=>{
 await tx.query("select set_config('test.uid',$1,true)",[uid])
 await tx.exec('set local role authenticated')
 return (await tx.query('select ps_channels($1,$2) as data',[p_wid,JSON.stringify(p)])).rows[0].data
})
const call=(p,uid=A,p_wid=WT)=>channels(uid,{p,p_wid})
const g={channel:'general'}
await call({...g,body:msg.p_body,nonce:A})
await call({...g,body:msg.p_body,nonce:A})
assert.equal((await call(g)).rows.length,1)
const original=(await call(g)).rows[0]
assert.equal(original.message,msg.p_body)
await assert.rejects(call(g,WP),/membership/)
await assert.rejects(call(g,A,WP),/membership/)
await assert.rejects(call({channel:'match',parent:original.id}),/invalid thread/)
await assert.rejects(call({...g,mention:WP}),/invalid mention/)
const other='cccccccc-cccc-4ccc-8ccc-cccccccccccc'
await db.exec(`insert into ps_workspaces values('${other}','team');insert into ps_members values('${other}','${A}','감독');`)
assert.equal((await call({...g,query:'훈련'},A,other)).rows.length,0)
await assert.rejects(call({...g,ack:original.id,checked:true},A,other),/invalid message/)
await assert.rejects(call({...g,parent:original.id},A,other),/invalid thread/)
console.log('DB OK')
const third='dddddddd-dddd-4ddd-8ddd-dddddddddddd'
await db.exec(`insert into ps_members values('${WT}','${third}','팀원 C')`)
const create=kind=>call({...g,op:'create',kind,title:'수비반',users:[COACH]})
const {created:channel}=await create('private')
const priv={channel}
assert.ok(channel)
assert.equal((await call(g,third)).rooms.some(x=>x.code===channel),false)
await assert.rejects(call(priv,third),/invalid room/)
await assert.rejects(call({...priv,mention:third}),/invalid mention/)
await assert.rejects(call({...g,op:'create',kind:'dm',users:[WP]}),/invalid invitation/)
const msg2={...priv,nonce:crypto.randomUUID(),body:'비공개 압박',mention:COACH,filename:'test.txt',file:'YWJj'}
const mid=(await call(msg2)).rows[0].id
assert.equal((await call(msg2)).rows.length,1)
const act=(op,value,uid=A)=>call({...g,mid,op,value},uid)
assert.equal((await call({channel:'inbox'},COACH)).rows[0].id,mid)
assert.equal((await call({...g,query:'비공개'},third)).rows.length,0)
for(const op of ['download','edit','save','delete','emoji','pin','remind','vote'])await assert.rejects(act(op,true,third),/invalid message/)
await assert.rejects(call({...g,ack:mid,checked:true},third),/invalid message/)
assert.equal((await act('download',null,COACH)).attachment.data,'YWJj')
await act('save',true);await act('pin',true);await act('remind',1)
for(const channel of ['saved','later','files','pins']){
 assert.equal((await call({channel})).rows.length,1)
 assert.equal((await call({channel},third)).rows.length,0)
}
assert.equal((await call({channel:'saved'},COACH)).rows.length,0)
assert.equal((await call({channel:'later'},COACH)).rows.length,0)
await assert.rejects(act('edit','x',COACH),/author only/)
await assert.rejects(act('delete',null,COACH),/author only/)
await act('edit','안전하게 수정')
await act('emoji','🔥',COACH)
assert.equal((await call(priv)).rows[0].reactions['🔥'],1)
assert.equal((await call(priv)).rows[0].message,'안전하게 수정')
await call({...priv,op:'mute',value:true},COACH)
assert.equal((await call({channel:'unread'},COACH)).rows.some(x=>x.id===mid),false)
await call({...priv,op:'read'},COACH)
assert.equal((await call({...priv,op:'star',value:true},COACH)).rooms[0].unread,0)
await act('delete')
assert.equal((await call(priv)).rows[0].deleted,true)
assert.equal((await call({channel:'files'})).rows.length,0)
const dm=(await create('dm')).created
assert.equal((await create('dm')).created,dm)
const poll={channel:dm,body:'장소',choices:['실내','실외'],nonce:crypto.randomUUID()}
const pollID=(await call(poll)).rows[0].id
await assert.rejects(call({channel:dm},third),/invalid room/)
for(const value of [1,2,2])await call({...g,op:'vote',mid:pollID,value},COACH)
assert.deepEqual((await call({channel:dm})).rows[0].poll.map(x=>x.count),[0,1])
const group=(await call({...g,op:'create',kind:'dm',users:[COACH,third]})).created
assert.notEqual(group,dm)
assert.ok((await call({channel:group},third)).rooms.some(d=>d.code===group))
await db.exec(`delete from ps_members where user_id='${COACH}';insert into ps_members values('${WT}','${COACH}','재가입')`)
await assert.rejects(call({channel:dm},COACH),/invalid room/)
console.log('PRIVATE / DM / FILE / REACTIONS / POLL / REJOIN OK')
await db.close()
