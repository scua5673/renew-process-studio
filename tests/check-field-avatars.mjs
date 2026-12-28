import assert from 'node:assert/strict';
import {startFixture,openApp,SHOTS,SIZES,WT} from './fixtures/team-app.mjs';

const fx=await startFixture(),browsers={},engine=process.env.PS_BROWSER_ENGINE||'chromium';
const entry=fx.db.get(WT+"|scout_tool_v1"),roster=JSON.parse(entry.v);
Object.assign(roster.players[0].profile,{height:193.5,weight:91.2});entry.v=JSON.stringify(roster);
fx.db.get(WT+'|sq:'+roster.players[0].id).v=JSON.stringify(roster.players[0]);
const touch=engine==='webkit';
SIZES.desktop.engine=engine;
SIZES.desktop.ctx={viewport:{width:touch?1100:1512,height:touch?820:940},hasTouch:touch,deviceScaleFactor:1};
try{
  for(const mode of ['board','train']){
    const training=mode==='train';
    const {page,context,logs}=await openApp(fx,'desktop',{browsers,oneWindow:true,dark:touch});
    page.on('pageerror',e=>console.log(e.stack?.slice(0,370)));
    page.on('console',e=>{if(e.type()==='warning'&&e.text().includes('3D'))console.log(e.text().slice(0,200))});
    page.setDefaultTimeout(12000);
    const press=button=>touch?button.tap():button.click();
    await page.goto(new URL('?worktabs=1',page.url()).href);
    await page.locator('#psWorkTabs .workDoc').waitFor();
    if(training){
      await press(page.locator('#appSeg [data-app=home]'));
      await press(page.locator('#coachHome [data-kind=train]'));
    }
    let f=await (await page.locator(training?'iframe[data-work-slot]:visible':'#fBoard').elementHandle()).contentFrame();
    if(training)await f.locator('#epNameTop').fill('3D 가상 훈련');
    else await f.waitForFunction(()=>window.__boardRestoreDone&&window._boardPrivateLoaded);

    try{
      await f.evaluate(async training=>{
        if(document.body.classList.contains('bc-tilt3d'))__setTilt(false);
        applyFormationTo('blue','433');applyFormationTo('red','442');
        if(training)state.players=[state.players[0],state.players[1],state.players.at(-1),state.players.at(-2)];
        const [g,a,b,c]=state.players;
        const {CX:x,CY:y}=PR();
        Object.assign(g,{pos:'GK',num:1,x:x+71,y:y-19});
        Object.assign(a,{x:x-55,y:y+9,motionBody:{height:197,weight:94}});
        Object.assign(b,{x:x+24,y:y-22});
        Object.assign(c,{x:x+45,y:y+18});
        state.ball={id:'ball',team:'ball',x:a.x+4,y:a.y};
        if(training)state.equipment.push({id:uid++,team:'cone',x:x+21,y:y+37});
        renderTokens();
        // Observe real joints rather than relying on the DOM count.
        const make=window.PSFootballModels;
        window.rigs=[];window.pan=[];
        window.PSFootballModels=(...args)=>{
          const lib=make(...args),create=lib.create;
          lib.create=(...a)=>{const p=create(...a);rigs.push(p);return p};
          const renderer=args[1],draw=renderer.render.bind(renderer);
          renderer.render=(scene,cam)=>{
            if(cam.isPerspectiveCamera)pan.push([cam.position.x,cam.fov]);
            return draw(scene,cam)
          };
          return lib
        }
      },training);
      const snapshot=()=>f.evaluate(()=>[tokShape,...state.players.map(p=>[p.id,p.x,p.y])]);
      const before=await snapshot(),total=before.length-1;
      assert.equal(total,training?4:22);
      await press(f.locator(training?'#lk-tabs [data-tab=settings]':'#bpBoardSettings'));
      await press(f.locator('#cmd-board-settings-view-tab'));
      await press(f.locator('#tiltSeg [data-t="1"]'));
      await f.locator('#psFieldPeople[data-count="'+total+'"]').waitFor();
      assert.equal(await f.locator('#psMotionDialog').count(),0);
      assert.equal(await f.locator('#board [data-rendered]').count(),total);
      assert.deepEqual(await snapshot(),before);
      assert.equal(await f.evaluate(()=>rigs.some(r=>r.i===3)&&rigs.some(r=>Math.abs(r.meters-1.97)<.001)),true);
      if(!training)await press(f.locator('#cmd-board-settings-close'));
      await page.screenshot({path:SHOTS+'/'+mode+'.png'});
      const player=f.locator('#board [data-rendered]').nth(2);
      const hit=await player.locator('.ps-foot').boundingBox();
      if(!touch){
        const x=hit.x+hit.width/2,y=hit.y+hit.height/2;
        await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+23,y+13,{steps:6});await page.mouse.up();
        assert.notDeepEqual(await snapshot(),before);
      }
      const staged=await snapshot();
      await f.evaluate(()=>{
        const snap=captureSnap(),end=dc(snap);
        end.players[1].x+=85;end.players[1].y-=32;
        end.players[2].x+=30;end.players[2].y+=49;
        end.ball.x+=113;end.ball.y-=31;
        anim.frames=[{snap,dur:8,curves:{ball:{air:1}}},{snap:end,dur:2}];animActive=0;
        animHold=.3;renderAnimFrames();playAnim()
      });
      const cam=f.locator('#motionCamera');
      await f.locator('#psFieldPeople[data-view=tv]').waitFor();
      const running=()=>f.evaluate(()=>rigs.map(p=>p.legs[0].thigh.rotation.x));
      const pose=await running();
      await f.waitForFunction(start=>rigs.some((p,i)=>Math.abs(p.legs[0].thigh.rotation.x-start[i])>.08),pose);
      await f.waitForFunction(()=>pan.some(p=>Math.abs(p[0]-pan[0][0])>.15));
      await page.screenshot({path:SHOTS+'/'+mode+'-tv.png'});
      await cam.selectOption('close');await f.locator('#psFieldPeople[data-view=close]').waitFor();
      assert.ok(await f.evaluate(()=>pan.at(-1)[1]<pan[0][1]));
      await page.screenshot({path:SHOTS+'/'+mode+'-close.png'});
      await cam.selectOption('wide');await f.locator('#psFieldPeople[data-view=wide]').waitFor();
      await f.evaluate(()=>stopAnim());
      assert.deepEqual(await snapshot(),staged);
      if(training){
        await cam.selectOption('tv');
        await f.evaluate(()=>{
          state.ball=null;anim.frames[0].snap=captureSnap();anim.frames[1].snap.ball=null;
          anim.frames[0].dur=1.9;pan.length=0;playAnim()
        });
        await f.waitForFunction(()=>pan.length>1&&pan.some(p=>Math.abs(p[0]-pan[0][0])>.1));
        await f.waitForFunction(()=>!animPlaying);
        await f.locator('#psFieldPeople[data-view=wide]').waitFor();
        assert.deepEqual(await snapshot(),staged)
      }
      await f.evaluate(()=>__setTilt(false));
      await f.locator('#psFieldPeople').waitFor({state:'detached'});
      assert.deepEqual(await snapshot(),staged);
      assert.equal(await f.locator('#board [data-rendered]').count(),0);
      assert.deepEqual(logs.filter(l=>l.type==='pageerror').map(l=>l.text.slice(0,125)),[]);
      console.log(engine,mode,total,'on-field rigs before opening editor, GK, size, stride, broadcast, close, tactical and restore passed')
    }catch(e){
      console.log(await f.evaluate(()=>[window.PSBoardMotion?.live,window.PSBoardMotion?.fallback,window.rigs?.length,document.querySelectorAll('[data-athlete]').length,document.querySelector('#psFieldPeople')?.dataset.count]));
      await page.screenshot({path:SHOTS+'/'+mode+'-failure.png'}).catch(()=>{});
      throw e
    }
    await context.close();
  }
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
