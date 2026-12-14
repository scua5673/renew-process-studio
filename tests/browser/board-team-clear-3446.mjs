/* 3.446 — 팀 지우기(제보 f7a119d2 «한쪽 팀 전체 삭제», studio/board-teams.js).
   보드 설정 › 배치 › «지우기·초기화» 의 «필드 비우기» 아래 줄: 판에 놓인 팀마다 칩. 누르면 확인 뒤 이 장면과 뒤 장면에서 그 팀 선수만 지운다.
   앞 장면 · 다른 팀 · 공 · 장비 · 그림 · 다른 페이지는 그대로, 되돌리기 한 번. 합성 팀 fixture 에서만 돈다. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {startFixture,openApp} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=engine==='webkit'?'ipad':'desktop';
const SHOTS=path.join(process.cwd(),'test-results','shots');fs.mkdirSync(SHOTS,{recursive:true});
const fx=await startFixture(),browsers={};
let at='boot';const step=s=>{at=s;};
try{
  const {page}=await openApp(fx,size,{browsers,tilt3d:false});
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
  await page.waitForFunction(()=>{const w=document.getElementById('fBoard')?.contentWindow;return window.PSSync&&PSSync.dataUnlocked()&&!document.body.classList.contains('ps-booting')&&w&&w.__boardReady===true&&w.__boardRestoreDone===true&&w._boardPrivateLoaded&&w.boardPrivateCurrent(w._boardPrivateOwner)&&w.PSTeams&&typeof w.PSTeams.removeTeam==='function'&&typeof w.__psToggleBoardSettings==='function';},null,{timeout:60000});
  const f=await (await page.$('#fBoard')).contentFrame();await page.waitForTimeout(1500);

  /* 1페이지 장면 넷: 팀 1 셋 · 팀 2 둘 · 팀 3 하나(장면 3부터는 팀 3 없음) + 콘 · 공 · 선. 2페이지에도 같은 팀 */
  await f.evaluate(()=>{
    window.__vaultBook=false;window.__vaultEdit=false;window.__vaultReadOnly=false;window.__curVaultId=null;
    try{stopAnim();}catch(_){}
    boardShowDefault();const copy=x=>JSON.parse(JSON.stringify(x)),base=captureSnap();
    const P=(id,team,num,x,y)=>({id,team,num:String(num),x,y,dir:0});
    const snap=i=>({...copy(base),players:[P(1,'blue',1,200+i*5,300),P(2,'blue',2,260,360),P(3,'blue',3,260,240),P(11,'red',1,800,300),P(12,'red',2,740,360)].concat(i<2?[P(21,'yellow',9,500,500)]:[]),
      equipment:[{id:90,team:'cone',x:520,y:200}],ball:{x:555,y:370},drawings:[{type:'line',_sceneId:'L',color:'#ffffff',lw:1,op:1,pts:[{x:500,y:400},{x:700,y:460}]}]});
    const frames=n=>Array.from({length:n},(_,i)=>({snap:snap(i),dur:1}));
    const pages=[{name:'하나',snap:snap(0),thumb:'',anim:{frames:frames(4),active:0}},{name:'둘',snap:snap(0),thumb:'',anim:{frames:frames(2),active:0}}];
    __psPages.restoreContext({pages,idx:0});loadSnap(pages[0].snap);__animRestore(pages[0].anim.frames,0);renderTokens();renderDrawings();renderAnimFrames();clearBoardHistory();
  });
  const teams=()=>f.evaluate(()=>{try{autoSaveAnimFrame();}catch(_){}return anim.frames.map(fr=>fr.snap.players.map(p=>p.team[0]).join(''));});
  const rest=()=>f.evaluate(()=>JSON.stringify([state.equipment.map(e=>[e.id,e.x,e.y]),[state.ball.x,state.ball.y],state.drawings.length,anim.frames.map(fr=>[fr.snap.equipment.map(e=>[e.id,e.x,e.y]),[fr.snap.ball.x,fr.snap.ball.y],(fr.snap.drawings||[]).length]),(__psPages.pg()||[]).map((p,i)=>i===__psPages.book.idx()?null:[p.snap.players,(p.anim&&p.anim.frames||[]).map(fr=>fr.snap.players)])]));
  const chips=()=>f.evaluate(()=>{const r=document.getElementById('teamClearRow');if(!r)return null;const b=r.getBoundingClientRect();return {vis:b.width>0&&b.height>0&&getComputedStyle(r).display!=='none',t:[...r.querySelectorAll('[data-team-clear]')].map(x=>x.getAttribute('data-team-clear')),after:r.previousElementSibling&&!!r.previousElementSibling.querySelector('#clearPlayersBtn'),h:[...r.querySelectorAll('[data-team-clear]')].map(x=>Math.round(x.getBoundingClientRect().height))};});
  const openDanger=async()=>{
    await f.evaluate(()=>window.__psToggleBoardSettings('open'));await page.waitForTimeout(300);
    await f.evaluate(()=>document.getElementById('cmd-board-settings-form-tab').click());await page.waitForTimeout(200);
    await f.evaluate(()=>{const d=document.querySelector('#cmd-board-settings-pop .cmd-board-settings-danger');if(d&&!d.open)d.querySelector('summary').click();});
    await f.locator('#teamClearRow [data-team-clear]').first().waitFor({state:'visible',timeout:10000});
  };
  const confirmOk=async()=>{const ok=f.locator('.psc-ok, [data-psc-ok], .ps-confirm .ok').first();await ok.waitFor({state:'visible',timeout:5000});await ok.click();};
  assert.deepEqual(await teams(),['bbbrry','bbbrry','bbbrr','bbbrr']);
  const rest0=await rest(),undo0=await f.evaluate(()=>undoStack.length);

  step('row');
  await f.evaluate(()=>selectAnimFrame(1));await openDanger();
  let c=await chips();assert.deepEqual([c.vis,c.t,c.after],[true,['blue','red','yellow'],true],JSON.stringify(c));assert.ok(c.h.every(h=>h>=30),JSON.stringify(c));
  await f.evaluate(()=>document.getElementById('teamClearRow').scrollIntoView({block:'center'}));await page.waitForTimeout(200);
  await page.screenshot({path:path.join(SHOTS,'board-team-clear-'+engine+'.png')});

  step('cancel');
  await f.locator('#teamClearRow [data-team-clear="red"]').click();
  const dlg=await f.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>{const r=x.getBoundingClientRect();return r.width>0&&x.textContent.trim()==='지우기';});const box=b.length?b[b.length-1].closest('div[role="dialog"],.psc,.ps-confirm')||b[b.length-1].parentNode.parentNode:null;return {n:b.length,text:box?box.textContent:''};});
  assert.ok(dlg.n>=1&&/팀 2/.test(dlg.text)&&/2명/.test(dlg.text)&&/뒤 장면/.test(dlg.text),JSON.stringify(dlg));
  await page.screenshot({path:path.join(SHOTS,'board-team-clear-confirm-'+engine+'.png')});
  await f.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>{const r=x.getBoundingClientRect();return r.width>0&&x.textContent.trim()==='취소';});b[b.length-1].click();});
  await page.waitForTimeout(300);assert.deepEqual(await teams(),['bbbrry','bbbrry','bbbrr','bbbrr'],'취소하면 그대로');assert.equal(await f.evaluate(()=>undoStack.length),undo0);

  step('remove');
  await openDanger();await f.evaluate(()=>document.getElementById('teamClearRow').scrollIntoView({block:'center'}));
  await f.locator('#teamClearRow [data-team-clear="red"]').click();
  await f.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>{const r=x.getBoundingClientRect();return r.width>0&&x.textContent.trim()==='지우기';});b[b.length-1].click();});
  await f.waitForFunction(()=>!state.players.some(p=>p.team==='red'),null,{timeout:5000});
  assert.deepEqual(await teams(),['bbbrry','bbby','bbb','bbb'],'이 장면과 뒤 장면 · 앞 장면은 그대로');
  assert.equal(await rest(),rest0,'공 · 장비 · 그림 · 다른 페이지는 그대로');
  assert.equal(await f.evaluate(()=>undoStack.length),undo0+1,'기록 한 번');
  assert.deepEqual(await f.evaluate(()=>[document.querySelectorAll('#tokenLayer .token').length>=4,(document.getElementById('cs-ftoast')||{}).textContent||'']).then(x=>[x[0],/지웠습니다 · 팀 2 2명 · 장면 4까지/.test(x[1])]),[true,true]);
  c=await chips();assert.deepEqual(c.t,['blue','yellow'],'지운 팀 칩은 사라진다');

  step('undo');
  await f.evaluate(()=>undoLast());await page.waitForTimeout(300);
  assert.deepEqual(await teams(),['bbbrry','bbbrry','bbbrr','bbbrr'],'되돌리기 한 번으로 모든 장면이 돌아온다');assert.equal(await rest(),rest0);
  await f.evaluate(()=>redoLast());await page.waitForTimeout(300);
  assert.deepEqual(await teams(),['bbbrry','bbby','bbb','bbb'],'다시 하기');

  step('last-scene');
  await f.evaluate(()=>selectAnimFrame(3));await page.waitForTimeout(200);
  assert.equal(await f.evaluate(()=>PSTeams.removeTeam('blue')),3);
  assert.deepEqual(await teams(),['bbbrry','bbby','bbb',''],'마지막 장면에서는 그 장면만');
  assert.equal(await f.evaluate(()=>PSTeams.removeTeam('blue')),0,'없는 팀은 아무 일도 없다');
  c=await f.evaluate(()=>{PSTeams.clearRow();const r=document.getElementById('teamClearRow');return [r.style.display,r.querySelectorAll('[data-team-clear]').length];});
  assert.deepEqual(c,['none',0],'판에 팀이 없으면 줄을 숨긴다');

  step('playing');
  await f.evaluate(()=>selectAnimFrame(0));await page.waitForTimeout(200);
  assert.equal(await f.evaluate(()=>{playAnim();const n=PSTeams.removeTeam('blue');stopAnim();return n;}),0,'재생 중에는 지우지 않는다');
  assert.deepEqual((await teams())[0],'bbbrry');
  console.log(JSON.stringify({passed:true,engine,size}));
}catch(e){console.error('[board-team-clear-3446] failed at '+at);console.error(e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close().catch(()=>{});}
