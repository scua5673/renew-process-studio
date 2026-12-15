// 3.449 — 제보 20431978 «스카우팅에서 선수등록이 안돼요 · 선수단 추가처럼 빠르게»:
// ① 스카우팅 표 위 한 줄 등록(이름 · 포지션 · 소속 → Enter) ② 후보 문서가 «확인 중»이어도 버리지 않고 풀리면 등록
// ③ «＋ 후보 등록» 창도 확인 중에 열리고 등록된다. PS_SIZE=desktop|ipad|phone
import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SHOTS,SIZES} from '../fixtures/team-app.mjs';
const size=process.env.PS_SIZE||'desktop',engine=process.env.PS_BROWSER_ENGINE||SIZES[size].engine,shots=process.env.PS_SHOTS_DIR||SHOTS;
SIZES[size].engine=engine;
const phone=size==='phone';
const fx=await startFixture(),browsers={};
let step='open',frame=null;
try{
  const app=await openApp(fx,size,{browsers}),{page}=app,errors=[];
  page.on('pageerror',e=>errors.push(String(e&&e.message||e)));
  await page.locator('#appSeg [data-team-hub]').click();
  await page.locator(phone?'#teamBottom [data-tb="scouting"]':'#teamNav [data-team-key="scouting"]').click();
  frame=await (await page.waitForSelector('#fScout')).contentFrame();
  const qa=frame.locator('#pwScout [data-pw-sqa]');await qa.waitFor({timeout:45000});
  const nameBox=qa.getByRole('textbox',{name:'새 후보 이름'});
  const registry=()=>frame.evaluate(()=>{try{scStore().check();const c=scStore().read().scoutRegistry.candidates;return Object.keys(c).map(id=>({id,name:c[id].info.name,club:c[id].info.club||c[id].info.team||''}));}catch(e){return null;}});
  const waitReg=async name=>{for(let i=0;i<100;i++){const r=await registry();if(r&&r.some(x=>x.name===name))return r;await page.waitForTimeout(300);}throw new Error('등록부에 없음: '+name+' '+JSON.stringify(await registry()));};
  const toastText=()=>frame.evaluate(()=>(document.getElementById('toast')||{}).textContent||'');
  await frame.waitForFunction(()=>{try{scStore().check();return true;}catch(e){return false;}},null,{timeout:45000});
  await page.waitForTimeout(800);

  // ① 한 줄 등록 — Enter, 이름 칸은 비워지고 초점이 남는다
  step='quick';
  await nameBox.fill('한결');
  if(!phone){await qa.getByRole('combobox',{name:'새 후보 포지션'}).selectOption({index:1});await qa.getByRole('textbox',{name:'새 후보 소속 팀'}).fill('가상 FC');}
  else assert.equal(await qa.getByRole('textbox',{name:'새 후보 소속 팀'}).isVisible(),false,'폰 줄은 이름 · 등록');
  await nameBox.press('Enter');
  await waitReg('한결');
  assert.equal(await nameBox.inputValue(),'');
  assert.equal(await frame.evaluate(()=>document.activeElement&&document.activeElement.getAttribute('aria-label')),'새 후보 이름');
  if(!phone){
    await frame.waitForFunction(()=>data.players.some(p=>p.type==='target'&&p.name==='한결'&&p.posId),null,{timeout:30000});
    assert.equal(await qa.getByRole('textbox',{name:'새 후보 소속 팀'}).inputValue(),'가상 FC','소속은 남는다');
  }
  await frame.waitForFunction(()=>/한결 등록됨/.test((document.getElementById('toast')||{}).textContent||''),null,{timeout:30000});

  // ② 확인 중 — 버리지 않고 쥐었다가 풀리면 등록
  step='hold';
  await frame.waitForFunction(()=>{try{scStore().check();return true;}catch(e){return false;}},null,{timeout:45000});
  await frame.evaluate(()=>{const host=parent.PSSync;window.__was=host.keyReady;host.keyReady=function(k){return k==='cs_scout_targets_v1'?false:window.__was.apply(this,arguments);};});
  assert.equal(await registry(),null,'확인 중');
  await nameBox.fill('도윤');await nameBox.press('Enter');
  await frame.waitForFunction(()=>/확인 중/.test((document.getElementById('toast')||{}).textContent||''));
  assert.equal(await nameBox.inputValue(),'');
  await page.waitForTimeout(900);
  // ③ «＋ 후보 등록» 창도 확인 중에 열린다
  step='sheet-open';
  await frame.evaluate(()=>scOpenQuick());
  await frame.waitForFunction(()=>document.getElementById('scMobileQuick').classList.contains('on'));
  await frame.locator('#mqName').fill('시우');
  await frame.evaluate(()=>document.getElementById('mqAdd').click());
  await page.waitForTimeout(900);
  await frame.evaluate(()=>{parent.PSSync.keyReady=window.__was;});
  step='hold-release';
  await waitReg('도윤');
  step='sheet-release';
  const reg=await waitReg('시우');
  assert.equal(reg.filter(x=>x.name==='도윤').length,1);assert.equal(reg.filter(x=>x.name==='시우').length,1);
  await frame.waitForFunction(()=>!document.getElementById('scMobileQuick').classList.contains('on'),null,{timeout:30000});

  // ④ 같은 이름(배치된 후보)은 다시 안 넣는다 · 서버까지
  if(!phone){step='dup';
    await nameBox.fill('한결');await nameBox.press('Enter');
    await frame.waitForFunction(()=>/이미 후보에 있습니다/.test((document.getElementById('toast')||{}).textContent||''));
    assert.equal((await registry()).filter(x=>x.name==='한결').length,1);await nameBox.fill('');}
  step='measure';
  const m=await frame.evaluate(()=>{const f=document.querySelector('#pwScout [data-pw-sqa]'),r=f.getBoundingClientRect();return {l:r.left,r:r.right,vw:innerWidth,sw:document.documentElement.scrollWidth,h:[...f.querySelectorAll('input,select,button')].filter(x=>x.offsetParent).map(x=>x.getBoundingClientRect().height)};});
  console.error('[measure]',size,JSON.stringify(m));
  assert.ok(m.l>=0&&m.r<=m.vw+1,'줄이 화면 안');assert.ok(m.h.every(h=>h>=36));
  await page.waitForTimeout(300);await page.screenshot({path:path.join(shots,'scout-quick-add-'+size+'.png')});
  step='server';
  let srv='';for(let i=0;i<40;i++){await page.evaluate(()=>PSSync.syncNow('scout-quick-3449')).catch(()=>{});const row=[...fx.db.entries()].find(([k])=>/\|cs_scout_targets_v1$/.test(k));srv=row?String(row[1].v):'';if(/도윤/.test(srv)&&/시우/.test(srv)&&/한결/.test(srv))break;await page.waitForTimeout(500);}
  assert.match(srv,/도윤/);assert.match(srv,/시우/);
  step='cancel-while-checking';
  await frame.waitForFunction(()=>{try{scStore().check();return true;}catch(e){return false;}});
  await frame.evaluate(()=>{
    const host=parent.PSSync;window.__was=host.keyReady;
    host.keyReady=function(k){return k==='cs_scout_targets_v1'?false:window.__was.apply(this,arguments);};
    scOpenQuick();
  });
  await frame.locator('#mqName').fill('취소한 후보');
  await frame.evaluate(()=>document.getElementById('mqAdd').click());
  await frame.locator('#mqCancel').click();
  await frame.evaluate(()=>scOpenQuick());
  await frame.locator('#mqName').fill('다음 후보');
  await frame.locator('#mqMemo').fill('다음 후보 메모');
  await frame.evaluate(()=>{parent.PSSync.keyReady=window.__was;});
  await frame.waitForFunction(()=>{try{scStore().check();return !document.getElementById('mqAdd').disabled;}catch(e){return false;}});
  // A cancelled callback must not read or erase the next form, even after the next retry tick.
  await page.waitForTimeout(650);
  const cancelled=(await registry()).filter(x=>x.name==='취소한 후보');
  const next=await frame.locator('#mqName').inputValue();
  const memo=await frame.locator('#mqMemo').inputValue();
  await frame.evaluate(()=>document.getElementById('mqCancel').click());
  step='unplaced-duplicate';
  if(!phone){
    await qa.getByRole('combobox',{name:'새 후보 포지션'}).selectOption({index:0});
    await qa.getByRole('textbox',{name:'새 후보 소속 팀'}).fill('');
  }
  await nameBox.fill('시우');await nameBox.press('Enter');
  await frame.waitForFunction(()=>{try{scStore().check();return true;}catch(e){return false;}});
  const copies=(await registry()).filter(x=>x.name==='시우').length;
  step='rejected-write';
  await nameBox.fill('재시도 후보');
  const rejected=await frame.evaluate(()=>{
    const set=scoutStore.set,form=document.querySelector('[data-pw-sqa]');
    try{
      scoutStore.set=function(k,v){return k===TKEY?false:set.call(this,k,v);};
      form.requestSubmit();return form.elements.name.value;
    }finally{scoutStore.set=set;}
  });
  assert.deepEqual({cancelled:cancelled.length,next,memo,copies,rejected},
    {cancelled:0,next:'다음 후보',memo:'다음 후보 메모',copies:1,rejected:'재시도 후보'});
  assert.deepEqual(errors.filter(e=>!/ResizeObserver loop/.test(e)),[]);
  console.log(JSON.stringify({passed:true,size,engine}));
}catch(e){console.error('[scout-quick-add-3449] failed at '+step);console.error(e);process.exitCode=1;
  if(frame)console.error('[state]',JSON.stringify(await frame.evaluate(()=>({toast:(document.getElementById('toast')||{}).textContent,sheet:document.getElementById('scMobileQuick').className})).catch(e=>String(e))));}
finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close();}
