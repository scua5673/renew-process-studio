import assert from 'node:assert/strict';
import {startFixture,openApp,SHOTS,SIZES} from './fixtures/team-app.mjs';

const fx=await startFixture(),browsers={},engine=process.env.PS_BROWSER_ENGINE||'chromium';
const touch=engine==='webkit';
SIZES.desktop.engine=engine;
SIZES.desktop.ctx={viewport:{width:touch?1100:1512,height:touch?820:940},hasTouch:touch,deviceScaleFactor:1};
try{
  for(const mode of ['train','board']){
    const training=mode==='train';
    const {page,context,logs}=await openApp(fx,'desktop',{browsers,oneWindow:true,dark:touch});
    page.setDefaultTimeout(10000);
    const press=button=>touch?button.tap():button.click();
    await page.goto(new URL('?worktabs=1',page.url()).href);
    await page.locator('#psWorkTabs .workDoc').waitFor();
    if(training){
      await press(page.locator('#appSeg [data-app=home]'));
      await press(page.locator('#coachHome [data-kind=train]'));
    }
    let f=await (await page.locator(training?'iframe[data-work-slot]:visible':'#fBoard').elementHandle()).contentFrame();
    const panel=f.locator(training?'#editorPanel':'#boardTools');
    if(training)await f.locator('#epNameTop').fill('다중 선택 가상 훈련');
    else{
      await f.waitForFunction(()=>window.__boardRestoreDone&&window._boardPrivateLoaded);
      await f.evaluate(()=>{
        applyFormationTo('blue','433');applyFormationTo('red','442');
        ensureAnimMode(true);document.getElementById('animAdd').click();
      });
      await f.waitForFunction(()=>anim.frames.length>=2);
    }
    await press(panel.locator(training?'[data-tab=available]':'[data-bt-tab=available]'));
    const root=panel.locator('#training-pool'),cards=root.locator('.cards button');
    const tray=root.locator('.pool-selection'),grip=root.locator('.pool-grip');
    const players=()=>f.evaluate(()=>state.players.map(p=>[p.id,p.team,p.name||'',p.x,p.y,p.poolId]));
    const history=key=>f.evaluate(k=>document.getElementById(k+'Btn').click(),key);
    const shot=async(name,el=panel)=>{
      await f.locator('#cs-ftoast[aria-hidden=false]').waitFor({state:'detached'});
      await el.screenshot({path:SHOTS+'/'+mode+'-'+name+'.png',animations:'disabled'});
    };
    await cards.first().waitFor();
    const before=await players(),source=await f.evaluate(()=>localStorage.getItem('scout_tool_v1'));
    const pitch=await f.locator('#boardStage>svg.board').boundingBox();
    async function drag(from,success){
      const a=await from.boundingBox();
      await page.mouse.move(a.x+15,a.y+14);await page.mouse.down();
      await page.mouse.move(pitch.x+pitch.width*.5,success?pitch.y+pitch.height*.5:15,{steps:14});
      const ghost=f.locator('.pool-drag');
      assert.match(await ghost.innerText(),/4명 함께 배치/);
      if(success)await shot('drag',page);
      await page.mouse.up();
      assert.equal(await ghost.count(),0);
    }
    assert.equal(await cards.count(),18);
    await press(cards.first());await press(cards.nth(1));await press(cards.first());
    assert.equal(await grip.locator('strong').textContent(),'1명 선택');
    await press(tray.locator('button'));
    assert.ok(await tray.isHidden());
    await press(cards.first());await press(cards.nth(2));
    const start=await cards.first().boundingBox();
    await page.mouse.move(start.x+10,start.y+10);await page.mouse.down();
    await page.mouse.move(start.x-20,start.y+10,{steps:3});
    await f.locator('.pool-drag').waitFor();
    await page.keyboard.press('Escape');await page.mouse.up();
    assert.equal(await f.locator('.pool-drag').count(),0);
    assert.equal(await root.locator('.cards [aria-pressed=true]').count(),0);
    assert.ok(await tray.isHidden());
    if(!training)await press(root.locator('[data-side=green]'));
    const search=root.locator('[type=search]');
    await search.fill('가상 선수 3');await search.blur();
    await press(cards.first());await search.fill('');await search.blur();
    await press(root.locator('[data-by=club]'));
    assert.equal(await cards.nth(1).getAttribute('aria-pressed'),'true');
    await press(root.locator('[data-by=""]'));
    await press(cards.nth(1));await press(cards.first());await press(cards.nth(3));
    assert.equal(await grip.locator('strong').textContent(),'4명 선택');
    assert.equal(await root.locator('.cards [aria-pressed=true]').count(),4);
    await page.mouse.move(50,50);await shot('selected');
    assert.ok(await tray.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    const scroll=training?panel:root;
    const top=await scroll.evaluate(e=>e.scrollTop);
    await scroll.evaluate(e=>e.scrollTop=e.scrollHeight);
    const last=await cards.last().boundingBox(),bar=await tray.boundingBox(),box=await panel.boundingBox();
    assert.ok(last.y+last.height<=bar.y&&bar.y+bar.height<=box.y+box.height);
    await press(cards.last());await press(cards.last());
    await scroll.evaluate((e,y)=>e.scrollTop=y,top);
    await drag(grip,false);
    assert.deepEqual(await players(),before);
    assert.equal(await grip.locator('strong').textContent(),'4명 선택');
    await drag(training?grip:cards.first(),true);
    const after=await players(),added=after.slice(before.length);
    assert.deepEqual(after.slice(0,before.length),before);
    assert.deepEqual(added.map(p=>p[2]),[3,2,1,4].map(n=>'가상 선수 '+n));
    assert.ok(added.every(p=>p[1]===(training?'blue':'green')));
    assert.equal(new Set(after.map(p=>p[0])).size,after.length);
    assert.equal(new Set(added.map(p=>p.slice(3,5).join(','))).size,4);
    assert.equal(await root.locator('.cards button:disabled').count(),4);
    assert.ok(await tray.isHidden());
    if(!training)assert.ok(await f.evaluate(()=>anim.frames.every(frame=>frame.snap.players.length===state.players.length)));
    await shot('placed',page);
    await history('undo');
    assert.deepEqual(await players(),before);
    if(!training)assert.ok(await f.evaluate(()=>anim.frames.every(frame=>frame.snap.players.length===state.players.length)));
    await history('redo');
    assert.deepEqual(await players(),after);
    await press(root.locator('[type=checkbox]'));
    await press(cards.first());await press(cards.nth(1));
    const dx=pitch.x+pitch.width*.39,dy=pitch.y+pitch.height*.31;
    if(touch)await page.touchscreen.tap(dx,dy);else await page.mouse.click(dx,dy);
    const saved=await players();
    assert.equal(saved.length,before.length+6);
    assert.equal(await cards.count(),12);
    assert.equal(await f.evaluate(()=>localStorage.getItem('scout_tool_v1')),source);
    if(training){
      await press(panel.locator('[data-tab=details]'));
      await press(f.locator('#editorDone'));
      await f.waitForFunction(async()=>(await libGet()).some(d=>d.name==='다중 선택 가상 훈련'));
      await f.evaluate(async()=>openLibDrawEditor((await libGet()).find(d=>d.name==='다중 선택 가상 훈련').libId,false));
      await f.locator('#editorModal.on').waitFor();
    }else{
      assert.equal(await f.evaluate(()=>__boardSaveExplicit({quiet:true,noLink:true})),true);
      await page.reload();
      f=await (await page.locator('#fBoard').elementHandle()).contentFrame();
      await f.waitForFunction(()=>window.__boardRestoreDone&&window._boardPrivateLoaded&&boardPrivateCurrent(_boardPrivateOwner));
    }
    assert.deepEqual(await players(),saved);
    assert.deepEqual(logs.filter(l=>l.type==='pageerror').map(l=>l.text.slice(0,125)),[]);
    console.log(engine,mode,'selection toggles, filters, cancelled drag, 4-player drag, one-step undo/redo, 2-player tap, save/reopen passed');
    await context.close();
  }
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
