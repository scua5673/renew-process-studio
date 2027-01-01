import {PGlite} from '@electric-sql/pglite'
import {startFixture,openApp,A,COACH,WT,WP} from '../fixtures/team-app.mjs'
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
await db.exec(`create table ps_kv(workspace_id uuid,k text,v text);
alter table ps_members add column role text default 'member';
insert into ps_kv values('${WT}','cs_perms_v1','{"members":{"${A}":{"role":"staff"},"${COACH}":{"role":"staff"}}}');
insert into ps_kv values('${WT}','scout_tool_v1','{"meta":{"color":"#135678","emblem":"data:image/png;base64,AAAA","secret":"private"},"players":[1]}');`)
const baseline=fs.readFileSync('migrations/00000000_baseline.sql','utf8')
for(const name of ['ps_is_owner','ps_team_role']){
 const start=baseline.indexOf('CREATE OR REPLACE FUNCTION public.'+name+'(')
 await db.exec(baseline.slice(start,baseline.indexOf('$function$;',start)+11))
}
const setRole=(uid,role)=>db.query("update ps_kv set v=jsonb_set(v::jsonb,array['members',$1::text,'role'],to_jsonb($2::text))::text where k='cs_perms_v1' and workspace_id=$3",[uid,role,WT])
for(const file of ['20270101_chat_viewed','20270102_club'])await db.exec(fs.readFileSync('migrations/'+file+'.sql','utf8'))
const staff={channel:'staff'}
await call({...staff,body:'비공개',nonce:A,file:'YQ==',filename:'a.txt'})
const result=await call(staff,COACH)
assert.equal(result.rows[0].message,'비공개')
const mid=result.rows[0].id
await call({...staff,op:'read'},COACH)
for(const role of ['player','executive','admin']){
 await setRole(COACH,role)
 for(const req of [staff,{...staff,body:'금지',nonce:COACH},{channel:'general',op:'download',mid},{channel:'general',parent:mid}])
   await assert.rejects(call(req,COACH))
 for(const channel of ['general','files','unread','threads','inbox']){
  const data=await call({channel,query:'비공개'},COACH)
  assert.equal(data.rows.length,0)
  assert.ok(!data.rooms.some(r=>r.code==='staff'))
 }
}
await assert.rejects(call(staff,A,WP))
await db.exec(`set test.uid='${A}';set role authenticated`)
assert.deepEqual((await db.query('select ps_club_brand($1) brand',[WT])).rows[0].brand,{color:'#135678',emblem:'data:image/png;base64,AAAA'})
await assert.rejects(db.query('select ps_club_brand($1)',[WP]))
await db.exec('reset role')
await setRole(COACH,'staff')
await call({channel:'general',body:'공개',nonce:COACH})
const fx=await startFixture({secondCoach:true,channels}),browsers={}
try{
 const pages=[]
 for(const secondCoach of [false,true]){
  const {page}=await openApp(fx,'desktop',{browsers,secondCoach})
  page.setDefaultTimeout(8000)
  await page.locator('#appSeg [data-team-hub]:visible').first().click()
  await page.locator('#chatLaunch').click()
  await page.locator('#teamChat [data-ch="staff"]').click()
  await page.locator('#teamChat article').first().waitFor()
  pages.push(page)
 }
 const [a,b]=pages
 await b.fill('#teamChat textarea','스태프 회의')
 await b.click('#teamChat form button:not([type=button])')
 await b.locator('#teamChat article p').filter({hasText:'스태프 회의'}).first().waitFor()
 await a.bringToFront()
 await a.locator('#teamChat article p').filter({hasText:'스태프 회의'}).first().waitFor({timeout:12000})
 await setRole(A,'player')
 await a.locator('#teamChat article').first().waitFor({state:'detached',timeout:12000})
 assert.equal(await a.locator('#teamChat [data-ch="staff"]').count(),0)
}finally{for(const browser of Object.values(browsers))await browser.close();await fx.close();await db.close()}
console.log('club access OK')
