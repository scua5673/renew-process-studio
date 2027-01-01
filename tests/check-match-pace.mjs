import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES} from './fixtures/team-app.mjs';

const fx=await startFixture(),browsers={},engine=process.env.PS_BROWSER_ENGINE||'chromium';
SIZES.desktop.engine=engine;
SIZES.desktop.ctx={viewport:{width:1400,height:910},deviceScaleFactor:1};
try{
  for(const training of [false,true]){
    const mode=training?'train':'board';
    const {page,context}=await openApp(fx,'desktop',{browsers,oneWindow:true,init:{fn:()=>{
      if(window===top&&location.pathname==='/studio/app.html')history.replaceState(null,'','?worktabs=1')
    }}});
    const errors=[];
    page.on('pageerror',e=>{console.log('script',e.stack?.slice(0,320));errors.push(e.message.slice(0,155))});
    page.on('console',m=>{if(m.type()==='warning'&&/export|3D/.test(m.text()))console.log(m.text().slice(0,190))});
    page.setDefaultTimeout(16000);
    try{
      await page.locator('#psWorkTabs .workDoc').waitFor();
      if(training){
        await page.locator('#appSeg [data-app=home]').click();
        await page.locator('#coachHome [data-kind=train]').click()
      }
      const f=await (await page.locator(training?'iframe[data-work-slot]:visible':'#fBoard').elementHandle()).contentFrame();
      if(training)await f.locator('#epNameTop').fill('경기 속도 시험');
      else await f.waitForFunction(()=>window.__boardRestoreDone&&window._boardPrivateLoaded);
      await f.evaluate(()=>{
        if(document.body.classList.contains('bc-tilt3d'))__setTilt(false);
        __animReset();
        state.pitchSpec='fifa';
        applyFormationTo('blue','433');
        state.players=state.players.slice(0,2);
        state.players.forEach((p,i)=>Object.assign(p,{x:CX-50+i*100,y:CY,name:'가상 '+i}));
        state.ball={id:'ball',team:'ball',x:CX-50,y:CY};
        state.equipment=[];renderTokens();ensureAnimMode(false);
      });
      const speed=f.locator('#animSpeedSel'),hold=f.locator('#animHoldSel');
      const timing=()=>f.evaluate(()=>anim.frames.map(t=>[t.matchPace,t.dur,animMoveSpeed(t)]));
      await f.evaluate(()=>$('animAdd').click());
      await f.evaluate(()=>{state.ball.x+=100;renderTokens();autoSaveAnimFrame()});
      await f.locator('#animAdd').click();
      await f.evaluate(()=>{state.players[0].x+=100;renderTokens();autoSaveAnimFrame()});
      const initial=await timing();
      console.log(mode,'initial',initial,await hold.inputValue());
      assert.deepEqual(initial,[[true,.936,1],[true,1.389,1],[true,1,1]]);
      assert.equal(await speed.inputValue(),'1');
      assert.equal(await hold.inputValue(),'flow');
      assert.equal(await f.locator('#animSpeedAll').getAttribute('aria-pressed'),'true');
      await speed.selectOption('0.5');
      assert.deepEqual((await timing()).map(f=>f[2]),[.5,.5,.5]);
      await speed.selectOption('1');
      await hold.selectOption('0.3');
      await f.evaluate(()=>{const frames=__animFrames(true);__animReset();__animLoad(frames)});
      assert.equal(await hold.inputValue(),'0.3');
      await hold.selectOption('flow');
      await f.evaluate(()=>{const frames=__animFrames(true);__animReset();__animLoad(frames)});
      assert.equal(await hold.inputValue(),'flow');
      assert.deepEqual(await timing(),initial);
      const before=await f.evaluate(()=>JSON.stringify([state.players.map(p=>p.x),state.ball.x]));
      for(const view of (training?['flat','3D']:['players','flat','3D'])){
        if(view==='flat'&&!training){
          const toggle=f.locator('#animRunners');
          if(await toggle.getAttribute('aria-pressed')==='true')await toggle.click();
        }
        if(view==='flat'){
          const durations=()=>f.evaluate(()=>anim.frames.slice(0,2).map(animSeconds));
          assert.deepEqual(await durations(),[1,1]);
          await speed.selectOption('match');
          assert.deepEqual(await durations(),[.936,1.389]);
          await f.evaluate(()=>{const frames=__animFrames(true);__animReset();__animLoad(frames)});
          assert.deepEqual(await durations(),[.936,1.389]);
          await speed.selectOption('token');
          await speed.selectOption('0.5');
          assert.deepEqual(await durations(),[2,2]);
          await speed.selectOption('1');
          assert.deepEqual(await durations(),[1,1]);
        }
        if(view==='3D'){
          // Tilting alone retains the coach's current chip style. Pick the stadium renderer explicitly.
          await f.evaluate(()=>{__setTilt(true);setTokShape('person');renderTokens()});
          await f.locator('#psFieldPeople[data-count="2"]').waitFor();
        }
        assert.equal(await hold.inputValue(),'flow');
        const played=await f.evaluate(async()=>{
          $('animPlay').click();
          // 3D starts the animation clock on the first rendered field.
          await new Promise(requestAnimationFrame);
          const t=performance.now(),events=[];
          while(animPlaying&&performance.now()-t<8000){
            if(!events.length||events.at(-1)[0]!==window.__animSeg)events.push([window.__animSeg,Math.round(performance.now()-t)]);
            await new Promise(requestAnimationFrame)
          }
          return {ms:Math.round(performance.now()-t),events}
        });
        console.log(mode,view,played);
        assert.deepEqual(played.events.map(x=>x[0]),[0,1]);
        assert.ok(Math.abs(played.events[1][1]-(view==='flat'?1000:936))<180);
        assert.ok(Math.abs(played.ms-(view==='flat'?2300:2625))<220);
        assert.equal(before,await f.evaluate(()=>JSON.stringify([state.players.map(p=>p.x),state.ball.x])));
        if(view==='3D')break;
        if(view==='players')continue;
        await f.evaluate(()=>{
          window._animPickSaveTarget=async()=>({name:'test.mp4',createWritable:async()=>({
            async write(blob){window.movieBlob=blob},async close(){}
          })});
        });
        await f.locator('#cmd-export-btn').click();
        await f.locator('#animExport').click();
        await f.locator('#evSheet [data-key=height] [data-v="720"]').click();
        await f.locator('#evSheet [data-key=fps] [data-v="30"]').click();
        await f.locator('#evGo').click();
        await f.waitForFunction(()=>window.movieBlob&&!window.__animExport,null,{timeout:45000});
        const duration=await f.evaluate(async()=>{
          const blob=window.movieBlob;
          const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';
          const src=await new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result);r.readAsDataURL(blob)});
          const loaded=new Promise((ok,fail)=>{
            const timer=setTimeout(()=>fail(Error('video timeout')),15000);
            v.onloadeddata=()=>{clearTimeout(timer);ok()};
            v.onerror=()=>fail(Error('decode '+blob.type+' '+blob.size+' '+v.error?.message))
          });
          v.src=src;await loaded;
          return v.duration
        });
        console.log(mode,'flat video duration',duration);
        assert.ok(Math.abs(duration-2.3)<.045);
      }
      await f.evaluate(()=>{
        __setTilt(false);
        const legacy=__animGet(true).frames;
        legacy[0].__hold=.6;
        for(const f of legacy){delete f.matchPace;f.dur=1.78;f.moveSpeed=.75}
        __animLoad(legacy);
      });
      await f.waitForFunction(()=>!PSBoardMotion.live);
      assert.equal(await hold.inputValue(),'0.6');
      assert.equal(await speed.inputValue(),'0.75');
      assert.deepEqual((await timing()).map(f=>f[1]),[1.78,1.78,1.78]);
      await speed.selectOption('match');
      assert.deepEqual((await timing()).slice(0,2),initial.slice(0,2));
      assert.equal(await hold.inputValue(),'flow');
      assert.equal(await speed.inputValue(),'1');
      const long=await f.evaluate(()=>{
        const frames=__animFrames(true);
        for(const f of frames){delete f.tokenMatch; f.moveSpeed=1}
        frames[1].snap.players[0].x=frames[0].snap.players[0].x+36*MPP;
        frames[1].snap.ball={...frames[0].snap.ball};
        __animReset();__animLoad(frames);
        retime();
        return [anim.frames[0].dur,animSeconds(anim.frames[0])];
      });
      assert.deepEqual(long,[5,1]);
      assert.deepEqual(errors,[]);
      console.log('Verified',mode,engine);
    }finally{await context.close()}
  }
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
