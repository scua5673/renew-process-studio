import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SHOTS} from '../fixtures/team-app.mjs';
// 3.396 — 배치 줄(사용자 12/2 «구역을 그리고 그 위 장비를 세우고 · 장비 간격이나 구역의 정가운데 · 다중 선택했을 때 한번에 돌릴 수 있게»). 합성 팀 fixture 에서만.
//  · 작전판: 선수 둘을 고르면 줄이 뜬다(정렬 · 간격만) · 하나만 고르면 없다 · 도구 줄(도크)에 가리지 않는다
//  · 훈련 만들기: 구역 안의 콘 여덟 → «둘레에 세우기»(모서리 넷 + 변 가운데 넷) · 되돌리기
//  · 미니골 넷 → 가로 줄 → 같은 간격 → 간격 ＋/− (0.5m 칸) → 한 번에 돌리기(선수는 안 돈다) → 정가운데
//  · 고정한 장비는 그대로 · 재생 중 · 그리기 도구에서는 줄이 없다
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'ipad':'desktop');
const fx=await startFixture(),browsers={};
let cur='';const step=s=>{cur=s;try{fx.setStep(s);}catch(e){cur=s+' ('+e.message+')';}console.log('board-arrange-3396 '+s);};
try{
  const {page}=await openApp(fx,size,{browsers,tilt3d:false});
  const errors=[];page.on('pageerror',e=>{if(!/ResizeObserver loop/.test(e.message))errors.push(e.message);});
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
  const f=await (await page.waitForSelector('#fBoard')).contentFrame();
  await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&window._boardPrivateLoaded&&boardPrivateCurrent(window._boardPrivateOwner)&&window.PSBoardEdit&&window.PSArrange&&typeof PSArrange.sync==='function',null,{timeout:60000});
  await page.waitForFunction(()=>document.body&&!document.body.classList.contains('ps-booting')&&!document.querySelector('#loading:not(.ps-boot-done)'));
  await page.waitForTimeout(600);
  const bar=()=>f.evaluate(()=>{const b=document.getElementById('psArrange'),r=b.getBoundingClientRect(),s=document.getElementById('boardStage').getBoundingClientRect();
    const hit=[...b.querySelectorAll('.pa-g:not([hidden]) button')].every(x=>{const q=x.getBoundingClientRect(),cx=Math.min(Math.max(q.left+q.width/2,r.left+2),r.right-2),e=document.elementFromPoint(cx,q.top+q.height/2);return q.right<r.left||q.left>r.right||!!(e&&b.contains(e));});
    return {hidden:b.hidden,groups:[...b.querySelectorAll('.pa-g')].filter(g=>!g.hidden).map(g=>g.dataset.g),gap:b.querySelector('[data-gap]').textContent,inStage:r.left>=s.left-1&&r.right<=s.right+1,hit,h:Math.round(r.height),fail:String(PSArrange.fail||'')};});
  const eq=()=>f.evaluate(()=>state.equipment.map(e=>[e.x,e.y,e.rot||0]));
  const press=async a=>{await f.click(`#psArrange [data-a="${a}"]`);await page.waitForTimeout(120);};

  step('board');
  await f.evaluate(()=>{state.players=[];state.equipment=[];state.drawings=[];addPlayers('blue',2);sel=null;multiSel=[];renderTokens();renderDrawings();updateDelUI();});
  let b=await bar();assert.equal(b.hidden,true,'아무것도 안 고르면 없다');
  await f.evaluate(()=>{sel={type:'player',ref:state.players[0]};multiSel=[];updateDelUI();});
  assert.equal((await bar()).hidden,true,'선수 하나만 고르면 없다');
  await f.evaluate(()=>{sel=null;multiSel=state.players.slice();updateDelUI();});
  b=await bar();assert.equal(b.hidden,false);assert.deepEqual(b.groups,['align','gap'],'선수 둘 — 정렬 · 간격만');
  assert.equal(b.inStage,true,'판 안');assert.equal(b.hit,true,'도구 줄에 가리지 않는다');assert.equal(b.fail,'');
  assert.equal(await f.evaluate(()=>document.querySelector('#psArrange [data-a="dist"]').disabled),true,'같은 간격은 셋부터');
  await f.evaluate(()=>{sel=null;multiSel=[];state.players=[];renderTokens();updateDelUI();});

  step('editor');
  await f.evaluate(()=>{window.__psNoDraft=true;openEditor(null);});
  await f.waitForFunction(()=>document.body.classList.contains('editing')&&!!window.__trainGridSpec);
  await page.waitForTimeout(900);
  await f.evaluate(()=>{state.players=[];state.equipment=[];state.drawings=[];
    state.drawings.push({id:9901,type:'rectdash',color:'#1a2f5c',pts:[{x:300,y:200},{x:720,y:500}]});renderDrawings();
    [[333,240],[420,270],[520,230],[650,260],[380,400],[500,450],[600,380],[690,470]].forEach(p=>dropToken('equip','cone',{x:p[0],y:p[1]}));
    sel=null;multiSel=state.equipment.slice();renderTokens();updateDelUI();});
  b=await bar();assert.equal(b.hidden,false,'훈련 만들기에서도 뜬다');assert.deepEqual(b.groups,['align','gap','rot','zone']);
  assert.equal(b.hit,true,'도구 줄에 가리지 않는다');assert.equal(b.inStage,true);
  await page.screenshot({path:path.join(SHOTS,`board-arrange-3396-${engine}-${size}-before.png`)});

  step('ring');
  const before=await eq();
  await press('zr');
  let e=await eq();
  assert.deepEqual(e.map(v=>v[0]+','+v[1]).sort(),['300,200','300,350','300,500','510,200','510,500','720,200','720,350','720,500'].sort(),'모서리 넷 + 변 가운데 넷');
  await page.screenshot({path:path.join(SHOTS,`board-arrange-3396-${engine}-${size}-ring.png`)});
  await f.evaluate(()=>undoLast());
  assert.deepEqual(await eq(),before,'되돌리기 한 번');

  step('center-one');
  await f.evaluate(()=>{sel={type:'equip',ref:state.equipment[0]};multiSel=[];updateDelUI();});
  b=await bar();assert.deepEqual(b.groups,['rot','zone'],'구역 안의 장비 하나 — 회전 · 구역');
  assert.equal(await f.evaluate(()=>document.querySelector('#psArrange [data-a="zr"]').disabled),true);
  await press('zc');e=await eq();assert.deepEqual([e[0][0],e[0][1]],[510,350],'구역 정가운데');

  step('goals');
  await f.evaluate(()=>{state.equipment=[];[[360,300],[440,340],[560,310],[660,350]].forEach(p=>dropToken('equip','minigoal',{x:p[0],y:p[1]}));
    state.players=[{id:7001,team:'blue',num:'7',x:500,y:420,dir:0,vis:true}];sel=null;multiSel=state.equipment.concat(state.players);renderTokens();updateDelUI();});
  await press('rowY');
  let all=await f.evaluate(()=>multiSel.map(o=>[o.x,o.y]));assert.equal(new Set(all.map(v=>v[1])).size,1,'가로 한 줄');
  await press('dist');
  all=(await f.evaluate(()=>multiSel.map(o=>o.x))).sort((a,b)=>a-b);
  const gaps=all.slice(1).map((v,i)=>Math.round((v-all[i])*100)/100);assert.equal(new Set(gaps).size,1,'같은 간격 '+gaps);
  const g0=parseFloat((await bar()).gap);
  await press('gap+');const g1=parseFloat((await bar()).gap);assert.ok(g1>g0&&g1-g0<=0.5+1e-9&&Math.abs(g1*2-Math.round(g1*2))<1e-9,'0.5m 칸으로 넓힌다 '+g0+' → '+g1);
  await press('gap-');await press('gap-');const g2=parseFloat((await bar()).gap);assert.equal(g2,g1-1,'두 칸 좁힌다');
  all=(await f.evaluate(()=>multiSel.map(o=>o.x))).sort((a,b)=>a-b);
  assert.ok(all.slice(1).every((v,i)=>Math.abs(v-all[i]-g2*10)<0.02),'실제 간격 = 적힌 미터 '+all);

  step('rotate');
  await f.evaluate(()=>{state.equipment[3].locked=true;updateDelUI();});
  for(let i=0;i<6;i++)await press('rot+');
  await press('rot-');
  e=await eq();assert.deepEqual(e.map(v=>v[2]),[75,75,75,0],'한 번에 15°씩 · 고정한 것은 그대로');
  assert.equal(await f.evaluate(()=>state.players[0].dir),0,'선수 방향은 안 돈다');
  assert.equal(await f.evaluate(()=>multiSel.length),5,'고른 것은 그대로');
  await f.evaluate(()=>{delete state.equipment[3].locked;updateDelUI();});

  step('center');
  await press('zc');
  const c=await f.evaluate(()=>{const xs=multiSel.map(o=>o.x),ys=multiSel.map(o=>o.y);return [(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2];});
  assert.ok(Math.abs(c[0]-510)<0.02&&Math.abs(c[1]-350)<0.02,'묶음의 가운데가 구역 정가운데 '+c);
  await page.waitForTimeout(300);
  await page.screenshot({path:path.join(SHOTS,`board-arrange-3396-${engine}-${size}-goals.png`)});

  step('hide');
  await f.evaluate(()=>document.querySelector('[data-tool="rect"]').click());
  assert.equal((await bar()).hidden,true,'그리기 도구에서는 없다');
  await f.evaluate(()=>document.querySelector('[data-tool="move"]').click());
  await f.evaluate(()=>{sel=null;multiSel=state.equipment.slice();updateDelUI();});
  assert.equal((await bar()).hidden,false);
  await f.evaluate(()=>{sel=null;multiSel=[];updateDelUI();});
  assert.equal((await bar()).hidden,true,'고른 것이 없으면 없다');
  assert.deepEqual(errors,[],'페이지 오류 없음');
  console.log(JSON.stringify({test:'board-arrange-3396',engine,size,passed:true}));
}catch(e){console.error('board-arrange-3396 failed at '+cur);console.error(e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});process.exit(process.exitCode||0);}
