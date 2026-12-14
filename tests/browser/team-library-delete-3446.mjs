/* 3.446 — 보관함 «팀 등록»에서 저장한 팀 통째로 지우기(제보 f7a119d2, studio/analysis.html · team-library.js).
   팀을 고르면 «이 팀 삭제» → 확인 → 그 팀만 목록 · 기기 저장 · 작전판 «저장 팀 불러오기»에서 사라진다. 취소하면 그대로, 새로 등록 중인 팀에는 단추가 없다. 합성 팀 fixture 에서만 돈다. */
import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SHOTS} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=engine==='webkit'?'ipad':'desktop';
const fx=await startFixture(),browsers={};
let at='boot';
try{
  const {page}=await openApp(fx,size,{browsers});
  await page.waitForTimeout(2500);
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
  const f=await (await page.waitForSelector('#fBoard')).contentFrame();
  await f.waitForFunction(()=>typeof openAnalysisTeamLibrary==='function'&&window.PSTeamLibrary);
  const A={id:'lib-a',name:'지울 FC',players:[{id:'a1',no:'1',name:'가상 골키퍼',pos:'GK'},{id:'a2',no:'9',name:'가상 공격수',pos:'ST'}]},B={id:'lib-b',name:'남을 FC',players:[{id:'b1',no:'7',name:'가상 윙어',pos:'LW'}]};
  await f.evaluate(async t=>{await psSaveSharedAsync(PSTeamLibrary.key,JSON.stringify(t));},[A,B]);
  await f.evaluate(()=>openAnalysisTeamLibrary());await f.waitForSelector('#alManage');await f.click('#alManage');
  const a=await (await page.waitForSelector('#fAnalysis[src]',{state:'attached'})).contentFrame();
  await a.waitForSelector('#teamList button.team');
  const names=()=>a.evaluate(()=>[...document.querySelectorAll('#teamList button.team strong')].map(x=>x.textContent));
  const stored=()=>a.evaluate(async()=>{const ls=JSON.parse(localStorage.getItem(PSTeamLibrary.key)||'[]'),r=await storage.get(PSTeamLibrary.key),idb=r&&r.value!=null?(typeof r.value==='string'?JSON.parse(r.value):r.value):null;return {ls:ls.map(t=>t.id),idb:idb?idb.map(t=>t.id):null,b:JSON.stringify(ls.find(t=>t.id==='lib-b')||null)};});
  assert.deepEqual(await names(),['지울 FC','남을 FC']);const b0=(await stored()).b;

  at='new-team';   /* 새로 등록 중인 팀에는 단추가 없다 */
  await a.click('#addTeam');await a.waitForSelector('#teamForm:not([hidden])');
  assert.equal(await a.evaluate(()=>document.getElementById('deleteTeam').hidden),true);
  await a.click('#cancelEdit');

  at='cancel';
  await a.locator('#teamList button.team',{hasText:'지울 FC'}).click();await a.waitForSelector('#deleteTeam:not([hidden])');
  const box=await a.evaluate(()=>{const b=document.getElementById('deleteTeam').getBoundingClientRect(),c=document.getElementById('cancelEdit').getBoundingClientRect();return {h:Math.round(b.height),left:b.right<c.left,vis:b.width>0};});
  assert.ok(box.vis&&box.left&&box.h>=30,JSON.stringify(box));
  await a.evaluate(()=>document.getElementById('deleteTeam').scrollIntoView({block:'center'}));await page.waitForTimeout(200);
  await page.screenshot({path:path.join(SHOTS,`team-library-delete-${engine}-${size}-1.png`)});
  /* fixture 가 확인 창을 먼저 닫으므로 이 틀의 confirm 을 바꿔 묻는 글과 답을 정한다 */
  await a.evaluate(()=>{window.__asked='';window.confirm=m=>{window.__asked=String(m);return false;};});
  await a.click('#deleteTeam');await page.waitForTimeout(300);const asked=await a.evaluate(()=>window.__asked);
  assert.match(asked,/«지울 FC» 팀을 삭제할까요\?[\s\S]*선수 2명[\s\S]*되돌릴 수 없습니다/);
  assert.deepEqual(await names(),['지울 FC','남을 FC'],'취소하면 그대로');assert.deepEqual((await stored()).ls,['lib-a','lib-b']);

  at='delete';
  await a.evaluate(()=>{window.confirm=()=>true;});
  await a.click('#deleteTeam');
  await a.waitForFunction(()=>document.getElementById('teamForm').hidden&&document.querySelectorAll('#teamList button.team').length===1,null,{timeout:15000});
  assert.deepEqual(await names(),['남을 FC']);
  assert.equal(await a.evaluate(()=>document.getElementById('emptyEditor').textContent),'«지울 FC» 팀을 삭제했습니다.');
  const s=await stored();assert.deepEqual([s.ls,s.idb,s.b],[['lib-b'],['lib-b'],b0],'그 팀만 · 기기 저장소 둘 다 · 다른 팀은 글자 그대로');
  assert.equal(await a.evaluate(()=>window.psHasPending()),false);
  await page.screenshot({path:path.join(SHOTS,`team-library-delete-${engine}-${size}-2.png`)});

  at='reload';
  await a.locator('#teamList button.team',{hasText:'남을 FC'}).click();await a.waitForSelector('#deleteTeam:not([hidden])');
  assert.equal(await a.evaluate(()=>document.getElementById('emptyEditor').textContent),'팀을 선택하거나 새 팀을 등록하세요.','안내 글은 원래대로');
  await a.click('#cancelEdit');
  assert.deepEqual(await f.evaluate(()=>PSTeamLibrary.parse(localStorage.getItem(PSTeamLibrary.key)).map(t=>t.name)),['남을 FC'],'작전판 «저장 팀 불러오기»도 같은 목록');
  console.log(JSON.stringify({passed:true,engine,size}));
}catch(e){console.error('[team-library-delete-3446] failed at '+at);console.error(e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close().catch(()=>{});}
