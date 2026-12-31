// Use the normal coach entry and the real controls, with only synthetic storage.
import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES} from '../fixtures/team-app.mjs';

const fx=await startFixture(),browsers={};
SIZES.phone.engine=process.env.PS_BROWSER_ENGINE||'chromium';
try {
  const {page,logs}=await openApp(fx,'phone',{browsers,phoneStart:true,tilt3d:true});
  const home=page.locator('#coachHome'),frame=await (await page.locator('#fBoard').elementHandle()).contentFrame();
  const tap=async button=>{await button.tap();await page.waitForTimeout(250);};
  const fab=page.locator('#studioFab'),ribbon=page.locator('#studioRibbon button');
  const dock=k=>page.locator('#mobileStudioTools [data-id="'+k+'"]');
  await home.waitFor();
  assert.equal(await page.locator('#psPhoneBoardBtn:visible').count(),0);
  assert.equal(await page.locator('#appSeg [data-app=home]').isVisible(),true);
  await frame.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone);
  for(const kind of ['board','train']){
    await tap(home.locator('[data-kind="'+kind+'"]').first());
    await fab.waitFor();
    await frame.waitForFunction(()=>window.PSHand?.gridContext()&&window.__getBoardOrient()==='v');
    assert.equal(await page.locator('#appSeg').isVisible(),false);
    const before=await frame.evaluate(()=>state.players.length);
    await tap(fab);
    // Keyboard and placement controls are reached from More on small screens.
    await tap(dock('more'));
    const extra=frame.locator('#handExtra');
    if(kind==='board'){
      await tap(extra.getByText('도구 단축키',{exact:true}));
      await tap(frame.locator('#psToolKeyOv #dkClose'));
    }else{
      for(const label of ['PDF 저장','인쇄','나가기'])assert.ok(await extra.getByText(label,{exact:true}).isVisible(),label);
      await tap(extra.getByText('배치 도구',{exact:true}));
      await frame.locator('#psEditTools').waitFor();
      await tap(frame.getByRole('button',{name:'배치 도구 닫기',exact:true}));
    }
    await tap(fab);
    const toggle=frame.locator('#phGridToggle');
    assert.equal(await toggle.getAttribute('aria-pressed'),'true');
    await tap(dock('team'));
    await tap(frame.locator('#benchItems .chip:visible').nth(4));
    const add=async y=>{
      const rect=await page.locator('#fBoard').boundingBox();
      const [u,v]=await frame.evaluate(y=>{
        const r=PR();
        const p=new DOMPoint(r.L+r.PW*16.2/50,r.T+r.PH*y/34).matrixTransform(document.querySelector('#world').getScreenCTM());
        return [p.x,p.y];
      },y);
      await page.touchscreen.tap(Math.round(rect.x+u),Math.round(rect.y+v));
      await page.waitForTimeout(220);
    };
    for(const y of [9.2,17.2,25.7])await add(y);
    const positions=()=>frame.evaluate(()=>{
      const r=PR();
      return state.players.slice(-3).map(p=>[+((p.x-r.L)*50/r.PW).toFixed(3),+((p.y-r.T)*34/r.PH).toFixed(3)]);
    });
    assert.equal(await frame.evaluate(()=>state.players.length),before+3);
    const expected=[[16,9],[16,17],[16,25]];
    assert.deepEqual(await positions(),expected);
    assert.equal(await frame.locator('#phGridGuide').count(),0);
    await tap(frame.locator('#phTools .ph-primary'));
    if(kind==='board'){
      const count=await frame.evaluate(async()=>(await libGet()).length);
      await tap(ribbon.last());
      const save=frame.getByText('보관함에 저장',{exact:true}).filter({visible:true}).first();
      if(await save.isVisible())await tap(save);
      await frame.waitForFunction(async n=>(await libGet()).length>n,count);
      assert.deepEqual(await positions(),expected);
      await tap(ribbon.first());
      await tap(page.locator('#psTrainBtn'));
      await tap(frame.locator('.vc-act.edit:visible').first());
      await frame.waitForFunction(()=>window.PSPhoneBoardView.editingSavedBoard(window)&&window.PSHand.gridContext()&&window.__getBoardOrient()==='v');
      await fab.waitFor();
      assert.deepEqual(await positions(),expected);
      await tap(frame.locator('#vCreateCancel'));
      await tap(page.locator('#appSeg [data-app=home]'));
      await home.waitFor();
    }else{
      await tap(fab);
      await tap(dock('quick'));
      const title=frame.locator('#ph-epName');
      await title.fill('가상 간격 훈련');await title.blur();
      await tap(dock('pitch'));
      await tap(ribbon.last());
      await frame.waitForFunction(async()=>!!(await libGet()).find(x=>x.name==='가상 간격 훈련'));
      await tap(frame.locator('.vc-act.edit:visible').first());
      await fab.waitFor();
      await frame.waitForFunction(()=>state.players.length>=3);
      assert.deepEqual(await positions(),expected);
    }
  }
  // Selecting the former viewer is reversible and never replaces an open draft.
  const other=await openApp(fx,'phone',{browsers,phoneStart:true});
  const p=other.page;
  await p.locator('#coachHome').waitFor();
  await tap(p.locator('#gearBtn'));
  await tap(p.locator('#gearPop [data-gp-go="general"]'));
  const switcher=p.locator('#psMobileLayout');
  await tap(switcher);
  assert.equal(await switcher.getAttribute('aria-pressed'),'false');
  assert.equal(await p.evaluate(()=>PSMobileEditors.enabled),true);
  await p.reload();
  await p.locator('body.ps-team-open').waitFor();
  assert.equal(await p.evaluate(()=>PSMobileEditors.enabled),false);
  await p.locator('#psPhoneBoardBtn').waitFor({state:'attached'});
  assert.deepEqual(logs.concat(other.logs).filter(e=>e.type==='pageerror'&&!/ResizeObserver loop/.test(e.text)),[]);
  console.log('mobile home, board and training placement, save, reopen passed');
}finally{
  for(const b of Object.values(browsers))await b.close();
  await fx.close();
}
