/* 3.434 — 부드럽게(board-smooth.js · 셸 저장 상태 줄 · 위쪽 막대 · 글 편집 창).
   ① 재생: 같은 보기의 프레임은 운동장 맞춤을 건너뛰고, 다른 방향의 장면에선 그 방향의 맞춤(viewBox)이 그대로다 · 끝나면 재생 전 판
   ② 워터마크: 운동장 하나 · 넷 모두 글자 자리가 예전 길(진짜 판 경계)과 같다
   ③ 글 편집 창: 글자 상자는 다음 그림 직전에 맞고, 그 전에 끝내도 같은 폭으로 저장된다
   ④ 셸 저장 상태 줄: 글자 30개를 쳐도 다시 계산은 몇 번뿐 · 줄은 결국 같은 글
   ⑤ 위쪽 막대 «어디»: body 상태가 바뀌면 다음 그림에 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {startFixture,openApp,OUT} from '../fixtures/team-app.mjs';

const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture(),browsers={};
const result={engine,steps:[]};let step='open';
const rafs=(f,n=2)=>f.evaluate(n=>new Promise(r=>{let k=0;const go=()=>{if(++k>=n)r();else requestAnimationFrame(go);};requestAnimationFrame(go);}),n);
try{
  const {page}=await openApp(fx,engine==='webkit'?'ipad':'desktop',{browsers});
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
  const f=await(await page.waitForSelector('#fBoard')).contentFrame();
  await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&window.PSBoardSmooth&&window._boardPrivateLoaded);
  await page.waitForTimeout(800);

  step='play';
  await f.evaluate(async()=>{
    boardShowDefault();const s=captureSnap();s.players=[];for(let i=0;i<8;i++)s.players.push({id:'sm'+i,team:i<4?'blue':'red',num:String(i+1),name:'선수'+i,x:300+i*60,y:250+(i%3)*80});
    s.ball={id:'ball',team:'ball',x:520,y:370};s.drawings=[];loadSnap(s);
    for(let k=0;k<3;k++){document.getElementById('animAdd').click();await new Promise(r=>setTimeout(r,250));state.players.forEach(p=>{p.x+=30;p.y+=(k%2?-25:25);});renderTokens();}
    document.getElementById('animAdd').click();await new Promise(r=>setTimeout(r,250));
  });
  const play=await f.evaluate(async()=>{
    if(anim.frames.length<3)throw Error('장면 '+anim.frames.length);
    const last=anim.frames.length-1;anim.frames[last-1].snap.orientation='v';anim.frames[last].snap.orientation='v';   // 끝의 두 장면은 세로 — 그 구간의 맞춤은 세로여야 한다
    const vbBefore=svg.getAttribute('viewBox'),before=captureSnap();
    const D=PSBoardSmooth.diag,s0={skipped:D.skipped,applied:D.applied},samples=[];
    let on=true;const probe=()=>{if(!on)return;if(animPlaying)samples.push([state.orientation,svg.getAttribute('viewBox')]);requestAnimationFrame(probe);};
    document.getElementById('animPlay').click();requestAnimationFrame(probe);
    const t0=Date.now();while(!animPlaying&&Date.now()-t0<3000)await new Promise(r=>setTimeout(r,20));
    while(animPlaying&&Date.now()-t0<20000)await new Promise(r=>setTimeout(r,50));
    on=false;
    // 재생 밖에서 방향마다 맞춤을 다시 해 본다 — 재생 중 본 viewBox 가 이것과 같아야 한다
    const want={};for(const o of ['h','v']){const k=state.orientation;state.orientation=o;applyView();want[o]=svg.getAttribute('viewBox');state.orientation=k;}
    applyView();
    return {samples,want,vbBefore,vbAfter:svg.getAttribute('viewBox'),skipped:D.skipped-s0.skipped,applied:D.applied-s0.applied,restored:JSON.stringify(captureSnap().players)===JSON.stringify(before.players)};
  });
  result.steps.push({step,skipped:play.skipped,applied:play.applied,samples:play.samples.length});
  assert.ok(play.samples.length>10,'재생 프레임을 봤다: '+play.samples.length);
  // 장면 사이 머무는 동안(hold)은 그리기가 없어 맞춤도 없다 — 프레임 수가 아니라 «맞춤을 부른 프레임» 가운데 건너뛴 몫으로 본다(첫 CI 웹킷: 건너뜀 124 · 맞춤 12 · rAF 298)
  assert.ok(play.skipped>play.applied*2,'같은 보기의 프레임은 맞춤을 건너뛴다: '+JSON.stringify({skipped:play.skipped,applied:play.applied,frames:play.samples.length}));
  const bad=play.samples.filter(([o,vb])=>vb!==play.want[o]);
  assert.deepEqual(bad.slice(0,3),[],'재생 중 viewBox 는 그 장면 방향의 맞춤과 같다 '+JSON.stringify(play.want));
  assert.ok(play.samples.some(([o])=>o==='v')&&play.samples.some(([o])=>o==='h'),'두 방향 구간을 다 봤다');
  assert.equal(play.vbAfter,play.vbBefore,'끝나면 재생 전 판의 맞춤');assert.equal(play.restored,true,'끝나면 재생 전 판');

  step='watermark';
  const wm=await f.evaluate(async()=>{
    const read=()=>[...svg.querySelectorAll('#boardWatermarks text')].map(t=>[+t.getAttribute('x'),+t.getAttribute('y')]);
    const out=[];
    for(const n of [1,4]){
      if(window.__setPitchN)__setPitchN(n);await new Promise(r=>setTimeout(r,200));
      const c0=PSBoardSmooth.diag.wmCheap;applyView();const fast=read(),cheap=PSBoardSmooth.diag.wmCheap-c0;
      appendBoardExportWatermarks(svg,__exportVB());const full=read();   // 예전 길 — 진짜 판 경계(선수 · 그림 층 getBBox)
      out.push({n,fast,full,cheap});
    }
    if(window.__setPitchN)__setPitchN(1);await new Promise(r=>setTimeout(r,200));applyView();
    return out;
  });
  result.steps.push({step,wm});
  for(const w of wm){assert.ok(w.fast.length===2,'워터마크 글자 둘 '+JSON.stringify(w));assert.deepEqual(w.fast,w.full,'운동장 '+w.n+'개 — 글자 자리가 예전 길과 같다');}
  assert.ok(wm[0].cheap>=1,'운동장 하나는 층을 재지 않았다');

  step='text';
  const text=await f.evaluate(async()=>{
    const long='상대 풀백 뒤 공간을 노린다 — 윙어는 안쪽으로 좁히고 풀백이 넓게 선다 '.repeat(2);
    async function once(wait){
      document.querySelector('[data-tool="text"]').click();await new Promise(r=>setTimeout(r,300));
      const n0=state.drawings.length;addText({x:420,y:300});
      const ed=document.querySelector('.ps-text-inline-editor');if(!ed)throw Error('편집 창 없음');
      const h0=ed.getBoundingClientRect().height;
      ed.value=long+'\n'+long+'\n'+long;ed.dispatchEvent(new Event('input',{bubbles:true}));
      const queued=!!ed._fw;
      if(wait)await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const h1=ed.getBoundingClientRect().height;
      _bTxtEd.__finish(true);
      const d=state.drawings[state.drawings.length-1];
      return {added:state.drawings.length-n0,queued,grew:h1>h0,w:d&&d.w,text:d&&d.text};
    }
    // 처음 연 편집 창은 막대 폭이 아직 서지 않아 폭이 다르다(예전 코드도 같다) — 한 번 열고 닫은 뒤 견준다
    document.querySelector('[data-tool="text"]').click();await new Promise(r=>setTimeout(r,300));addText({x:420,y:300});await new Promise(r=>setTimeout(r,300));_bTxtEd.__finish(false);
    const slow=await once(true),fast=await once(false),slow2=await once(true);
    document.querySelector('[data-tool="move"]').click();
    return {fast,slow,slow2};
  });
  result.steps.push({step,text});
  assert.equal(text.fast.queued,true,'글자 상자 재기는 다음 그림 직전으로 미룬다');
  assert.equal(text.slow.grew,true,'다음 그림 직전에 글자 상자가 글에 맞게 커진다');
  assert.equal(text.fast.added,1);assert.equal(text.slow.added,1);
  assert.equal(text.slow.w,text.slow2.w,'같은 조건이면 같은 폭(시험 자체 확인)');assert.equal(text.fast.w,text.slow.w,'그림 전에 끝내도 같은 폭으로 저장된다');assert.equal(text.fast.text,text.slow.text);

  step='status';
  await f.evaluate(()=>{window.__phN=0;const o=window.psHasPending;window.__phO=o;window.psHasPending=function(){window.__phN++;return o.apply(this,arguments);};});
  await f.evaluate(()=>{document.querySelector('[data-tool="text"]').click();addText({x:380,y:260});});
  await f.evaluate(async()=>{const ed=document.querySelector('.ps-text-inline-editor');for(let i=0;i<30;i++){ed.value+='가';ed.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,15));}});
  await page.waitForTimeout(400);
  const reads=await f.evaluate(()=>{const n=window.__phN;window.psHasPending=window.__phO;_bTxtEd&&_bTxtEd.__finish(false);document.querySelector('[data-tool="move"]').click();return n;});
  result.steps.push({step,reads});
  assert.ok(reads<=12,'글자 30개에 셸 저장 상태 다시 계산은 몇 번뿐(예전엔 글자마다 세 번): '+reads);
  await page.waitForFunction(()=>document.getElementById('psSyncStripTx').textContent===window.__psAutosaveView().text,null,{timeout:5000});

  step='topbar';
  const tb=await f.evaluate(()=>!!document.querySelector('#tbBrand .tb-where'));
  if(tb){
    await f.evaluate(()=>document.body.classList.add('editing'));await rafs(f);
    assert.equal(await f.evaluate(()=>document.querySelector('#tbBrand .tb-where').textContent),'훈련');
    await f.evaluate(()=>document.body.classList.remove('editing'));await rafs(f);
    assert.notEqual(await f.evaluate(()=>document.querySelector('#tbBrand .tb-where').textContent),'훈련');
  }
  result.steps.push({step,topbar:tb});
  result.passed=true;
  console.log(JSON.stringify({engine,passed:true,skipped:play.skipped,applied:play.applied,frames:play.samples.length,statusReads:reads}));
}catch(e){result.error=step+': '+String(e&&e.stack||e);console.error(result.error);process.exitCode=1;}
finally{
  try{fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'board-smooth-3434-'+engine+'.json'),JSON.stringify(result,null,1));}catch(_){}
  for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close();
}
