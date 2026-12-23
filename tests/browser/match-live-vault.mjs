import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SHOTS} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'ipad':'desktop');   // PS_SIZE=ipad 로 아이패드 폭도
const fx=await startFixture(),browsers={};
try{
  const {page,logs}=await openApp(fx,size,{browsers});
  await page.waitForTimeout(2500);
  const board=async()=>{const f=await (await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();await f.waitForFunction(()=>typeof window.__meetingSetMatch==='function'&&typeof window.__snapToThumb==='function'&&typeof boardStore==='object');return f;};
  // 가상 팀에서 실시간 세트피스를 보관함에 담고 경기 준비에서 다시 연다.
  await page.evaluate(()=>{const b=document.querySelector('[data-team-key="match"]');if(b)b.click();});
  const sf=await (await page.waitForSelector('#fScout')).contentFrame();
  await sf.waitForFunction(()=>typeof matchLoad==='function'&&(matchLoad().matches||[]).some(m=>/가상 상대 FC/.test(m.opponent||'')),null,{timeout:30000});
  const mid=await sf.evaluate(()=>{const m=matchLoad().matches.find(x=>/가상 상대 FC/.test(x.opponent||''));setView('match');matchOpen(m.id);matchTab='prep';matchStage='prep';renderMatch();return m.id;});
  const bf=await board();
  // 경기 저장 직후 동기화 중에는 편집이 잠긴다. 다음 동작은 현재 경기의 저장과 권한 확인이 끝난 뒤에 한다.
  const settled=()=>sf.waitForFunction(id=>matchCurrent===id && !matchSaveTimer && !scoutStore.hasPending() && matchCanEditOne(id),mid,{timeout:10000});
  await settled();
  await sf.click('[data-match-step="live"]');
  // 보드 부팅과 경기 자료 확인이 모두 끝난 뒤 편집한다.
  await sf.waitForFunction(()=>document.getElementById('liveProcessBoard')?.contentWindow?.__boardReady && matchCanEditOne(matchCurrent));
  await sf.click('[data-fmt="futsal"]');
  await settled();
  // 동기화와 보드 크기 변경 중에는 포커스나 스크롤 위치가 바뀐다. 편집 가능 여부를
  // 확인한 프레임에서 보이는 버튼을 한 번만 실행한다. 포인터 입력은 match-live에서 검사한다.
  const choose=selector=>sf.waitForFunction(({id,selector})=>{
    const b=document.querySelector(selector);
    if(matchCurrent!==id || !matchCanEditOne(id) || !b || b.disabled || !b.getClientRects().length) return false;
    b.click();
    return true;
  },{id:mid,selector},{timeout:10000});
  await sf.waitForFunction(()=>{
    const w=document.getElementById('liveProcessBoard')?.contentWindow;
    return matchGet()?.fmt==='futsal' && w?.captureSnap?.().players.length===10 &&
      w.document.querySelectorAll('.token[data-id]').length===10 && matchCanEditOne(matchCurrent);
  });
  await choose('[data-phase="set"]');
  await sf.waitForSelector('[data-phase="set"][aria-pressed="true"]');
  await settled();
  await choose('[data-phase="defenseRight"]');
  await sf.waitForSelector('[data-phase="defenseRight"][aria-pressed="true"]');
  await settled();
  await choose('[data-swing="out"]');
  await sf.waitForSelector('[data-swing="out"][aria-pressed="true"]');
  await settled();
  assert.equal(await sf.evaluate(()=>matchGet().live.corner.swing),'out');
  await sf.selectOption('#liveAim','far');
  await settled();
  await choose('[data-lm="start"]');
  await settled();
  await sf.waitForFunction(()=>matchGet()?.live?.status==='running',null,{timeout:5000});
  await choose('[data-lm="us"]');
  const picker=sf.locator('#lmGoalPlayers[open]');
  await settled();
  await choose('#lmGoalPlayers[open] [data-person="vp01"]');
  await picker.locator('[data-role="assist"][aria-pressed="true"]').waitFor();
  await settled();
  assert.equal(await sf.evaluate(()=>matchGet().goals[0].whoId),'vp01');
  await choose('#lmGoalPlayers[open] [data-person="vp02"]');
  await picker.waitFor({state:'hidden'});
  await settled();
  assert.deepEqual(await sf.evaluate(()=>{const g=matchGet().goals[0];return [g.whoId,g.assistId];}),['vp01','vp02']);
  await choose('[data-lm="them"]');
  await settled();
  const shirts=await picker.locator('[data-shirt]').evaluateAll(bs=>bs.map(b=>b.dataset.shirt));
  assert.equal(shirts.length,5);
  for (const n of shirts.slice(0,2)) {
    await choose(`#lmGoalPlayers[open] [data-shirt="${n}"]`);
    await settled();
  }
  await picker.waitFor({state:'hidden'});
  assert.deepEqual(await sf.evaluate(()=>{const g=matchGet().goals[1];return [g.who,g.assist];}),shirts.slice(0,2));
  if (size==='ipad') {
    await sf.waitForSelector('#matchLivePanel.lm-wide');
  } else await sf.click('[data-lm="zoom"]');
  await sf.waitForFunction(()=>{
    const frame=document.getElementById('liveProcessBoard'), w=frame.contentWindow;
    return w.captureSnap().drawings.some(d=>d.liveCorner) && w.innerWidth>=frame.parentElement.clientWidth-1;
  });
  await page.waitForTimeout(350);
  await page.screenshot({path:path.join(SHOTS,'live-studio-'+size+'.png')});
  if (size==='ipad') {
    const rect=await page.locator('#fScout').boundingBox();
    assert.deepEqual(rect,{x:0,y:0,...page.viewportSize()});
    const editor=await (await sf.waitForSelector('#liveProcessBoard')).contentFrame();
    assert.equal(await editor.locator('#boardTools, #boardToolsToggle').count(),0,'live match keeps its own controls');
    const grass=await editor.locator('#board').boundingBox();
    assert.ok(grass.height>=rect.height*.8 && grass.width>=rect.width*.95 && grass.y+grass.height<=rect.height);
    assert.ok(!await editor.isVisible('#ps-command-dock'));
    await sf.click('[data-lm="draw"]');
    await editor.waitForSelector('#ps-command-dock');
    const dock=await editor.locator('#ps-command-dock').boundingBox();
    assert.ok(dock.y+dock.height<=rect.height);
    await sf.click('[data-lm="draw"]');
    await sf.click('[data-tray="corner"]');
    assert.equal(await sf.inputValue('#liveAim'),'far');
    await sf.click('[data-tray="history"]');
    assert.match(await sf.textContent('.lm-history .lm-log'),/득점/);
    await sf.click('[data-tray="changes"]');
    assert.ok(await sf.isVisible('.lm-subs'));
    await sf.click('[data-tray="options"]');
    assert.ok(await sf.isVisible('#liveSize'));
    await sf.click('[data-tray="options"]');
    const viewport=page.viewportSize();
    await page.setViewportSize({width:viewport.height,height:viewport.width});
    await sf.waitForSelector('#matchLivePanel.lm-zoom:not(.lm-wide)');
    await page.setViewportSize(viewport);
    await sf.waitForSelector('#matchLivePanel.lm-wide');
    assert.equal(await sf.textContent('.lm-team.us b'),'1');
    assert.equal(await editor.evaluate(()=>captureSnap().pitchView),'half');
  }
  await sf.click('[data-lm="zoom"]');
  if(size==='ipad') assert.ok((await page.locator('#fScout').boundingBox()).width < page.viewportSize().width);
  assert.equal(await sf.evaluate(()=>matchGet().live.corner.swing),'out');
  await sf.click('[data-lm="vault"]');
  await sf.waitForFunction(()=>!document.querySelector('[data-lm="vault"]').disabled);
  const item=await bf.evaluate(async id=>(await libGet()).find(d=>d.matchRef?.mid===id),mid);
  assert.ok(item?.snap,await sf.textContent('#toast'));
  assert.ok(item.snap.ball && item.snap.players.length===10);
  assert.equal(item.snap.pitchSpec,'futsal');
  assert.equal(item.snap.pitchView,'half');
  assert.equal(item.snap.pvSide,'own');
  assert.equal(item.snap.livePitch,'set');
  assert.equal(item.snap.namePos,'below');
  assert.ok(item.tags.includes('아웃스윙'));
  assert.equal(item.snap.drawings[0].pts.length,3);
  assert.match(item.name,/수비 오른쪽/);
  await sf.click('[data-match-step="prep"]');
  await sf.waitForSelector('#matchMeetCard .mmv-acts [data-mm-open]');
  await page.screenshot({path:path.join(SHOTS,'live-library-'+size+'.png')});
  await sf.click('#matchMeetCard .mmv-acts [data-mm-open]');
  await page.waitForFunction(()=>document.body.getAttribute('data-ps-app')==='design'&&!document.body.classList.contains('ps-me-wait'),null,{timeout:15000});
  await bf.waitForFunction(()=>window.__pitchSpec()==='futsal' && captureSnap().players.length===10);
  assert.equal(await bf.locator('.lm-goal-net').count(),2);
  assert.equal(await bf.evaluate(()=>captureSnap().pitchView),'half');
  assert.equal(await bf.evaluate(()=>captureSnap().namePos),'below');
  const curve=await bf.evaluate(()=>captureSnap().drawings.find(d=>d.liveCorner));
  assert.deepEqual(curve.pts,item.snap.drawings[0].pts);
  await page.screenshot({path:path.join(SHOTS,'live-board-'+size+'.png')});
  assert.deepEqual(logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text)),[]);
  console.log(JSON.stringify({engine,size,passed:true}));
}finally{
  for (const b of Object.values(browsers)) await b.close();
  await fx.close();
}
