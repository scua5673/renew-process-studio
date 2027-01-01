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
        // Tilt and player representation are independent board settings.
        setTokShape('person');
        applyFormationTo('blue','433');applyFormationTo('red','442');
        if(training)state.players=[state.players[0],state.players[1],state.players.at(-1),state.players.at(-2)];
        const [g,a,b,c]=state.players;
        const {CX:x,CY:y}=PR();
        Object.assign(g,{pos:'GK',num:1,x:x+71,y:y-19});
        Object.assign(a,{x:x-55,y:y+9,motionBody:{height:197,weight:94},ring:'target',name:'가상 A',vis:true,dir:0,trail:2});
        state.drawings=[{id:uid++,type:'pass',color:'#ffe844',width:4,pts:[{x:x-50,y:y+4},{x:x+1,y:y-30}]},
          {id:uid++,type:'rect',color:'#36e9ff',width:3,pts:[{x:x-17,y:y+10},{x:x+34,y:y+48}]}];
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
            if(cam.isPerspectiveCamera){
              window.renderCamera=cam;
              pan.push([cam.position.x,cam.fov,cam.zoom,cam.view?.enabled]);
              const seats=scene.getObjectByName('grandstand');
              const ads=scene.getObjectByName('sideline-ads');
              window.venue=seats?.visible&&seats.parent.visible?'full':ads?.visible&&ads.parent.visible?'simple':'grass'
            }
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
      // A single scene opens the same pitch without running the timeline.
      const inspect=f.locator('#fieldView');
      await press(inspect);
      await f.locator('#psFieldPeople[data-live][data-view=tv]').waitFor();
      const decor=await f.evaluate(()=>window.__tilt3d.deco);
      for(const d of ['full','simple','grass',decor]){
        await f.evaluate(d=>{window.__tilt3d.deco=d},d);
        await f.waitForFunction(d=>window.venue===d,d)
      }
      const follow=f.locator('#fieldFollow');
      assert.equal(await follow.locator('option').count(),total+1);
      const id=String(before[2][0]);
      await follow.selectOption(id);
      for(const mode of ['goal','low','wide']){
        await f.locator('#motionCamera').selectOption(mode);
        await f.locator('#psFieldPeople[data-live][data-view='+mode+']').waitFor();
        assert.ok(await f.evaluate(()=>{
          const p=state.players[1],m=mppNow(),{CX,CY}=PR();
          const pt=new THREE.Vector3((p.x-CX)/m,.985,(p.y-CY)/m).project(renderCamera);
          return Math.abs(pt.x)<.01&&Math.abs(pt.y)<.01&&pt.z<1
        }),'camera follows the selected player in '+mode)
      }
      await follow.selectOption('');
      await f.locator('#motionCamera').selectOption('tv');
      assert.equal(await f.evaluate(()=>animPlaying),false);
      if(training)await press(inspect);
      else await page.keyboard.press('Escape');
      await f.locator('#psFieldPeople:not([data-live])').waitFor();
      await f.evaluate(()=>{pan.length=0});
      assert.deepEqual(await snapshot(),before);
      console.log(engine,mode,'stadium preview, full/simple/grass, tactical view and return to editing passed');
      // DOM order changes with depth. The ball covers the passer’s drag handle.
      const player=f.locator('#board [data-rendered][data-id="'+before[1][0]+'"]');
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
        anim.frames=[{snap,dur:12,curves:{ball:{air:1}}},{snap:end,dur:2,hl:[end.players[0].id]}];animActive=0;
        animHold=.3;renderAnimFrames()
      });
      if(!training)assert.notEqual(await f.evaluate(()=>psFlushPendingReady()),false);
      await press(f.locator('#animPlay'));
      const cam=f.locator('#motionCamera');
      await f.locator('#psFieldPeople[data-view=tv]').waitFor();
      const running=()=>f.evaluate(()=>rigs.map(p=>p.legs[0].thigh.rotation.x));
      const pose=await running();
      await f.waitForFunction(start=>rigs.some((p,i)=>Math.abs(p.legs[0].thigh.rotation.x-start[i])>.08),pose);
      await f.waitForFunction(()=>pan.some(p=>Math.abs(p[0]-pan[0][0])>.15));
      await page.screenshot({path:SHOTS+'/'+mode+'-tv.png'});
      await press(f.locator('#animPlay'));
      await f.waitForFunction(()=>window.__psAnimPause?.held());
      const screen=f.locator('#psFieldPeople'),zoom=f.locator('#motionControls .fieldZoom button');
      await press(zoom.last());
      await f.waitForFunction(()=>pan.at(-1)[2]===1.25);
      await screen.dispatchEvent('wheel',{deltaY:-100,cancelable:true});
      await f.waitForFunction(()=>pan.at(-1)[2]>1.4);
      await press(zoom.first());await press(zoom.nth(1));
      await f.waitForFunction(()=>pan.at(-1)[2]===1);
      await screen.evaluate(l=>{
        function p(t,n,x){l.dispatchEvent(new PointerEvent('pointer'+t,{pointerId:n,pointerType:'touch',clientX:x,clientY:260,bubbles:true}))}
        p('down',11,300);p('down',12,400);p('move',12,500);p('up',11,300);p('up',12,500)
      });
      await f.waitForFunction(()=>Math.abs(pan.at(-1)[2]-2)<.001);
      await press(zoom.nth(1));
      const drag=async()=>{
        const r=await screen.boundingBox();
        await page.mouse.move(r.x+r.width*.42,r.y+r.height*.63);await page.mouse.down();
        await page.mouse.move(r.x+r.width*.63,r.y+r.height*.51,{steps:6});await page.mouse.up()
      };
      const start=await f.evaluate(()=>renderCamera.position.toArray());
      await press(f.locator('#fieldOrbit'));
      await drag();
      await f.waitForFunction(start=>renderCamera.position.distanceTo(new THREE.Vector3(...start))>2,start);
      await press(zoom.nth(1));
      await f.waitForFunction(start=>renderCamera.position.distanceTo(new THREE.Vector3(...start))<.01,start);
      await drag();await f.waitForFunction(()=>pan.at(-1)[3]);await press(zoom.nth(1));
      await f.locator('#fieldLabels').selectOption('name');
      const playerLabel=screen.locator('.ps-field-number:visible').filter({hasText:'가상 A'});
      await playerLabel.waitFor();
      const box=await playerLabel.boundingBox();
      if(touch)await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
      else await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
      await f.waitForFunction(()=>[...document.querySelectorAll('.ps-field-number.marked')].some(n=>n.textContent.includes('가상 A')));
      const drawings=screen.locator('[data-source=drawLayer]');
      await drawings.waitFor({state:'attached'});
      await screen.locator('[data-source=visionLayer]').waitFor({state:'attached'});
      assert.ok(await f.evaluate(()=>{
        const line=document.querySelector('[data-source=drawLayer] path').getBoundingClientRect();
        const tag=[...document.querySelectorAll('.ps-field-number')].find(n=>n.textContent.includes('가상 A')).getBoundingClientRect();
        // The freestanding arrow stays on the turf. Its passer keeps running
        // until pause, so a fixed distance between the two varies with the lens.
        const rect=document.getElementById('psFieldPeople').getBoundingClientRect();
        const m=mppNow(),{CX,CY}=PR();
        function project(p,height){
          const q=new THREE.Vector3((p.x-CX)/m,height,(p.y-CY)/m).project(renderCamera);
          return [rect.left+(q.x+1)*rect.width/2,rect.top+(1-q.y)*rect.height/2]
        }
        const [x,y]=project(state.drawings[0].pts[0],.018);
        const [px]=project(state.players[1],1.97);
        return Math.abs(line.left-x)<2&&Math.abs(line.bottom-y)<2&&
          Math.abs(tag.left+tag.width/2-px)<2&&line.bottom>tag.bottom
      }),'arrow stays on its ground point and label follows the runner');
      await press(f.locator('#fieldFx'));await drawings.waitFor({state:'detached'});
      await press(f.locator('#fieldFx'));await press(f.locator('#fieldArrow'));
      await drag();await screen.locator('.field-sketch path').waitFor();
      assert.ok(await f.evaluate(()=>window.__psAnimPause.held()&&state.drawings.length===2));
      await page.screenshot({path:SHOTS+'/'+mode+'-explain.png'});
      await f.locator('#fieldLabels').selectOption('focus');
      await f.waitForFunction(()=>document.querySelectorAll('.ps-field-number:not([hidden])').length===2);
      await press(f.locator('#fieldClear'));await screen.locator('.field-sketch path').waitFor({state:'detached'});
      await f.locator('#fieldLabels').selectOption('auto');
      await press(f.locator('#animPlay'));
      await f.waitForFunction(()=>animPlaying&&!window.__psAnimPause.held());
      console.log(engine,mode,'pause, zoom buttons, wheel, pinch, pan, labels, highlights, tactics, temporary arrows and resume passed');
      await cam.selectOption('close');await f.locator('#psFieldPeople[data-view=close]').waitFor();
      assert.ok(await f.evaluate(()=>pan.at(-1)[1]<pan[0][1]));
      await page.screenshot({path:SHOTS+'/'+mode+'-close.png'});
      await cam.selectOption('wide');await f.locator('#psFieldPeople[data-view=wide]').waitFor();
      await f.evaluate(()=>stopAnim());
      assert.deepEqual(await snapshot(),staged);
      assert.equal(await f.evaluate(()=>state.drawings.length),2);
      if(!training){
        assert.notEqual(await f.evaluate(()=>psFlushPendingReady()),false);
        assert.equal(await f.locator('#psSaveFailed').count(),0)
      }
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
