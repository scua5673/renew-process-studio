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

 const {page:a}=await openApp(fx,'desktop',{browsers})
 a.setDefaultTimeout(10000)
 a.on('pageerror',e=>console.log(e.message.slice(0,160)))
 await a.locator('#appSeg [data-team-hub]:visible').first().click()
 await a.locator('#chatLaunch').click()
 const panel=a.locator('#teamChat'),modal=a.locator('#connectAction')
 const click=async(text,scope=panel)=>scope.getByRole('button',{name:text,exact:true}).first().click()
 const ready=()=>a.waitForFunction(()=>!document.querySelector('#teamChat form textarea').disabled&&document.querySelector('#teamChat footer').textContent.includes('최근'))
 await click('＋ 새 대화')
 await modal.locator('select').selectOption('private')
 await modal.locator('input:not([type=checkbox])').fill('주말 경기 준비')
 await modal.locator('input[type=checkbox]').check()
 await click('대화 열기',modal)
 await panel.locator('.topic b').filter({hasText:'주말 경기 준비'}).waitFor()
 await ready()
 console.log('Private room OK')
 const input=panel.locator('form textarea')
 const say=async msg=>{await input.fill(msg);await input.press('Enter');await ready()}
 await say('이번 토요일 상대가 전방 압박을 시작하면 **중앙으로 돌아 나오는 장면**을 함께 봅시다.')
 await click('나중에 보기',panel.locator('article').first());await ready()
 await click('고정');await ready()
 await click('☺ 반응');await click('🔥',modal);await ready()
 await click('투표',panel.locator('form'))
 await modal.locator('input').fill('경기 전 미팅은 몇 시가 좋을까요?')
 await modal.locator('textarea').fill('오전 9시\n오전 9시 30분\n오전 10시')
 await click('투표 보내기',modal)
 await panel.locator('.choices button').nth(1).click()
 await panel.locator('.choices button[aria-pressed=true]').waitFor()
 await panel.locator('form input[type=file]').setInputFiles({name:'전술메모.txt',mimeType:'text/plain',buffer:Buffer.from('테스트 안내')})
 await panel.locator('.attached button').waitFor()
 await say('훈련 메모도 같이 보냅니다.')
 const downloaded=a.waitForEvent('download')
 await click('↓ 전술메모.txt')
 assert.equal(fs.readFileSync(await (await downloaded).path(),'utf8'),'테스트 안내')
 await ready()
 await click('즐겨찾기');await ready()
 await a.screenshot({path:'test-results/workspace.png'})
 console.log('Poll, attachment, star, pin OK')
 await click('•••',panel.locator('article').first());await click('메시지 수정',modal)
 await modal.locator('textarea').fill('수정한 전술 메모')
 await click('수정',modal)
 await panel.getByText('수정한 전술 메모').waitFor()
 await click('•••',panel.locator('article').first());await click('1분 후 다시 알림',modal)
 await ready()
 await click('알림 예약')
 await panel.getByText('수정한 전술 메모').waitFor()
 await click('•••',panel.locator('article').first());await click('메시지 삭제',modal);await click('삭제',modal)
 await panel.locator('article').first().waitFor({state:'detached'})
 await click('＋ 새 대화')
 await modal.locator('select').selectOption('dm')
 await modal.locator('input[type=checkbox]').check()
 await click('대화 열기',modal)
 await panel.locator('.topic b').filter({hasText:'가상 코치'}).waitFor()
 await ready()
 await say('오늘 경기 미팅 전에 연락 주세요.')
 await panel.locator('article').first().waitFor()
 console.log('Edit, reminder, delete, DM OK')
} catch(e){const p=Object.values(browsers)[0]?.contexts()[0]?.pages()[0];if(p)await p.screenshot({path:'test-results/debug.png'});throw e
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();await db.close()}
