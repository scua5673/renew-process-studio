import assert from 'node:assert/strict';
import {startFixture,openApp,ready,SHOTS,WT,A} from './fixtures/team-app.mjs';
import {seoulWeek} from './fixtures/seoul-week.mjs';
const fx=await startFixture(),browsers={},size=process.argv[2]||'desktop';
const key=WT+'|process_coach_v1',schedule=JSON.parse(fx.db.get(key).v);
const {dayIndex}=seoulWeek(),target=schedule.weeks[0][dayIndex];
const tr=(slot,time,title,status)=>({slot,time,place:'1구장',sessionPlan:{title,status},blocks:[],grp:[]});
// Matches in the standard fixture otherwise receive IDs from calendar boot.
for(const [i,days] of Object.entries(schedule.weeks))days[5].mid='match-'+i;
target.rest=false;target.trainings=[
 tr('S3','19:00','보강 훈련',{vp01:'rest',vp04:'injury',vp10:'rehab',vp14:'out',vp15:'rest',vp03:'rest'}),
 tr('S1','09:00','회복 훈련',{vp04:'injury',vp15:'rest'}),
 tr('S2','16:00','팀 훈련',{vp04:'injury',vp10:'rehab',vp15:'rest'})
];
target.board={sched:'훈련',trains:['워밍업','스트레칭','4v4+3','6v6 게임','패스'],trainSlot:['S2','S1','S2','S2','S3'],trainData:[
 {minutes:15,sets:1},{minutes:8},{minutes:5,sets:5,trainingPlan:{id:76,stage:1}},{minutes:10,sets:4,page:{method:'공을 빼앗으면 골대를 공략',coaching:'가까운 골대 확인'}},{minutes:7}]};
fx.db.get(key).v=JSON.stringify(schedule);
fx.db.set(WT+'|cs_team_notice_v1',{workspace_id:WT,k:'cs_team_notice_v1',v:JSON.stringify({items:[{id:'one',text:'오후 훈련에 흰색 조끼와 개인 물병을 챙겨 주세요.',by:'코치',at:Date.now()}]}),cupd:1000,updated_by:A});
let p;
try{
 const app=await openApp(fx,size,{browsers,dark:process.env.DARK==='1',phoneStart:size==='phone'});
 p=app.page;p.setDefaultTimeout(8000);
 p.on('dialog',d=>{console.log('dialog',d.message());d.dismiss()});
 await ready(p);
 const team=async()=>{
  if(size!=='phone')await p.locator('#appSeg [data-team-hub]').click();
  else await p.locator('#teamBottom [data-tb=today]').click();
 };
 if(size!=='phone')await team();
 const f=await(await p.waitForSelector('#fScout')).contentFrame();
 const shot=async n=>{await p.waitForTimeout(380);await p.screenshot({path:SHOTS+'/'+size+'-'+n+'.png'})};
 const home=f.locator('#ckHome'),triggers=home.locator('.pc-trigger');
 await triggers.first().waitFor({timeout:14000});
 await f.waitForFunction(()=>document.querySelectorAll('#ckHome .pc-person').length>=18);
 const show=async i=>{const b=triggers.nth(i);if(await b.getAttribute('aria-expanded')!=='true')await b.click()};
 await show(1);await shot('today');
 assert.equal(await triggers.count(),3);
 const detail=home.locator('.pc-detail:visible');
 assert.equal(await detail.locator('.pc-ready .pc-person').count(),15);
 assert.equal(await detail.locator('.pc-other .pc-person').count(),3);
 assert.equal(await detail.locator('.pc-other .pc-person:visible').count(),0);
 assert.deepEqual(await detail.locator('.pos-at').allTextContents(),['16:00','16:15','16:40']);
 assert.deepEqual(await detail.locator('.pos-sub').allTextContents(),['2','4','5','4']);
 assert.match(await triggers.nth(1).innerText(),/17:20/);
 assert.equal(await detail.locator('img,canvas').count(),0);
 assert.equal(await detail.locator('.pc-blocks .pc-badge').innerText(),'80분');
 assert.deepEqual(await detail.locator('.pc-drill b').allTextContents(),['워밍업','4v4+3','6v6 게임']);
 await detail.locator('.pc-drill-title').nth(1).click();
 await detail.getByText('코칭 포인트',{exact:true}).waitFor();await shot('coaching');
 await show(2);assert.equal(await detail.locator('.pc-ready .pc-person').count(),12);
 await show(0);assert.equal(await detail.locator('.pc-ready .pc-person').count(),16);
 await show(1);await triggers.nth(1).click();assert.equal(await detail.count(),0);await show(1);
 assert.equal(await f.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 assert.deepEqual(JSON.parse(fx.db.get(key).v),schedule);
 console.log(size,'3 sessions retained on read');
 const player=detail.locator('.pc-person[data-player=vp01]'),menu=detail.locator('.pc-status-menu:visible');
 const activate=async el=>size==='desktop'?el.click():el.tap();
 await activate(player);await menu.waitFor();await shot('edit');
 assert.deepEqual(await menu.locator('button').allTextContents(),['훈련','부상','재활','휴식','불참']);
 assert.equal(await menu.locator('[aria-pressed=true]').innerText(),'훈련');
 assert.ok(await menu.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}));
 await p.keyboard.press('Escape');await menu.waitFor({state:'hidden'});
 assert.deepEqual(JSON.parse(fx.db.get(key).v),schedule);
 await activate(detail.locator('.pos-check'));
 assert.equal(await detail.locator('.pc-other .pc-person:visible').count(),3);
 await activate(player);await activate(menu.locator('[data-state=rehab]'));
 await detail.locator('.pc-other [data-player=vp01][data-state=rehab]').waitFor({timeout:16000});
 assert.equal(await p.locator('#fProcess').isVisible(),false);
 assert.equal(await menu.count(),0);
 await shot('changed');
 for(let i=0;i<60&&!JSON.parse(fx.db.get(key).v).weeks[0][dayIndex].trainings.find(x=>x.slot==='S2').sessionPlan.status.vp01;i++)await p.waitForTimeout(200);
 const saved=JSON.parse(fx.db.get(key).v).weeks[0][dayIndex];
 for(const t of target.trainings){
  const prev=t.sessionPlan.status;
  assert.deepEqual(saved.trainings.find(x=>x.slot===t.slot).sessionPlan.status,t.slot==='S2'?{...prev,vp01:'rehab'}:prev);
 }
 assert.deepEqual(saved.board.trains,target.board.trains);
 assert.equal(saved.trainings.find(x=>x.slot==='S2').players,14);
 assert.equal(await detail.locator('.pos-n').textContent(),'14명 / 대상 18명');
 assert.equal(await detail.locator('[data-line=GK] .pos-sub').innerText(),'1');
 assert.equal(await home.locator('.pc-trigger[aria-expanded=true] .pc-bars i[data-state=ok]').count(),14);
 for(const state of ['injury','rest','out','ok']){
   await player.click();await menu.locator('[data-state='+state+']').click();
   await detail.locator('.pc-person[data-player=vp01][data-state='+state+']').waitFor();
   assert.ok(await player.isVisible());
 }
 await show(0);assert.equal(await detail.locator('.pc-ready .pc-person').count(),16);
 await show(1);assert.equal(await detail.locator('.pc-ready .pc-person').count(),15);
 await player.click();await menu.locator('[data-state=rehab]').click();
 await f.waitForFunction(()=>document.querySelector('.pc-trigger[aria-expanded=true] .pc-total b')?.textContent==='14');
 assert.equal(await detail.locator('.pc-ready .pc-person').count(),14);
 // The schedule sync refresh must keep the selected week, even on a cold calendar.
 const toggle=home.locator('.pos-week-toggle');
 if(await toggle.isVisible())await toggle.click();
 await home.locator('.pc-nav button').last().click();
 await home.locator('.pc-date').nth(1).click();
 await player.click();await menu.locator('[data-state=out]').click();
 const nextWeek=()=>JSON.parse(fx.db.get(key).v).weeks[1][1].trainings[0];
 for(let i=0;i<60&&nextWeek().sessionPlan?.status.vp01!=='out';i++)await p.waitForTimeout(200);
 assert.equal(nextWeek().sessionPlan.status.vp01,'out');
 await f.evaluate(()=>window.dispatchEvent(new Event('ps-schedule-source')));
 assert.equal(await f.evaluate(()=>window.__twOff),7);
 assert.equal(await player.getAttribute('data-state'),'out');
 await home.locator('.pc-nav button').nth(1).click();
 await show(1);
 await detail.locator('.pc-actions button').click();
 const input=p.frameLocator('#fProcess').locator('#psSessionRoster [data-player=vp01]');
 await input.waitFor();assert.equal(await input.inputValue(),'rehab');
 assert.deepEqual(app.logs.filter(l=>l.type==='pageerror'),[]);
 console.log('PASS',size,'correct player, selected session only, board intact');
}catch(e){
 console.log(e.stack?.slice(0,580));process.exitCode=1;
 if(p){
  const f=await(await p.locator('#fScout').elementHandle()).contentFrame();
  console.log(await f.evaluate(()=>[document.querySelector('#ckHome')?.className,document.querySelector('#ckHome')?.innerText.slice(0,160),['--c-ink','--c-ok','--c-surface','--c-line'].map(n=>getComputedStyle(document.body).getPropertyValue(n))]));
  await p.screenshot({path:SHOTS+'/'+size+'-error.png'}).catch(()=>{});
 }
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
