/* 3.435 — 남은 끊김(board-smooth.js ③~⑥ · support-diagnostics).
   ① 재생: 토큰을 새로 만들지 않고 자리만 옮기는 프레임이 대부분이고, 프레임마다 판의 토큰(개수 · 자리 · 이름)이 그 순간의 state 와 같다 ·
      장면 사이에 이름이 바뀌면 그 이름이 보인다 · 끝나면 재생 전 판 · 끝난 뒤 끌기가 state 를 옮긴다
   ② 멈춤: 0.25초 뒤 한 번 온전히 다시 그린다(새 토큰) · 판은 state 그대로
   ③ 페이지 전환: 무대 아래 여백이 한 번도 안 바뀐다(예전엔 140 → 되돌림) · 토큰 줄이 새 페이지 state 와 같다 · 같은 판 두 번 그리기는 건너뛴다 ·
      맞춤(viewBox)은 다시 맞춰도 같다 · 새 페이지 토큰을 끌면 state 가 옮겨진다
   ④ 깜박임 · 강조: 장면에 있으면 붙고 없으면 걷힌다 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {startFixture,openApp,OUT} from '../fixtures/team-app.mjs';

const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture(),browsers={};
const result={engine,steps:[]};let step='open';
try{
  const {page}=await openApp(fx,engine==='webkit'?'ipad':'desktop',{browsers});
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
  const fe=await page.waitForSelector('#fBoard'),f=await fe.contentFrame();
  await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&window.PSBoardSmooth&&window._boardPrivateLoaded&&boardPrivateCurrent(_boardPrivateOwner));
  await page.waitForTimeout(900);
  // 판의 토큰이 지금 state 와 같은가(개수 · 차례 없이 id 마다 자리 · 이름)
  await f.evaluate(()=>{window.__tokCheck=function(){const items=tokenItems(),by={};items.forEach(it=>{by[String(it.o.id)]=it.o;});
    const gs=[...tokenLayer.children].filter(g=>g.classList.contains('token'));const bad=[];
    if(gs.length!==items.length)bad.push('count '+gs.length+'≠'+items.length);
    for(const g of gs){const o=by[g.getAttribute('data-id')];if(!o){bad.push('extra '+g.getAttribute('data-id'));continue;}
      if(g.getAttribute('transform')!==tokenTransform(o))bad.push('tf '+o.id);
      if(o.name){const t=[...g.querySelectorAll('text')].map(x=>x.textContent);if(!t.includes(o.name))bad.push('name '+o.id+' '+t.join('/'));}}
    return bad;};});
  const drag=async(id)=>{   // 토큰 하나를 끌어 state 가 따라오는지
    const fb=await fe.boundingBox();
    const at=await f.evaluate(id=>{const g=tokenLayer.querySelector('[data-id="'+id+'"]');const r=g.getBoundingClientRect();const p=state.players.find(q=>String(q.id)===id);return {x:r.x+r.width/2,y:r.y+r.height/2,px:p.x,py:p.y};},id);
    await page.mouse.move(fb.x+at.x,fb.y+at.y);await page.mouse.down();
    for(let i=1;i<=6;i++){await page.mouse.move(fb.x+at.x+i*8,fb.y+at.y+i*4);await page.waitForTimeout(16);}
    await page.mouse.up();await page.waitForTimeout(150);
    const after=await f.evaluate(id=>{const p=state.players.find(q=>String(q.id)===id);return {x:p.x,y:p.y};},id);
    return {moved:Math.hypot(after.x-at.px,after.y-at.py),check:await f.evaluate(()=>__tokCheck())};
  };

  step='play';
  await f.evaluate(async()=>{
    boardShowDefault();document.querySelector('[data-tool="move"]')?.click();
    const s=captureSnap();s.players=[];for(let i=0;i<10;i++)s.players.push({id:'sp'+i,team:i<5?'blue':'red',num:String(i+1),name:'선수'+i,x:280+i*55,y:240+(i%3)*80});
    s.ball={id:'ball',team:'ball',x:520,y:370};s.drawings=[];loadSnap(s);
    for(let k=0;k<3;k++){document.getElementById('animAdd').click();await new Promise(r=>setTimeout(r,250));state.players.forEach(p=>{p.x+=30;p.y+=(k%2?-25:25);});if(k===1)state.players[0].name='바뀐이름';state.ball.x+=40;renderTokens();}
    document.getElementById('animAdd').click();await new Promise(r=>setTimeout(r,250));
  });
  const play=await f.evaluate(async()=>{
    if(anim.frames.length<3)throw Error('장면 '+anim.frames.length);
    const before=captureSnap(),D=PSBoardSmooth.diag,s0={fast:D.fast,full:D.full};
    const bad=[];let frames=0,on=true,sawNew=false;
    const probe=()=>{if(!on)return;if(animPlaying){frames++;const b=__tokCheck();if(b.length&&bad.length<5)bad.push(b.slice(0,3));if([...tokenLayer.querySelectorAll('text')].some(t=>t.textContent==='바뀐이름'))sawNew=true;}requestAnimationFrame(probe);};
    document.getElementById('animPlay').click();requestAnimationFrame(probe);
    const t0=Date.now();while(!animPlaying&&Date.now()-t0<3000)await new Promise(r=>setTimeout(r,20));
    while(animPlaying&&Date.now()-t0<25000)await new Promise(r=>setTimeout(r,50));
    on=false;await new Promise(r=>setTimeout(r,100));
    return {frames,bad,sawNew,fast:D.fast-s0.fast,full:D.full-s0.full,restored:JSON.stringify(captureSnap().players)===JSON.stringify(before.players),after:__tokCheck()};
  });
  result.steps.push({step,frames:play.frames,fast:play.fast,full:play.full});
  assert.ok(play.frames>10,'재생 프레임을 봤다 '+play.frames);
  assert.deepEqual(play.bad,[],'재생 중 판의 토큰은 그 순간의 state 와 같다');
  assert.ok(play.fast>play.full,'대부분의 프레임은 자리만 옮긴다 '+JSON.stringify(play));
  assert.equal(play.sawNew,true,'장면 사이에 바뀐 이름이 보인다');
  assert.equal(play.restored,true,'끝나면 재생 전 판');assert.deepEqual(play.after,[]);
  const d1=await drag('sp3');
  assert.ok(d1.moved>5,'재생이 끝난 뒤 끌면 state 가 따라온다 '+JSON.stringify(d1));assert.deepEqual(d1.check,[]);

  step='pause';
  const pause=await f.evaluate(async()=>{
    const D=PSBoardSmooth.diag,s0=D.settle;
    document.getElementById('animPlay').click();
    const t0=Date.now();while(!animPlaying&&Date.now()-t0<3000)await new Promise(r=>setTimeout(r,20));
    const f0=D.fast;while(D.fast<f0+3&&animPlaying&&Date.now()-t0<8000)await new Promise(r=>requestAnimationFrame(r));   // 장면 사이를 옮기는 중(자리만 옮긴 프레임)에 멈춘다
    const held0=[...tokenLayer.children],movedFast=D.fast-f0;
    document.getElementById('animPlay').click();   // 일시 정지(3.335 — 그 자리에서 멈춘다)
    await new Promise(r=>setTimeout(r,600));
    const held=window.__psAnimPause&&__psAnimPause.held&&__psAnimPause.held();
    const fresh=[...tokenLayer.children].every(g=>!held0.includes(g));
    const out={held:!!held,movedFast,settle:D.settle-s0,fresh,check:__tokCheck()};
    const stop=document.getElementById('animStop');if(stop&&stop.offsetParent!==null)stop.click();else if(window.stopAnim)stopAnim();
    await new Promise(r=>setTimeout(r,200));out.stopped=!animPlaying;
    return out;
  });
  result.steps.push({step,...pause});
  if(pause.held&&pause.movedFast>=3){
    assert.ok(pause.settle>=1&&pause.fresh,'멈추면 한 번 온전히 다시 그린다 '+JSON.stringify(pause));
    assert.deepEqual(pause.check,[],'멈춘 판은 state 그대로');
  }
  assert.equal(pause.stopped,true);

  step='page';
  await f.evaluate(async()=>{
    const add=[...document.querySelectorAll('#boardPageStrip button')].find(b=>/페이지/.test(b.textContent||'')&&/＋/.test(b.textContent||''));
    if(!add)throw Error('페이지 더하기 단추 없음');add.click();await new Promise(r=>setTimeout(r,500));
    const s=captureSnap();s.players=[];for(let i=0;i<6;i++)s.players.push({id:'pg'+i,team:'blue',num:String(i+2),name:'둘째'+i,x:300+i*70,y:300});loadSnap(s);renderTokens();
    await new Promise(r=>setTimeout(r,400));
  });
  const pg=await f.evaluate(async()=>{
    const st=document.getElementById('boardStage'),D=PSBoardSmooth.diag,out=[];
    for(const i of [0,1,0,1]){
      await new Promise(r=>setTimeout(r,350));
      const want=PSBoardSmooth.fixWant(window),pad0=st.style.getPropertyValue('padding-bottom');
      const muts=[];const mo=new MutationObserver(rs=>rs.forEach(r=>muts.push(st.style.getPropertyValue('padding-bottom'))));mo.observe(st,{attributes:true,attributeFilter:['style']});
      const r0=D.repeat,n0=D.padSub+D.fitPad;let views=0;const av=window.applyView;window.applyView=function(){views++;return av.apply(this,arguments);};
      document.querySelectorAll('#boardPageStrip .bp-tab')[i].click();
      await Promise.resolve();await new Promise(r=>setTimeout(r,0));
      window.applyView=av;mo.disconnect();
      const vb=svg.getAttribute('viewBox');applyView();
      out.push({i,want:PSBoardSmooth.fixWant(window),wantBefore:want,pad0,pad:st.style.getPropertyValue('padding-bottom'),muts:muts.filter(v=>v!==pad0),repeat:D.repeat-r0,subs:D.padSub+D.fitPad-n0,views,vbSame:svg.getAttribute('viewBox')===vb,ids:state.players.map(p=>p.id).join(','),check:__tokCheck()});
    }
    return out;
  });
  result.steps.push({step,pg});
  for(const p of pg){
    assert.deepEqual(p.check,[],'페이지 '+p.i+' — 판의 토큰이 그 페이지 state 와 같다');
    assert.ok(p.ids.startsWith(p.i===0?'sp':'pg'),'페이지 '+p.i+' 의 선수 '+p.ids);
    assert.equal(p.vbSame,true,'맞춤은 다시 맞춰도 같다');
    // 장면 줄이 있는 페이지 ↔ 없는 페이지는 도크 높이가 달라 여백이 한 번 바뀐다 — 예전엔 140 을 썼다 되돌리는 핑퐁이 끼었다
    if(p.want!==null){assert.equal(p.pad,p.want,'여백은 감시자 값');assert.ok(p.muts.length<=1&&p.muts.every(v=>v===p.want),'페이지를 넘기는 동안 여백은 많아야 한 번, 마지막 값으로만 바뀐다 '+JSON.stringify(p));}
  }
  assert.ok(pg.some(p=>p.repeat>=1),'같은 판 두 번 그리기는 건너뛴다 '+JSON.stringify(pg.map(p=>p.repeat)));
  const d2=await drag('pg2');
  assert.ok(d2.moved>5,'넘긴 페이지의 토큰을 끌면 state 가 따라온다 '+JSON.stringify(d2));assert.deepEqual(d2.check,[]);

  step='blink';
  const bl=await f.evaluate(()=>{
    if(!(anim.frames.length&&animActive>=0)){document.getElementById('animAdd').click();}
    const fr=anim.frames[Math.max(0,animActive)];if(!fr)return {skip:true};
    const id=String(state.players[0].id);fr.blink=[id];renderTokens();
    const on=!!tokenLayer.querySelector('[data-id="'+id+'"].tok-blink'),live=__animLive();
    fr.blink=[];renderTokens();const off=!tokenLayer.querySelector('.tok-blink');
    return {on,off,live};
  });
  result.steps.push({step,...bl});
  if(!bl.skip){if(bl.live)assert.equal(bl.on,true,'장면에 깜박임이 있으면 붙는다');assert.equal(bl.off,true,'없으면 걷힌다');}

  result.passed=true;
  console.log(JSON.stringify({engine,passed:true,frames:play.frames,fast:play.fast,full:play.full,settle:pause.settle,repeat:pg.map(p=>p.repeat)}));
}catch(e){result.error=step+': '+String(e&&e.stack||e);console.error(result.error);process.exitCode=1;}
finally{
  try{fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'board-smooth-3435-'+engine+'.json'),JSON.stringify(result,null,1));}catch(_){}
  for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close();
}
