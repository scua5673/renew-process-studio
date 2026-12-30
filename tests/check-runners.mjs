import assert from 'node:assert/strict';
import fs from 'node:fs';
import {startFixture,openApp,SIZES} from './fixtures/team-app.mjs';
const fx=await startFixture(),browsers={},engine=process.env.PS_BROWSER_ENGINE||'chromium';
const out='test-results/runners';
fs.mkdirSync(out,{recursive:true});
SIZES.desktop.engine=engine;
SIZES.desktop.ctx={viewport:{width:1400,height:900},deviceScaleFactor:1};
const errors=[],report={engine};
try{
  const {page,context}=await openApp(fx,'desktop',{browsers,oneWindow:true,init:{fn:()=>{
    if(window===top&&location.pathname==='/studio/app.html')history.replaceState(null,'','?worktabs=1')
  }}});
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,330))});
  page.on('console',m=>{if(/Player motion|Uncaught/.test(m.text()))console.log(m.text())});
  page.setDefaultTimeout(10000);
  await page.locator('#psWorkTabs .workDoc').waitFor();
  const f=await (await page.locator('#fBoard').elementHandle()).contentFrame();
  const test=(fn,arg)=>f.evaluate(fn,arg),hit=id=>f.locator('#'+id).click();
  const shot=label=>page.screenshot({path:out+'/'+engine+'-'+label+'.jpg',quality:90});
  await f.waitForFunction(()=>window.__boardRestoreDone&&window._boardPrivateLoaded);
  report.setup=await test(()=>{
    __setTilt(false);__animReset();state.pitchSpec='fifa';
    applyFormationTo('blue','433');applyFormationTo('red','433');
    state.players=state.players.filter(p=>!p.coach).slice(0,22);
    const [k,a,b,c]=state.players;
    Object.assign(a,{x:CX-120,y:CY+65,num:5,pos:'CB'});
    Object.assign(b,{x:CX+65,y:CY+25,num:8,pos:'CM'});
    Object.assign(c,{x:CX-115,y:CY-65,num:7,pos:'LW'});
    state.ball={id:'ball',team:'ball',x:a.x+4,y:a.y};
    state.equipment=[];renderTokens();ensureAnimMode(false);
    return [!!window.PSBoardMotion?.runners,state.players.length];
  });
  console.log('setup',report.setup);
  for(let i=0;i<4;i++){
    if(!i)await test(()=>$('animAdd').click());else await hit('animAdd');
    await test(i=>{
      const [k,a,b,c]=state.players;
      if(i===1){a.x+=95;a.y-=4;c.x+=80;c.y+=20;state.ball.x=a.x+4;state.ball.y=a.y}
      if(i===2){b.x+=50;c.x+=80;state.ball.x=b.x-4;state.ball.y=b.y}
      if(i===3){b.x+=65;c.y+=80;state.ball.x=b.x-4;state.ball.y=b.y}
      renderTokens();autoSaveAnimFrame();retime();syncAnimTiming();
    },i);
  }
  await test(async()=>{
    const p=anim.frames[0].snap.players[3];
    anim.frames[0].curves={[p.id]:{mx:5,my:-42}};
    retime();renderAnimFrames();syncAnimTiming();
    await PSBoardMotion.runners.warm();
  });
  report.ready=await test(()=>[anim.frames.map(f=>[f.dur,f.matchPace]),typeof THREE,$('animRunners')?.outerHTML]);
  console.log('ready',report.ready);
  await shot('initial');
  const baseline=await test(()=>JSON.stringify(anim.frames.map(f=>[f.snap.players.map(p=>[p.id,p.x,p.y]),f.snap.ball.x,f.snap.ball.y,f.dur,f.curves])));
  await hit('animPlay');
  report.reuse=await test(async()=>{
    const poses=new Set(),nodes=new Set(),mismatch=[];
    const started=performance.now();
    while(performance.now()-started<480){
      await new Promise(requestAnimationFrame);
      const p=state.players[3];
      const g=tokenLayer.querySelector('.token[data-id="'+p.id+'"]');
      const body=g?.querySelector('.ps-running-body');
      if(!body)continue;
      nodes.add(g);poses.add(body.innerHTML);
      for(const {o} of tokenItems()){
        const row=tokenLayer.querySelector('.token[data-id="'+o.id+'"]');
        if(row?.getAttribute('transform')!==tokenTransform(o))mismatch.push(o.id);
      }
    }
    return {poses:poses.size,nodes:nodes.size,mismatch};
  });
  assert.deepEqual(report.reuse.mismatch,[]);
  assert.ok(report.reuse.poses>report.reuse.nodes&&report.reuse.poses>=3,JSON.stringify(report.reuse));
  report.play=await test(()=>[animPlaying,tokenLayer.querySelectorAll('.ps-running-body').length,state.players[3].x]);
  await shot('play');
  report.size=await test(()=>[state.tokenScale,_tokScaleOf(state.players[1]),_realScaleOn(),tokenLayer.querySelector('.ps-running-body')?.getBoundingClientRect().toJSON(),getComputedStyle($('animRunners')).width]);
  console.log('play',report.play);
  await hit('animPlay');
  const positions=()=>test(()=>[animPlaying,window.__animSeg,state.players.map(p=>[p.x,p.y]),state.ball.x,state.ball.y]);
  const pause=await positions();
  await page.waitForTimeout(150);
  assert.deepEqual(await positions(),pause);
  await hit('animRunners');
  assert.deepEqual(await positions(),pause);
  assert.equal(await f.locator('.ps-running-body').count(),0);
  await hit('animRunners');
  assert.deepEqual(await positions(),pause);
  assert.equal(await f.locator('.ps-running-body').count(),22);
  await hit('animPlay');await page.waitForTimeout(230);
  assert.notDeepEqual(await positions(),pause);
  await hit('animStop');
  assert.equal(await f.locator('.ps-running-body').count(),0);
  assert.deepEqual(report.setup,[true,22]);assert.equal(report.play[1],22);
  assert.equal(baseline,await test(()=>JSON.stringify(anim.frames.map(f=>[f.snap.players.map(p=>[p.id,p.x,p.y]),f.snap.ball.x,f.snap.ball.y,f.dur,f.curves]))));
  report.sample=await test(async()=>{
    const ids=anim.frames.map((f,i)=>i).slice(0,-1),snap=captureSnap();
    const poses=new Set(),steps=[],bad=[],angles=[],counts=[],release=[];
    const token=p=>tokenLayer.querySelector('.token[data-id="'+p.id+'"]');
    const started=performance.now();
    try{
      await _animExportGuard(async()=>{
        PSBoardMotion.runners.movie(anim.frames);
        for(const idx of ids){
          const f=anim.frames[idx],b=anim.frames[idx+1],s=f.snap,curve=f.curves||{};
          window.__animSeg=idx;
          let gap=0;
          const samples=Array.from({length:16},(_,k)=>k/15);
          const kick=PSBroadcast.kick(s,b.snap,mppNow(),curve);
          if(kick?.receiver!=null)samples.splice(2,0,PSBroadcast.KICK.contact);
          for(const u of samples){
            renderInterp(s,b.snap,u,curve);
            if(u===PSBroadcast.KICK.contact){
              // At launch the ball must still be at the passing boot.
              release.push(Math.hypot(state.ball.x-s.ball.x,state.ball.y-s.ball.y));
            }
            const p=state.players[3],q=s.players[3],z=b.snap.players[3];
            const pt=_curvePt(q.x,q.y,z.x,z.y,curve[q.id],u);
            const body=token(p).querySelector('.ps-running-body');
            if(!body||/Infinity|NaN/.test(body.outerHTML))bad.push([idx,u]);
            if(body)poses.add(body.innerHTML);
            counts.push(tokenLayer.querySelectorAll('.ps-running-body').length);
            const x=token(p).transform.baseVal.getItem(0).matrix;
            gap=Math.max(gap,Math.hypot(x.e-pt.x,x.f-pt.y));
            if(u===0||u===1){
              const m=token(state.ball).transform.baseVal.getItem(0).matrix;
              angles.push(Math.hypot(m.e-state.ball.x,m.f-state.ball.y));
            }
          }
          steps.push(gap);
        }
      });
    }finally{loadSnap(snap)}
    return {poses:poses.size,bad,release,counts:Math.min(...counts),maxRoute:Math.max(...steps),maxBall:Math.max(...angles),frames:counts.length,ms:performance.now()-started};
  });
  console.log('sample',report.sample);
  assert.ok(report.sample.poses>18&&report.sample.counts===22&&!report.sample.bad.length);
  assert.ok(report.sample.release.length>0&&report.sample.release.every(x=>x<.001));
  assert.ok(report.sample.maxRoute<.001&&report.sample.maxBall<.001);
  await test(()=>__setTilt(true));await page.waitForTimeout(490);
  await hit('animPlay');await page.waitForTimeout(365);await shot('tilt');
  report.tilt=await test(()=>[document.body.classList.contains('bc-tilt3d'),tokenLayer.querySelectorAll('.ps-running-body').length]);
  console.log('tilt',report.tilt);
  await hit('animStop');
  assert.deepEqual(report.tilt,[true,22]);
  assert.deepEqual(errors,[]);
  await context.close();
}finally{
  fs.writeFileSync(out+'/'+engine+'.json',JSON.stringify({...report,errors},null,2));
  for(const b of Object.values(browsers))await b.close();await fx.close()
}
