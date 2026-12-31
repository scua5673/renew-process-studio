// 3.393 폰보드 «선수 불러오기»: 놓기 › «불러오기» → 오늘 가용인원과 함께 명단(가능만 미리 체크 · 부상 · 재활 · 불참은 흐리게 · «오늘만» 지난 휴식은 가능)
// → 조 · «전부» · 예외 체크 → 우리 팀 토큰에 이름(등번호 같은 자리 · 1번엔 골키퍼) · 모든 장면 · 되돌리기 → 훈련 판(우리 토큰 없음)은 새로 놓임. 선수단 문서는 그대로.
import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SIZES,SHOTS,ready,WT} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture(),browsers={};
for(const s of Object.values(SIZES))s.engine=engine;
const shot=(page,name)=>page.screenshot({path:path.join(SHOTS,'phone-board-roster-'+engine+'-'+name+'.png')});
/* 선수 상태 심기 — 3 부상 · 5 재활 · 7 불참(바꿀 때까지) · 9 휴식(어제까지 = 오늘은 가능) */
const ST={vp03:{status:'injury'},vp05:{status:'rehab'},vp07:{status:'out'},vp09:{status:'rest',statusUntil:'2020-01-01'}};
{const row=fx.db.get(WT+'|scout_tool_v1'),doc=JSON.parse(row.v);
 doc.players.forEach(p=>{if(ST[p.id]){Object.assign(p,ST[p.id]);const r=fx.db.get(WT+'|sq:'+p.id);if(r)r.v=JSON.stringify(Object.assign(JSON.parse(r.v),ST[p.id]));}});
 row.v=JSON.stringify(doc);}
async function frameOf(page){
  const f=await(await page.waitForSelector('#fBoard')).contentFrame();
  await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&window._boardPrivateLoaded&&!window.__boardRestoring&&window.PSPhoneBoard&&window.__psPhoneBoard);
  return f;
}
const model=f=>f.evaluate(()=>{const m=window.__psPhoneBoard.ui().model();return JSON.parse(JSON.stringify({doc:m.doc,hist:m.hist.length}));});
const toastText=f=>f.evaluate(()=>{const t=document.getElementById('phbToast');return t.hidden?'':t.textContent;});
const rows=f=>f.evaluate(()=>[...document.querySelectorAll('#phbRosList .phb-ros')].map(b=>({id:b.getAttribute('data-id'),on:b.getAttribute('aria-pressed')==='true',st:(b.querySelector('em')||{}).textContent||'',h:b.getBoundingClientRect().height})));
const squad=f=>f.evaluate(()=>localStorage.getItem('scout_tool_v1'));
async function openRoster(f){
  for(let i=0;i<40;i++){   /* 선수단 사본이 내려오기 전엔 «읽지 못했습니다» — 열릴 때까지 다시 */
    await f.locator('#phbSub [data-phb="roster"]').tap();
    try{await f.locator('#phbRos').waitFor({state:'visible',timeout:1500});return;}catch(_){await f.page().waitForTimeout(500);}
  }
  throw Error('roster sheet did not open: '+await toastText(f));
}
try{
  const {page}=await openApp(fx,'phone',{browsers,classicMobile:true,examples:false,tilt3d:false});
  await ready(page);
  const f=await frameOf(page);
  await page.locator('#psPhoneBoardBtn').tap();
  await f.locator('#psPhoneBoard').waitFor({state:'visible'});
  await f.waitForFunction(()=>window.__psPhoneBoard.ui().model().listState==='ok');
  /* ── 작전판 11인제 4-3-3 ── */
  await f.locator('[data-phb="new"]').tap();await f.locator('#phbNew').waitFor({state:'visible'});
  await f.locator('#phbSpec [data-v="11"]').tap();await f.locator('#phbForm [data-v="4-3-3"]').tap();await f.locator('[data-phb="new-go"]').tap();
  await f.locator('#phbEdit').waitFor({state:'visible'});
  await f.locator('[data-phb="scene-add"]').tap();   /* 장면 둘 — 이름은 모든 장면에 */
  await f.locator('[data-phb="tool"][data-v="put"]').tap();
  const sub=await f.evaluate(()=>{const b=document.querySelector('#phbSub [data-phb="roster"]').getBoundingClientRect();return {h:b.height,r:b.right,w:innerWidth,over:document.documentElement.scrollWidth>innerWidth};});
  assert.ok(sub.h>=36&&sub.r<=sub.w+0.5&&!sub.over,'«불러오기» fits the options row '+JSON.stringify(sub));
  const before=await squad(f);
  await openRoster(f);
  let r=await rows(f);
  assert.equal(r.length,18,'the whole squad is listed');
  assert.deepEqual(r.filter(x=>!x.on).map(x=>x.id),['vp03','vp05','vp07'],'injured · rehab · absent are not ticked; an expired «오늘만» rest is available');
  assert.deepEqual(r.filter(x=>x.st).map(x=>x.id+x.st),['vp03부상','vp05재활','vp07불참']);
  assert.ok(r.every(x=>x.h>=44),'finger-sized rows');
  assert.match(await f.locator('#phbRosCnt').innerText(),/가능 15 · 부상 1 · 재활 1 · 불참 1/);
  assert.match(await f.locator('#phbRosDay').innerText(),/\d+월 \d+일 가용인원 기준/);
  assert.equal((await f.locator('#phbRosGo').innerText()).trim(),'15명 불러오기');
  const box=await f.evaluate(()=>{const s=document.querySelector('#phbRos .phb-sheet').getBoundingClientRect(),g=document.getElementById('phbRosGo').getBoundingClientRect();return {top:s.top,bottom:g.bottom,h:innerHeight,over:document.querySelector('#phbRos .phb-sheet').scrollWidth>innerWidth};});
  assert.ok(box.top>=0&&box.bottom<=box.h&&!box.over,'the sheet and its button stay on screen '+JSON.stringify(box));
  await shot(page,'1-sheet');
  /* 조 · 전부 · 예외 */
  assert.deepEqual((await f.locator('#phbRosGrp .phb-opt').allInnerTexts()).map(t=>t.trim()),['전체','A팀','B팀']);
  await f.locator('#phbRosGrp [data-v="A팀"]').tap();r=await rows(f);
  assert.equal(r.length,9);assert.equal(r.filter(x=>x.on).length,6,'A팀: 9 players, 3 unavailable');
  await f.locator('#phbRosAv [data-v="all"]').tap();r=await rows(f);assert.equal(r.filter(x=>x.on).length,9,'«전부» ticks everyone');
  await f.locator('#phbRosAv [data-v="ok"]').tap();await f.locator('#phbRosGrp [data-v=""]').tap();
  await f.locator('.phb-ros[data-id="vp05"]').tap();r=await rows(f);
  assert.equal(r.find(x=>x.id==='vp05').on,true,'a rehab player can be ticked by hand');
  assert.equal((await f.locator('#phbRosGo').innerText()).trim(),'16명 불러오기');
  await f.locator('.phb-ros[data-id="vp05"]').tap();
  await f.locator('[data-phb="ros-none"]').tap();assert.equal(await f.locator('#phbRosGo').isDisabled(),true,'nothing ticked → cannot load');
  await f.locator('#phbRosAv [data-v="ok"]').tap();
  /* 불러오기 */
  let m0=await model(f);
  await f.locator('#phbRosGo').tap();await f.locator('#phbRos').waitFor({state:'hidden'});
  assert.match(await toastText(f),/선수 11명을 넣었습니다 · 4명은 자리가 없습니다/);
  let m=await model(f);const us=m.doc.players.filter(p=>p.team==='us'),nm=n=>us.find(p=>p.num===String(n)).name;
  assert.equal(us.length,11);assert.ok(us.every(p=>p.name),'every slot has a name');
  for(const n of [1,2,4,6,8,9,10,11])assert.equal(nm(n),'가상 선수 '+n,'slot '+n+' = the same shirt number');
  for(const n of [3,5,7])assert.notEqual(nm(n),'가상 선수 '+n,'unavailable '+n+' is not on the pitch');
  assert.ok(!us.some(p=>/ (3|5|7)$/.test(p.name)));
  const names=l=>l.filter(p=>p.team==='us').map(p=>p.id+p.name).join('|');   /* 지금 장면은 doc.players — scenes[at] 은 떠날 때 담긴다 */
  assert.equal(m.doc.scenes.length,2);m.doc.scenes.forEach((s,i)=>{if(i!==m.doc.at)assert.equal(names(s.players),names(m.doc.players),'the same names in scene '+(i+1));});
  assert.equal(m.hist,m0.hist+1,'one undo step');
  await page.waitForTimeout(300);await shot(page,'2-loaded');
  await f.locator('[data-phb="undo"]').tap();m=await model(f);assert.ok(m.doc.players.every(p=>!p.name),'undo takes the names back');
  /* 선수 창의 단추도 같은 시트 */
  await f.locator('[data-phb="tool"][data-v="move"]').tap();
  await f.evaluate(()=>{const ui=window.__psPhoneBoard.ui(),d=ui.model().doc,svg=document.getElementById('phbPitch'),sp=window.PSPhoneBoard.SPECS[d.n],v=window.PSPhoneBoard.proj(sp,d.players[0].x,d.players[0].y),p=svg.createSVGPoint();p.x=v.x;p.y=v.y;const q=p.matrixTransform(svg.getScreenCTM());
    const ev=t=>svg.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:7,pointerType:'touch',isPrimary:true,clientX:q.x,clientY:q.y,button:0,buttons:t==='pointerup'?0:1}));ev('pointerdown');ev('pointerup');});
  await f.locator('#phbTok').waitFor({state:'visible'});
  assert.equal((await f.locator('#phbTok [data-phb="roster"]').innerText()).trim(),'선수 불러오기 · 가용인원');
  await f.locator('#phbTok [data-phb="roster"]').tap();await f.locator('#phbRos').waitFor({state:'visible'});
  assert.equal(await f.locator('#phbTok').isVisible(),false,'the player sheet gives way');
  await f.locator('[data-phb="ros-cancel"]').tap();
  /* ── 훈련 판(우리 팀 토큰 없음) — B팀 가능 선수를 새로 놓는다 ── */
  await f.locator('[data-phb="back"]').tap();
  if(await f.locator('#phbAsk').isVisible())await f.locator('[data-phb="ask-drop"]').tap();
  await f.locator('#phbHome').waitFor({state:'visible'});
  await f.locator('[data-phb="new"]').tap();await f.locator('#phbKind [data-v="train"]').tap();await f.locator('#phbTSpec [data-v="g30"]').tap();
  if(await f.locator('#phbDrill [aria-pressed="true"]').count()){const cur=await f.locator('#phbDrill [aria-pressed="true"]').getAttribute('data-v');if(cur)await f.locator('#phbDrill [data-v=""]').tap();}
  await f.locator('[data-phb="new-go"]').tap();await f.locator('#phbEdit').waitFor({state:'visible'});
  m=await model(f);assert.equal(m.doc.players.length,0);
  await f.locator('[data-phb="tool"][data-v="put"]').tap();await openRoster(f);
  await f.locator('#phbRosGrp [data-v="B팀"]').tap();r=await rows(f);assert.equal(r.filter(x=>x.on).length,9,'B팀 (even numbers) are all available');
  await f.locator('#phbRosGo').tap();await f.locator('#phbRos').waitFor({state:'hidden'});
  assert.match(await toastText(f),/선수 9명을 놓았습니다/);
  m=await model(f);const sp=await f.evaluate(()=>{const s=window.PSPhoneBoard.SPECS.g30;return {w:s.w,h:s.h};});
  assert.deepEqual(m.doc.players.map(p=>p.num),['2','4','6','8','10','12','14','16','18'],'squad numbers');
  assert.ok(m.doc.players.every(p=>p.team==='us'&&p.name==='가상 선수 '+p.num&&p.x>0&&p.x<sp.w&&p.y>0&&p.y<sp.h));
  assert.equal(new Set(m.doc.players.map(p=>p.x+','+p.y)).size,9,'no two on the same spot');
  await page.waitForTimeout(300);await shot(page,'3-train');
  assert.equal(await squad(f),before,'the squad document is only read');
  console.log(JSON.stringify({test:'phone-board-roster-3393',engine,passed:true}));
}catch(e){console.error(e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
