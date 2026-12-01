import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SIZES,SHOTS} from '../fixtures/team-app.mjs';
// 3.394 — 세션 채우기 «＋ 블록»의 «보관함» 묶음: 보관함 훈련에서 한 장만 쌓기(목업 A안).
// 합성 팀(셸 전체)에서: 보관함에 훈련 셋짜리 카드 + 한 장짜리 작전판을 두고 → 일정 › 세션 채우기 › «＋ 블록» →
// 카드 칩 → 페이지 타일 셋 → 둘째 타일 → 그 한 줄만 쌓인다(분 × 세트 · 보관함 번호 · 보관함 칩 없음 · 픽커 닫힘) →
// 찾기 칸으로 한 장짜리 카드 → 칩을 누르면 바로 쌓인다. 보관함 원본은 그대로. 세 폭에서 넘침 · 누르는 자리를 잰다.
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'ipad':'desktop');
if(engine==='chromium'){SIZES.ipad.engine='chromium';SIZES.phone.engine='chromium';}
const fx=await startFixture(),browsers={},LIB='Vqa_libpg3394',ONE='Vqa_libpg3394_one',DI=1;
const out={engine,size,passed:false,steps:[]};
try{
  const {page}=await openApp(fx,size,{browsers}),phone=size==='phone',touch=size!=='desktop';
  const hit=l=>touch?l.tap():l.click();
  await page.waitForTimeout(2500);
  const bf=await (await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();
  await bf.waitForFunction(()=>typeof boardStore==='object'&&typeof window.__snapToThumb==='function'&&window.__boardReady&&window.__boardRestoreDone,null,{timeout:45000});
  await bf.evaluate(async ([lid,one])=>{
    const s=x=>({players:[{id:1,team:'blue',num:'1',x,y:300},{id:2,team:'red',num:'2',x:x+120,y:380}],equipment:[],drawings:[],ball:{x:555,y:370}});
    const lib=(await boardStore.get('cs_drill_lib_v1'))||[],t=Date.now();
    lib.unshift({libId:lid,type:'train',name:'가상 MD-4 전환',folder:'가상 MD',snap:s(300),thumb:window.__snapToThumb(s(300)),focus:'tr_att',trainings:[
      {name:'가상 워밍업 론도',minutes:10,snap:s(300),thumb:window.__snapToThumb(s(300))},
      {name:'가상 론도 5v5+5',minutes:3,sets:6,snap:s(500),thumb:window.__snapToThumb(s(500))},
      {name:'가상 7v7+1',minutes:7,sets:3,snap:s(640),thumb:window.__snapToThumb(s(640))}],savedAt:t,editedAt:t});
    lib.unshift({libId:one,type:'board',name:'가상 코너킥 한 장',folder:'',snap:s(420),thumb:window.__snapToThumb(s(420)),pages:[{name:'코너',snap:s(420),thumb:window.__snapToThumb(s(420))}],savedAt:t-1,editedAt:t-1});
    await boardStore.set('cs_drill_lib_v1',lib);localStorage.setItem('cs_lib_rev',String(t));},[LIB,ONE]);
  const vaultItem=()=>bf.evaluate(async ids=>{const all=(await boardStore.get('cs_drill_lib_v1'))||[];return JSON.stringify(ids.map(id=>{const d=all.find(x=>x&&x.libId===id);return d?[d.name,d.savedAt,d.editedAt,d.trainings,d.pages]:null;}));},[LIB,ONE]);
  const before=await vaultItem();assert.ok(JSON.parse(before).every(Boolean),'보관함에 심었다');
  await page.evaluate(ph=>{document.querySelector('#appSeg [data-team-hub]').click();const b=document.querySelector(ph?'#teamBottom [data-tb="training"]':'#teamNav [data-team-key="training"]');if(b)b.click();},phone);
  const pf=await (await page.waitForSelector('#fProcess',{state:'attached'})).contentFrame();
  await pf.waitForFunction(()=>typeof week!=='undefined'&&week&&week.length===7&&typeof wksFill==='function'&&window.PSLibPage&&document.querySelectorAll('.wks-day').length===7,null,{timeout:30000});
  await pf.waitForFunction(ids=>{try{if(!window.__lpAsk&&typeof psLibraryRefresh==='function'){window.__lpAsk=1;psLibraryRefresh();}}catch(_){}return ids.every(id=>libDrills().some(d=>d&&d.libId===id));},[LIB,ONE],{timeout:30000});
  const day0=await pf.evaluate(di=>{const b=dayBoard(week[di]);return {n:(b.trains||[]).length,libs:(b.libs||[]).length};},DI);
  await pf.evaluate(di=>wksFill(di,week[di].trainings[0].slot),DI);
  const sheet=pf.locator('#sheet');
  await sheet.locator('#wfSec-train').waitFor();
  await hit(sheet.locator('.wft-ghost'));
  await sheet.locator('#wfLibPg').waitFor({timeout:10000});
  const chip=sheet.locator(`[data-wlp-card="${LIB}"]`);
  await chip.waitFor({timeout:10000});
  out.steps.push('group');
  // 칩 → 페이지 타일 셋
  await chip.scrollIntoViewIfNeeded();
  await hit(chip);
  await sheet.locator('.wlp-pg').first().waitFor({timeout:5000});
  const m=await pf.evaluate(()=>{
    const sh=document.getElementById('sheet'),R=e=>e.getBoundingClientRect(),sr=R(sh),g=document.getElementById('wfLibPg');
    const tiles=[...document.querySelectorAll('#sheet .wlp-pg')].map(b=>{const r=R(b);return {t:b.querySelector('b').textContent,w:Math.round(r.width),h:Math.round(r.height),l:Math.round(r.left),r:Math.round(r.right),top:Math.round(r.top)};});
    const chips=[...document.querySelectorAll('#sheet .wlp-card')].map(b=>{const r=R(b);return {w:Math.round(r.width),h:Math.round(r.height),r:Math.round(r.right)};});
    const cols=new Set(tiles.map(t=>t.top)).size?tiles.filter(t=>t.top===tiles[0].top).length:0;
    const q=R(document.getElementById('wfLibPgQ'));
    return {vw:innerWidth,sheetL:Math.round(sr.left),sheetR:Math.round(sr.right),sheetOver:sh.scrollWidth-sh.clientWidth,docOver:document.documentElement.scrollWidth-innerWidth,
      gw:Math.round(R(g).width),tiles,chips,cols,qh:Math.round(q.height),qr:Math.round(q.right),expanded:document.querySelector('#sheet .wlp-card.on')?.getAttribute('aria-expanded')};
  });
  out.measure=m;
  assert.deepEqual(m.tiles.map(t=>t.t),['가상 워밍업 론도','가상 론도 5v5+5','가상 7v7+1'],JSON.stringify(m.tiles));
  assert.equal(m.expanded,'true');
  assert.ok(m.sheetOver<=0&&m.docOver<=0,'가로 넘침 없음 '+JSON.stringify([m.sheetOver,m.docOver]));
  for(const t of m.tiles){assert.ok(t.w>=110&&t.h>=90,'타일 누르는 자리 '+JSON.stringify(t));assert.ok(t.l>=m.sheetL&&t.r<=m.sheetR,'타일이 창 안 '+JSON.stringify(t));}
  for(const c of m.chips){assert.ok(c.h>=36,'칩 높이 '+JSON.stringify(c));assert.ok(c.r<=m.sheetR,'칩이 창 안');}
  assert.ok(m.cols>=2,'타일이 두 칸 이상 한 줄에 '+m.cols);
  if(SHOTS)await page.screenshot({path:path.join(SHOTS,'sched-lib-page-open-'+engine+'-'+size+'.png')});
  out.steps.push('pages');
  // 둘째 타일 → 그 한 줄만
  await hit(sheet.locator('.wlp-pg').nth(1));
  await pf.waitForFunction(di=>(dayBoard(week[di]).trains||[]).indexOf('가상 론도 5v5+5')>=0,DI,{timeout:10000});
  const got=await pf.evaluate(([di,n])=>{const b=dayBoard(week[di]),i=b.trains.indexOf('가상 론도 5v5+5'),td=b.trainData[i];
    return {n:b.trains.length-n,libs:(b.libs||[]).length,slot:b.trainSlot[i],sesSlot:__fillSlot,theme:b.trainThemes[i],min:td.minutes,sets:td.sets,lib:td.fromLib,idx:td.libIdx,thumb:!!(td.thumb||td.thumbRef),
      pick:!!document.querySelector('#sheet .wft-pick'),others:b.trains.filter(x=>/가상 (워밍업|7v7)/.test(x)).length,
      row:[...document.querySelectorAll('#sheet .wft-row')].some(r=>/가상 론도 5v5\+5/.test(r.textContent)&&/3분×6/.test(r.textContent)),
      pic:!!([...document.querySelectorAll('#sheet .wft-nmw')].find(w=>/가상 론도 5v5\+5/.test(w.textContent))||{querySelector(){return null;}}).querySelector('.wks-play')};},[DI,day0.n]);
  out.got=got;
  assert.equal(got.n,1,'한 줄만 쌓였다 '+JSON.stringify(got));
  assert.equal(got.others,0,'같은 카드의 다른 페이지는 안 들어왔다');
  assert.equal(got.libs,day0.libs,'보관함 칩은 달지 않는다');
  assert.equal(got.slot,got.sesSlot,'그 세션에');
  assert.deepEqual([got.min,got.sets,got.lib,got.idx,got.theme],[3,6,LIB,1,'전환'],JSON.stringify(got));
  assert.ok(got.thumb,'그림을 함께');
  assert.equal(got.pick,false,'픽커가 닫힌다');
  assert.ok(got.row,'세션 표에 «3분×6» 줄');
  assert.ok(got.pic,'줄에 그림 보기 표식');
  out.steps.push('added');
  // 찾기 칸 → 한 장짜리 카드는 칩을 누르면 바로
  await hit(sheet.locator('.wft-ghost'));
  await sheet.locator('#wfLibPgQ').waitFor({timeout:5000});
  assert.equal(await sheet.locator('.wlp-card.on').count(),1,'펼친 카드는 다시 열어도 펼쳐져 있다');
  await sheet.locator('#wfLibPgQ').fill('코너킥');
  await pf.waitForFunction(one=>{const c=[...document.querySelectorAll('#sheet .wlp-card')].map(b=>b.getAttribute('data-wlp-card'));return c.indexOf(one)>=0&&document.activeElement&&document.activeElement.id==='wfLibPgQ';},ONE,{timeout:5000});
  const one=sheet.locator(`[data-wlp-card="${ONE}"]`);
  assert.equal(await one.getAttribute('aria-expanded'),null,'한 장짜리 카드는 펼치지 않는다');
  await hit(one);
  await pf.waitForFunction(di=>(dayBoard(week[di]).trains||[]).indexOf('가상 코너킥 한 장')>=0,DI,{timeout:10000});
  const got2=await pf.evaluate(([di,n,one])=>{const b=dayBoard(week[di]),i=b.trains.indexOf('가상 코너킥 한 장');return {n:b.trains.length-n,lib:b.trainData[i].fromLib,idx:b.trainData[i].libIdx,pick:!!document.querySelector('#sheet .wft-pick')};},[DI,day0.n,ONE]);
  assert.deepEqual(got2,{n:2,lib:ONE,idx:0,pick:false},JSON.stringify(got2));
  out.steps.push('search-one');
  // 저장되어 있다(새로 그려도 그대로) · 보관함 원본 그대로
  await hit(sheet.getByRole('button',{name:'완료',exact:true}).last());
  await pf.waitForFunction(()=>!document.getElementById('scrim').classList.contains('show'),null,{timeout:10000});
  await page.waitForTimeout(1200);
  const saved=await pf.evaluate(di=>{try{const raw=JSON.stringify(weeksMap[wk][di]);return /가상 론도 5v5\+5/.test(raw)&&/가상 코너킥 한 장/.test(raw);}catch(_){return false;}},DI);
  assert.ok(saved,'일정 문서에 남았다');
  assert.equal(await vaultItem(),before,'보관함 원본 그대로');
  assert.equal(await pf.evaluate(()=>PSLibPage.diag.fail),0,'모듈 실패 기록 없음');
  out.steps.push('saved');
  out.passed=true;
  console.log(JSON.stringify(out));
}catch(e){
  console.error('[sched-lib-page-3394] failure',JSON.stringify(out));console.error(e);process.exitCode=1;
}finally{
  for(const b of Object.values(browsers))await b.close().catch(()=>{});
  await fx.close();
}
