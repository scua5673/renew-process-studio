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
    // Simulate the deferred training script arriving just after the first tap.
    const restore=kind==='train'?await frame.evaluateHandle(()=>{
      const start=window.psStartCreation;
      window.psStartCreation=undefined;
      return ()=>{window.psStartCreation=start;};
    }):null;
    await tap(home.locator('[data-kind="'+kind+'"]').first());
    if(restore)await restore.evaluate(run=>run());
    await fab.waitFor();
    await frame.waitForFunction(()=>window.PSHand?.gridContext()&&window.__getBoardOrient()==='v');
    assert.equal(await page.locator('#appSeg').isVisible(),false);
    if(kind==='board'){
      // The vertical pitch must fit inside the phone, with no bare strips behind either goal.
      await frame.waitForFunction(()=>{
        const field=document.querySelector('#board').getBoundingClientRect();
        const layers=Array.from(document.querySelectorAll('#navySurface>rect'));
        const r=PR(),m=document.querySelector('#world').getScreenCTM();
        const a=new DOMPoint(r.L,r.T).matrixTransform(m),b=new DOMPoint(r.R,r.B).matrixTransform(m);
        const inset=Math.min(a.x,b.x)-field.left;
        return inset>=4&&inset<11&&Math.min(a.y,b.y)>field.top&&Math.max(a.y,b.y)<field.bottom&&
          layers.length===2&&layers.every(layer=>{
            const rect=layer.getBoundingClientRect();
            return rect.top<=field.top&&rect.bottom>=field.bottom;
          });
      });
    }else{
      // The grid must reach both edges of the editor, even behind the add button.
      const add=await fab.boundingBox(),host=await page.locator('#fBoard').boundingBox();
      await frame.waitForFunction(buttonTop=>{
        const tabs=document.querySelector('#phTrain')?.getBoundingClientRect();
        const field=document.querySelector('#board').getBoundingClientRect();
        const grid=document.querySelector('#trainGrid')?.getBoundingClientRect();
        const r=PR(),m=document.querySelector('#world').getScreenCTM();
        const a=new DOMPoint(r.L,r.T).matrixTransform(m),b=new DOMPoint(r.R,r.B).matrixTransform(m);
        const inset=Math.min(a.x,b.x)-field.left;
        return tabs&&grid&&Math.abs(field.top-tabs.bottom)<1&&Math.abs(field.bottom-innerHeight)<1&&
          grid.top<=field.top&&grid.bottom>=field.bottom&&inset>=4&&inset<11&&
          Math.min(a.y,b.y)>field.top+14&&Math.max(a.y,b.y)<buttonTop-4;
      },add.y-host.y);
    }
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
    const add=async (y,x=16.2)=>{
      const rect=await page.locator('#fBoard').boundingBox();
      const [u,v]=await frame.evaluate(([x,y])=>{
        const r=PR();
        const p=new DOMPoint(r.L+r.PW*x/50,r.T+r.PH*y/34).matrixTransform(document.querySelector('#world').getScreenCTM());
        return [p.x,p.y];
      },[x,y]);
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
    await tap(fab);
    await tap(dock('gear'));
    await tap(frame.locator('#railEquip .chip:visible').first());
    await add(9,32);
    await add(25,32);
    await tap(frame.locator('#phTools .ph-primary'));
    const sizes=()=>frame.evaluate(()=>state.equipment.slice(-2).map(e=>e.scale??1));
    const defaults=kind==='train'?[1.39,1.39]:[1,1];
    assert.deepEqual(await sizes(),defaults);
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
      assert.deepEqual(await sizes(),defaults);
      await tap(frame.locator('#vCreateCancel'));
      await tap(page.locator('#appSeg [data-app=home]'));
      await home.waitFor();
    }else{
      await tap(fab);
      await tap(dock('quick'));
      await frame.waitForFunction(()=>{
        const field=document.querySelector('#board').getBoundingClientRect();
        const drawer=document.querySelector('#phDrawer').getBoundingClientRect();
        const m=document.querySelector('#world').getScreenCTM();
        // The vertical pitch includes the nets, which extend beyond the goal lines.
        const a=new DOMPoint(0,H/2).matrixTransform(m),b=new DOMPoint(W,H/2).matrixTransform(m);
        return drawer.height>0&&Math.min(a.y,b.y)>field.top&&Math.max(a.y,b.y)<Math.min(field.bottom,drawer.top);
      });
      const title=frame.locator('#ph-epName');
      await title.fill('가상 간격 훈련');await title.blur();
      await tap(dock('pitch'));
      await tap(ribbon.last());
      await frame.waitForFunction(async()=>!!(await libGet()).find(x=>x.name==='가상 간격 훈련'));
      await tap(frame.locator('.vc-act.edit:visible').first());
      await fab.waitFor();
      await frame.waitForFunction(()=>state.players.length>=3);
      assert.deepEqual(await positions(),expected);
      assert.deepEqual(await sizes(),defaults);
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
