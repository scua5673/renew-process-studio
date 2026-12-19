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
  await sf.click('[data-match-step="live"]');
  await sf.click('[data-fmt="futsal"]');
  await sf.click('[data-phase="set"]');
  await sf.click('[data-phase="defenseRight"]');
  await sf.waitForFunction(()=>document.getElementById('liveProcessBoard')?.contentWindow?.captureSnap?.().players.length===10);
  await sf.click('[data-swing="out"]');
  await sf.selectOption('#liveAim','far');
  await sf.click('[data-lm="start"]');
  await sf.click('[data-lm="us"]');
  await sf.click('[data-lm="zoom"]');
  await sf.waitForFunction(()=>{
    const frame=document.getElementById('liveProcessBoard'), w=frame.contentWindow;
    return w.captureSnap().drawings.some(d=>d.liveCorner) && w.innerWidth>=frame.parentElement.clientWidth-1;
  });
  await page.waitForTimeout(350);
  await page.screenshot({path:path.join(SHOTS,'live-studio-'+size+'.png')});
  await sf.click('[data-lm="zoom"]');
  await sf.click('[data-lm="vault"]');
  await sf.waitForFunction(()=>!document.querySelector('[data-lm="vault"]').disabled);
  const item=await bf.evaluate(async id=>(await libGet()).find(d=>d.matchRef?.mid===id),mid);
  assert.ok(item?.snap,await sf.textContent('#toast'));
  assert.ok(item.snap.ball && item.snap.players.length===10);
  assert.equal(item.snap.pitchSpec,'futsal');
  assert.ok(item.tags.includes('아웃스윙'));
  assert.equal(item.snap.drawings[0].pts.length,3);
  assert.match(item.name,/수비 오른쪽/);
  await sf.click('[data-match-step="prep"]');
  await sf.waitForSelector('#matchMeetCard .mmv-acts [data-mm-open]');
  await page.screenshot({path:path.join(SHOTS,'live-library-'+size+'.png')});
  await sf.click('#matchMeetCard .mmv-acts [data-mm-open]');
  await page.waitForFunction(()=>document.body.getAttribute('data-ps-app')==='design'&&!document.body.classList.contains('ps-me-wait'),null,{timeout:15000});
  await bf.waitForFunction(()=>window.__pitchSpec()==='futsal' && captureSnap().players.length===10);
  const curve=await bf.evaluate(()=>captureSnap().drawings.find(d=>d.liveCorner));
  assert.deepEqual(curve.pts,item.snap.drawings[0].pts);
  await page.screenshot({path:path.join(SHOTS,'live-board-'+size+'.png')});
  assert.deepEqual(logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text)),[]);
  console.log(JSON.stringify({engine,size,passed:true}));
}finally{
  for (const b of Object.values(browsers)) await b.close();
  await fx.close();
}
