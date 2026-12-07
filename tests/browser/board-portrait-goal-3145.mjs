import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SHOTS} from '../fixtures/team-app.mjs';

// c254ba8f: the pitch fits its SVG, but the floating view controls cover its top goal.
// Measure actual rectangles and hit targets in the synthetic app, including resize and view changes.
const engine=process.env.PS_BROWSER_ENGINE||'chromium';
const fx=await startFixture(),browsers={};
try{
  const {page,logs}=await openApp(fx,engine==='webkit'?'ipad':'desktop',{browsers});
  await page.setViewportSize({width:1470,height:885});
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
  const f=await(await page.waitForSelector('#fBoard')).contentFrame();
  await f.waitForFunction(()=>window.__boardReady&&typeof window.__setBoardOrient==='function');
  await page.waitForTimeout(1200);
  const measure=(frame=f)=>frame.evaluate(()=>{
    const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
    const goals=[...document.querySelectorAll('.pitch-goal')].map(rect);
    const bars=[...document.querySelectorAll('#boardPageStrip .tb-g,#ehDoor')].map(rect).filter(r=>r.width&&r.height);
    const hits=goals.map(r=>{const e=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return !!e&&!!e.closest('#boardPageStrip,#ehDoor');});
    const stage=svg.parentElement,cs=getComputedStyle(stage);
    return {goals,bars,hits,svg:rect(svg),orientation:state.orientation,vb:svg.getAttribute('viewBox'),fit:{stage:rect(stage),client:[stage.clientWidth,stage.clientHeight],padding:[cs.paddingTop,cs.paddingRight,cs.paddingBottom,cs.paddingLeft],inset:window.PSTopBar.topInset(svg,state.orientation),classes:document.body.className}};
  });
  const clear=(m,label)=>{
    assert.equal(m.orientation,'v');assert.equal(m.goals.length,2);
    for(const g of m.goals){
      assert.ok(g.top>=m.svg.top-1&&g.bottom<=m.svg.bottom+1,label+' goal is inside SVG '+JSON.stringify(m));
      for(const b of m.bars)assert.ok(g.right<=b.left||g.left>=b.right||g.bottom<=b.top||g.top>=b.bottom+4,label+' goal is not covered by toolbar '+JSON.stringify(m));
    }
    assert.deepEqual(m.hits,[false,false],label+' goal hit targets do not land on toolbar');
  };
  // Linux WebKit can finish the iframe/dock resize after the outer viewport event.
  // Wait for the same geometric assertions; a persistently obscured goal still fails.
  const settled=async(frame=f,label='layout')=>{
    await frame.evaluate(()=>document.fonts.ready.then(()=>null));
    // The pitch can still be growing after a resize while the goals are already clear of the toolbar
    // (CI WebKit measured a mid-resize pitch as the baseline). Return only a geometry seen three times in a row.
    const until=Date.now()+10000;let failure,last='',same=0;
    do{
      const m=await measure(frame);
      try{
        clear(m,label);
        const key=JSON.stringify([m.svg,m.goals,m.vb]);
        same=key===last?same+1:0;last=key;
        if(same>=2)return m;
        failure=new Error(label+' geometry did not settle '+key);
      }catch(e){failure=e;same=0;last='';}
      await page.waitForTimeout(50);
    }while(Date.now()<until);
    throw failure;
  };
  const results=[];
  for(const width of [1470,1280,768,393,375]){
    await page.setViewportSize({width,height:width<768?812:885});
    await f.evaluate(()=>window.__setBoardOrient('v'));
    await page.waitForTimeout(650);
    let m=await settled(f,String(width));results.push({width,topGoal:Math.min(...m.goals.map(g=>g.top)),toolbarBottom:Math.max(0,...m.bars.map(b=>b.bottom))});
    await page.screenshot({path:path.join(SHOTS,`portrait-goal-${engine}-${width}.png`)});
    await f.evaluate(()=>{state.spFlip=true;applyView();});
    clear(await measure(),width+' reversed');
    await f.evaluate(()=>{state.spFlip=false;applyView();});
  }
  await page.setViewportSize({width:1470,height:885});
  await page.waitForTimeout(650);
  const flat=await settled(f,'restored width');
  // The dock can reserve its final height after the window resize event has already fired.
  // No manual applyView here: the observer must refit the pitch to the changed content box.
  const pad=await f.evaluate(()=>{
    const stage=document.querySelector('#boardStage');
    const old=[stage.style.getPropertyValue('padding-bottom'),stage.style.getPropertyPriority('padding-bottom')];
    stage.style.setProperty('padding-bottom',(parseFloat(getComputedStyle(stage).paddingBottom)+64)+'px','important');
    return old;
  });
  await page.waitForTimeout(650);
  await settled(f,'late dock size');
  await f.evaluate(pad=>{const s=document.querySelector('#boardStage').style;if(pad[0])s.setProperty('padding-bottom',pad[0],pad[1]);else s.removeProperty('padding-bottom');},pad);
  await page.waitForTimeout(650);
  const restored=await settled(f,'restored dock size');
  if(engine==='chromium'){
    await f.evaluate(()=>document.querySelector('#tiltSeg button[data-t="1"]').click());   /* 3.309 — 띠의 평면/3D 단추는 걷었다: 보드 설정의 #tiltSeg 로 */
    await f.waitForFunction(()=>document.body.classList.contains('bc-tilt3d'));
    await page.waitForTimeout(350);
    await f.evaluate(()=>document.querySelector('#tiltSeg button[data-t="0"]').click());
    await f.waitForFunction(()=>!document.body.classList.contains('bc-tilt3d'));
    await page.waitForTimeout(350);
    const back=await settled(f,'3D to flat');assert.equal(back.vb,flat.vb,'switching views does not accumulate inset');
  }
  await f.evaluate(()=>window.__setBoardOrient('h'));
  await page.waitForTimeout(300);
  assert.equal(await f.evaluate(()=>window.PSTopBar.topInset(svg,'h')),0,'horizontal pitch keeps its existing fit');
  await f.evaluate(()=>{state.players=[{id:9001,team:'blue',num:7,x:300,y:300}];renderTokens();window.__setBoardOrient('v');});
  await page.waitForTimeout(500);
  const occupied=await settled(f,'board with players');
  /* 3.309 — 띠는 무대 위 제 줄(예약 0)이고 빈 판의 «포메이션으로 시작» 문(#ehDoor)도 헤더 안이라 예약은 늘 0: 선수를 놓아 문이 숨어도 골대 자리는 그대로(첫 3.309 는 문 높이만 예약했다 — 사용자 «포메이션으로 시작도 헤더로») */
  assert.equal(occupied.fit.inset,0,'선수가 놓인 판 예약 0');assert.equal(flat.fit.inset,0,'빈 세로 판도 예약 0 — 문은 헤더에');
  assert.ok(Math.abs(Math.min(...occupied.goals.map(g=>g.top))-Math.min(...restored.goals.map(g=>g.top)))<=2,'문이 숨어도 골대 자리 그대로(헤더에 있으니 예약이 없다) '+JSON.stringify([restored.goals,occupied.goals]));
  assert.ok(await f.evaluate(()=>{const d=document.getElementById('ehDoor'),s=document.getElementById('boardPageStrip');return !!d&&!!s&&s.contains(d);}),'문은 헤더 안');
  if(engine==='webkit'){
    const {page:phone}=await openApp(fx,'phone',{browsers});
    await phone.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
    const pf=await(await phone.waitForSelector('#fBoard')).contentFrame();
    await pf.waitForFunction(()=>window.__boardReady&&typeof window.__setBoardOrient==='function');
    for(const width of [375,393]){
      await phone.setViewportSize({width,height:812});
      await pf.evaluate(()=>window.__setBoardOrient('v'));
      await phone.waitForTimeout(650);
      await settled(pf,'phone context '+width);
      await phone.screenshot({path:path.join(SHOTS,`portrait-goal-phone-${width}.png`)});
    }
    await phone.close();
  }
  const errs=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));
  assert.deepEqual(errs,[],JSON.stringify(errs));
  console.log(JSON.stringify({engine,test:'board-portrait-goal-3145',passed:true,results}));
}finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close();}
