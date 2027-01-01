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
const fx=await startFixture({secondCoach:true,channels}),browsers={}
try{
 const pages=[]
 for(const secondCoach of [false,true]){
 const {page:p}=await openApp(fx,'desktop',{browsers,secondCoach})
 p.setDefaultTimeout(8000);pages.push(p)
 await p.locator('#appSeg [data-team-hub]:visible').first().click()
 await p.locator('#chatLaunch').click()
 await p.locator('#teamChat article').first().waitFor()
 }
 const [a,b]=pages
 async function say(p,s){await p.fill('#teamChat textarea',s);await p.click('#teamChat form button:not([type=button])');await p.locator('#teamChat article p').filter({hasText:s}).first().waitFor()}
 await say(b,'네. 교대 없이 4분씩 세 세트로 진행하겠습니다.')
 await a.bringToFront()
 await a.locator('#teamChat article').nth(1).waitFor({timeout:12000})
 await say(a,'좋아요. 첫 터치 방향을 같이 봐 주세요.')
 await a.click('.chatReport')
 await a.waitForSelector('#psSupportDialog[open]')
 await a.click('#psSupportDialog .support-close')
 await a.locator('main#teamChat:not([hidden]) article').first().waitFor()
 await a.screenshot({path:'test-results/channels.png'})
 await b.bringToFront()
 await b.locator('#teamChat article').nth(2).waitFor({timeout:12000})
 const click=(p,q)=>p.locator('#teamChat '+q).first().click()
 await click(b,'[data-ch="training"]')
 await b.waitForSelector('#teamChat select option:nth-child(2)',{state:'attached'})
 await b.selectOption('#teamChat select',A)
 await say(b,'오늘 훈련은 17시에 시작합니다. 워밍업 준비 부탁드립니다.')
 await a.bringToFront()
 await click(a,'[data-ch="inbox"]')
 await click(a,'.thread')
 await say(a,'네. 16시 40분까지 미니 골대 두 개 준비하겠습니다.')
 await click(a,'article button')
 await a.waitForSelector('#teamChat article button[aria-pressed=true]')
 await a.screenshot({path:'test-results/thread.png'})
 await b.bringToFront()
 await b.fill('#teamChat input[type=search]','미니 골대')
 await b.getByText('원문과 답글 보기').click()
 await b.waitForSelector('#teamChat article:nth-child(2)')
 assert.equal((await call(g).then(x=>x.rows)).length,3)
 await b.setViewportSize({width:390,height:844})
 await b.waitForTimeout(450)
 assert.ok(await b.locator('#teamChat').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
 await b.screenshot({path:'test-results/phone.png'})
 await db.exec(`delete from ps_members where user_id='${COACH}'`)
 await assert.rejects(call(g,COACH),/membership/)
 await assert.rejects(call({...g,body:'test',nonce:WP},COACH),/membership/)


 await b.locator('#teamChat article').first().waitFor({state:'detached',timeout:12000})
 // A different workspace must not display the old room or an unsent reply.
 await a.bringToFront()
 await a.locator('#teamChat form textarea').fill('공간 전환 전 초안')
 const origin=await a.evaluate(()=>performance.timeOrigin)
 await a.evaluate(id=>{window.PSSync.switchWorkspace(id)},WP)
 await a.waitForFunction(({origin,wp})=>performance.timeOrigin!==origin&&window.PSSync?.activeWs()===wp&&PSSync.dataUnlocked(),{origin,wp:WP},{timeout:45000})
 await a.locator('main#teamChat[hidden]').waitFor({state:'attached'})
 assert.ok(await a.locator('#chatLaunch').isHidden())
 assert.equal(await a.locator('#teamChat article').count(),0)
 assert.equal(await a.locator('#teamChat form textarea').inputValue(),'')
 console.log('CHAT OK')
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();await db.close()}
