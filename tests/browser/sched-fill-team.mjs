import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
// 빈 날 «일정 ＋» → «팀 공통» → «훈련»이 A팀 세션이 되던 것(studio/schedule-fill-team.js). 팀 공통 · 한 팀 · 여러 팀이 종류를 고른 뒤에도 그대로인지 실제 누름으로 본다.
const require=createRequire(import.meta.url),pw=require(process.env.PS_PLAYWRIGHT_MODULE||'playwright'),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),serve=require('../fixtures/session-team-page.cjs')(root),engine=process.env.PS_BROWSER_ENGINE||'chromium';
const browser=await pw[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PS_CHROME_PATH||pw.chromium.executablePath()}:{})});
try{
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1180,height:820},hasTouch:true});await context.route('**/*',r=>{if(new URL(r.request().url()).origin!=='https://session-team.invalid')return r.abort();const data=serve(r.request().url());return r.fulfill(data||{status:404,body:''});});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('https://session-team.invalid/studio/process.html?mode=week',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'＋ 세션 추가',exact:true}).first().waitFor();
 // 수 · 목 · 금을 «아직 아무것도 없는 날»로(«일정 ＋»가 보인다)
 await page.evaluate(()=>{const team=JSON.parse(localStorage.getItem('scout_tool_v1'));team.meta.level='elem';localStorage.setItem('scout_tool_v1',JSON.stringify(team));[2,3,4].forEach(i=>{week[i].board={};week[i].trainings=[];});save();syncViews(false);});
 const sheet=page.locator('#sheet'),open=async di=>{const b=page.locator('button:visible',{hasText:/^일정 ＋$/}).and(page.locator('[onclick*="('+di+'"]'));await b.first().tap();await sheet.locator('#wfSec-grp').waitFor();};
 const grpBtn=name=>sheet.locator('#wfSec-grp').getByRole('button',{name,exact:true}),kind=name=>sheet.locator('#wfSec-kind').getByRole('button',{name,exact:true});
 const state=di=>page.evaluate(di=>({n:week[di].trainings.length,grp:week[di].trainings[0]&&('grp' in week[di].trainings[0]?[].concat(week[di].trainings[0].grp):null),sched:week[di].board&&week[di].board.sched,
   label:document.querySelector('#sheet #wfSec-grp .cnt')?.textContent,on:[...document.querySelectorAll('#sheet #wfSec-grp .fp.on')].map(b=>b.textContent.trim())}),di);
 // ① 팀 공통
 await open(2);assert.equal(await grpBtn('A팀').getAttribute('class'),'fp on','처음엔 첫 조가 골라져 있다');
 const grade=y=>sheet.locator('#wfSec-years').getByRole('button',{name:y+'학년',exact:true});
 await grade(1).tap();await grade(3).tap();await grade(6).tap();
 await grpBtn('팀 공통').tap();assert.equal(await grpBtn('팀 공통').getAttribute('class'),'fp on');assert.equal((await state(2)).n,0,'고르기만으론 세션이 안 생긴다');
 await kind('훈련').tap();await page.waitForFunction(()=>week[2].trainings.length===1);
 let s=await state(2);assert.deepEqual(s,{n:1,grp:null,sched:'훈련',label:'팀 공통',on:['팀 공통']},'팀 공통이 살아남는다 '+JSON.stringify(s));
 await sheet.getByRole('button',{name:'완료',exact:true}).tap();
 // ② 여러 팀(A팀 + B팀)
 await open(3);assert.equal(await grade(1).getAttribute('aria-pressed'),'false');await grade(2).tap();await grpBtn('B팀').tap();await kind('훈련').tap();await page.waitForFunction(()=>week[3].trainings.length===1);
 s=await state(3);assert.deepEqual(s.grp,['A팀','B팀']);assert.deepEqual(s.on,['A팀','B팀']);await sheet.getByRole('button',{name:'완료',exact:true}).tap();
 // ③ 한 팀(B팀만)
 await open(4);await grpBtn('A팀').tap();await grpBtn('B팀').tap();await kind('훈련').tap();await page.waitForFunction(()=>week[4].trainings.length===1);
 s=await state(4);assert.deepEqual(s.grp,['B팀']);assert.deepEqual(s.on,['B팀']);await sheet.getByRole('button',{name:'완료',exact:true}).tap();
 // 주간 카드의 표시 · 저장 · 새로고침
 const chips=await page.evaluate(()=>[2,3,4].map(di=>week[di].trainings.map(t=>schedGrpList(t,di).map(schedGroupLabel).join(' · ')||'팀 공통')[0]));
 assert.deepEqual(chips,['팀 공통','A팀 · B팀','B팀']);
 await page.waitForFunction(()=>{const w=JSON.parse(localStorage.getItem('process_coach_v1')).weeks[0];return w[2].trainings.length===1&&!('grp' in w[2].trainings[0])&&w[4].trainings.length===1;});
 await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'＋ 세션 추가',exact:true}).first().waitFor();
 assert.deepEqual(await page.evaluate(()=>[2,3,4].map(di=>week[di].trainings[0].grp||null)),[null,['A팀','B팀'],['B팀']]);
 assert.deepEqual(await page.evaluate(()=>[2,3,4].map(di=>week[di].trainings[0].schoolYears||null)),[['1','3','6'],['2'],null]);
 // 경기와 훈련은 서로 다른 일정이다. 시트만 열 때에는 아무것도 만들지 않는다.
 await page.evaluate(()=>{const d=week[5];d.match={opp:'가상 FC',kind:'friendly',time:'15:00',grp:['A팀']};d.board={sched:'경기',time:'15:00'};d.trainings=[];d.groupKinds={'A팀':'OFF','B팀':'OFF'};save();syncViews(false);});
 const matchDay=page.locator('.wks-day.is-match').filter({hasText:'가상 FC'});
 const add=matchDay.locator('.wks-add button');
 assert.equal(await add.count(),1,'경기 당일 훈련 추가');
 await add.tap();
 assert.equal((await state(5)).n,0);
 await sheet.getByRole('button',{name:'세션 만들기'}).tap();
 assert.ok(await sheet.locator('#wfSec-topic').isVisible());
 assert.equal(await sheet.locator('#wfOpp').count(),0);
 await sheet.locator('#wfSec-topic button').first().tap();
 await sheet.locator('.wf-time').tap();
 await sheet.locator('#sesFree').fill('09:30');
 await sheet.getByRole('button',{name:'적용',exact:true}).tap();
 const readMatchDay=()=>page.evaluate(()=>{const d=week[5],t=d.trainings[0];return [d.board.sched,d.match.opp,d.match.time,d.trainings.length,t.time,wksTopicsOf(t).length];});
 const expected=['경기','가상 FC','15:00',1,'09:30',1];
 assert.deepEqual(await readMatchDay(),expected);
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('process_coach_v1')).weeks[0][5].trainings[0]?.time==='09:30');
 await page.reload({waitUntil:'domcontentloaded'});await add.waitFor();
 assert.deepEqual(await readMatchDay(),expected);
 assert.deepEqual(await page.evaluate(()=>[week[5].groupKinds,PSSchedule.groupDay(week[5],'A팀').match?.time]),[{'B팀':'OFF'},'15:00']);
 assert.match(await matchDay.innerText(),/09:30/);
 if(process.env.PS_TEST_OUTPUT){
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:path.join(process.env.PS_TEST_OUTPUT,'match-training.png'),animations:'disabled'});
 }
 await page.evaluate(()=>wksFillPick(5));
 await grpBtn('팀 공통').tap();await kind('훈련').tap();
 assert.deepEqual(await readMatchDay(),['경기','가상 FC','15:00',2,'09:30',1]);
 assert.equal(await page.evaluate(()=>week[5].trainings[1].grp||null),null);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({engine,passed:true,cases:['team-common-survives-kind','multi-team','single-team','reload','morning-training-before-match']}));await context.close();
}finally{await browser.close();}
