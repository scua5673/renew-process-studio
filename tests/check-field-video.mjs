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
      if(training)await f.locator('#epNameTop').fill('3D 내보내기 시험');
      else await f.waitForFunction(()=>window.__boardRestoreDone&&window._boardPrivateLoaded);
      await f.evaluate(()=>{
        if(document.body.classList.contains('bc-tilt3d'))__setTilt(false);
        applyFormationTo('blue','433');applyFormationTo('red','442');
        const {CX:x,CY:y}=PR();
        state.players=[...state.players.slice(0,2),...state.players.slice(-2)];
        state.players.forEach((p,i)=>Object.assign(p,{x:x-82+45*i,y:y+(i%2?-16:18),name:'가상 '+i}));
        state.ball={id:'ball',team:'ball',x:x-35,y:y-16};
        state.drawings=[{id:uid++,type:'pass',color:'#ff00fa',width:6,pts:[{x:x-40,y:y+12},{x:x+43,y:y-5}]}];
        state.equipment.push({id:uid++,team:'cone',x:x+4,y:y+36});
        renderTokens();renderDrawings();
        anim.frames=Array.from({length:3},(_,i)=>{
          const snap=captureSnap();
          snap.players[1].x+=i*17;snap.ball.x+=i*39;
          return {snap,dur:.6,hl:[snap.players[1].id]}
        });
        animActive=0;animHold=.3;renderAnimFrames();
        // Only the native file chooser is replaced. The app renders and encodes the actual movie.
        window._animPickSaveTarget=async()=>({name:'test.mp4',createWritable:async()=>({
          async write(blob){window.movieBlob=blob},async close(){}
        })});
        localStorage.setItem('ps_anim_export_fit_v1','1');
        localStorage.setItem('ps_anim_export_fps_v1','15');
        localStorage.removeItem('ps_field_fps_v1');
        __setTilt(true)
      });
      const field=f.locator('#psFieldPeople[data-count="4"]');
      await field.waitFor();
      assert.equal(await f.locator('#animHoldSel').inputValue(),'flow');
      const snapshot=()=>f.evaluate(()=>JSON.stringify([state.players.map(p=>[p.id,p.x,p.y]),state.ball.x,
        anim.frames.map(f=>f.snap.players.map(p=>[p.id,p.x,p.y]))]));
      const before=await snapshot();
      const timing=f.locator('#animHoldSel');
      await timing.selectOption('0.3');
      assert.equal(await f.evaluate(()=>PSBoardMotion.flow()),false);
      await timing.selectOption('flow');
      if(training){
        await f.locator('#fieldView').click();
        await f.locator('#motionCamera').selectOption('close');
        await f.locator('#motionControls .fieldZoom button').last().click();
        await f.locator('#fieldLabels').selectOption('name')
      }
      const fps=training?60:30;
      await f.evaluate(()=>{
        const make=PSMatchStream.compositor;
        window.report=[];
        PSMatchStream.compositor=(...args)=>{
          const copy=make(...args);
          return (canvas,marks,pen,actors,...other)=>{
            report.push([actors.length,marks.querySelectorAll('path').length,actors.filter(x=>!x.row.label.hidden).length,
              actors.some(x=>x.row.ring.visible),state.players[1].x]);
            return copy(canvas,marks,pen,actors,...other)
          }
        }
      });
      await f.locator('#cmd-export-btn').click();
      await f.locator('#animExport').click();
      const d=await f.locator('#evDesc').innerText();
      assert.match(d,/연속 재생/);
      assert.equal(await f.locator('#evSheet [data-key=fps] .on').getAttribute('data-v'),'60');
      assert.match(d,training?/근접.*1.25.*이름/:/중계/);
      assert.equal(await f.locator('#evSheet [data-key=fit]').count(),0);
      await f.locator('#evSheet [data-key=height] [data-v="720"]').click();
      await f.locator('#evSheet [data-key=fps] [data-v="'+fps+'"]').click();
      await f.locator('#evGo').click();
      await f.waitForFunction(()=>window.movieBlob&&!window.__animExport,null,{timeout:45000});
      const info=await f.evaluate(async()=>{
        const blob=movieBlob;
        const magic=new TextDecoder().decode(await blob.slice(4,8).arrayBuffer());
        const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';
        const wait=event=>new Promise((ok,fail)=>{
          const timer=setTimeout(()=>fail(Error(event)),15000);
          v[event]=()=>{clearTimeout(timer);ok()};v.onerror=()=>fail(Error('decode'))
        });
        const src=await new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result);r.readAsDataURL(blob)});
        const ready=wait('onloadeddata');v.src=src;await ready;
        const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true});
        c.width=v.videoWidth;c.height=v.videoHeight;
        const samples=[];
        for(const t of [.12,.7]){
          const seek=wait('onseeked');v.currentTime=v.duration*t;await seek;
          ctx.drawImage(v,0,0);
          const p=ctx.getImageData(0,0,c.width,c.height).data;
          let pink=0,green=0,total=0;
          for(let i=0;i<p.length;i+=4){
            if(p[i]>165&&p[i+1]<95&&p[i+2]>140)pink++;
            if(p[i+1]>p[i]*1.13&&p[i+1]>p[i+2]*1.45)green++;
            total+=p[i]
          }
          samples.push({pink,green,total})
        }
        v.removeAttribute('src');
        return {samples,duration:v.duration,w:c.width,h:c.height,type:blob.type,magic,
          settings:[localStorage.getItem('ps_anim_export_fit_v1'),PSBoardMotion.live,PSBoardMotion.filming],report}
      });
      console.log(engine,mode,JSON.stringify({...info,report:info.report.length}));
      assert.deepEqual(info.settings,['1',true,false]);
      assert.equal(info.magic,'ftyp');
      assert.deepEqual([info.w,info.h],[1280,720]);
      assert.ok(info.samples.every(s=>s.green>60000&&s.pink>15));
      assert.notEqual(info.samples[0].total,info.samples[1].total);
      assert.equal(info.report.length,1.5*fps);
      assert.ok(info.report.every(([actors,paths,badges,ring])=>actors===4&&paths&&badges&&ring));
      assert.ok(info.report.slice(1,1.2*fps).every((r,i)=>r[4]>info.report[i][4]));
      if(await f.evaluate(()=>typeof VideoEncoder==='function'))assert.ok(Math.abs(info.duration-1.5)<.05);
      assert.equal(await snapshot(),before);
      // Cancellation mid-encode must not persist an interpolated player or a movie-sized buffer.
      await f.evaluate(async()=>{
        const cancel=PEP.cancelled;
        PEP.cancelled=()=>report.length>movieStart+3;
        const movieStart=report.length;
        try{await exportVideo({collectFile:true,height:720,fps:30})}finally{PEP.cancelled=cancel}
      });
      assert.deepEqual(await f.evaluate(()=>[!!window.__animExport,PSBoardMotion.live,PSBoardMotion.filming]),[false,true,false]);
      assert.equal(await snapshot(),before);
      if(training){
        await timing.selectOption('0.3');
        await f.locator('#motionCamera').selectOption('wide');
        await f.locator('#fieldFx').click();
        const reel=await f.evaluate(async()=>{
          report.length=0;
          const second=dc(anim.frames.slice(0,2));
          second.forEach(frame=>frame.snap.players[1].x+=150);
          const pages=animPagesSequence([{name:'A',hold:.3,frames:anim.frames.slice(0,2)},{name:'B',hold:.3,frames:second}]);
          const file=await exportVideo({collectFile:true,height:720,fps:30,reel:true,frames:pages,pageMode:true,pageN:2});
          const bytes=new Uint8Array(await file.blob.slice(0,1024).arrayBuffer());
          const i=new TextDecoder('latin1').decode(bytes).indexOf('avc1',40);
          const view=new DataView(bytes.buffer);
          return {width:view.getUint16(i+28),height:view.getUint16(i+30),count:report.length,
            cut:report[57][4]-report[56][4],noEffects:report.every(r=>!r[1]&&!r[3])}
        });
        assert.deepEqual(reel,{width:720,height:1280,count:114,cut:133,noEffects:true});
        assert.equal(await snapshot(),before);
        console.log(engine,mode,'portrait, timed playback, effects off, two-page cut passed')
      }
      await f.evaluate(()=>__setTilt(false));
      await f.waitForFunction(()=>!PSBoardMotion.live);
      assert.equal(await timing.inputValue(),'0.3');
      await f.locator('#cmd-export-btn').click();
      await f.locator('#animExport').click();
      assert.equal(await f.locator('#evSheet [data-key=fit] .on').getAttribute('data-v'),'1');
      assert.equal(await f.locator('#evSheet [data-key=fps] .on').getAttribute('data-v'),'15');
      await f.locator('#evCancel').click();
      assert.deepEqual(errors,[]);
      console.log(engine,mode,'3D MP4, camera, pitch, effects, movement, cancel, return to 2D passed')
    }finally{await context.close()}
  }
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
