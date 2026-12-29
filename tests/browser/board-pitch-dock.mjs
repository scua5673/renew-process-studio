import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES} from '../fixtures/team-app.mjs';

const engine=process.env.PS_BROWSER_ENGINE||'chromium',browsers={};
SIZES.pitchDock={engine,ctx:{...(engine==='webkit'?SIZES.ipad.ctx:SIZES.desktop.ctx),
  viewport:{width:1800,height:1035},deviceScaleFactor:1}};
const fx=await startFixture();
try{
  for(const training of [false,true]){
    const {page,context,logs}=await openApp(fx,'pitchDock',{browsers,oneWindow:true,tilt3d:false,init:{fn:()=>{
      if(window===top&&location.pathname==='/studio/app.html')history.replaceState(null,'','?worktabs=1')
    }}});
    try{
      await page.locator('#psWorkTabs .workDoc').waitFor();
      if(training){
        await page.locator('#appSeg [data-app=home]').click();
        await page.locator('#coachHome [data-kind=train]').click()
      }
      const f=await (await page.waitForSelector(training?'iframe[data-work-slot]:visible':'#fBoard')).contentFrame();
      if(training)await f.locator('#epNameTop').waitFor();
      else{
        await f.waitForFunction(()=>window.__boardRestoreDone&&window._boardPrivateLoaded);
        if(await f.locator('#boardToolsToggle').isVisible())await f.locator('#boardToolsToggle').click()
      }
      const bar=f.locator('#ps-command-dock');
      await bar.waitFor();
      async function aligned(){
        await f.waitForFunction(()=>{
          const box=id=>document.getElementById(id).getBoundingClientRect();
          const stage=box('boardStage'),dock=box('ps-command-dock');
          const target=dock.width>stage.width?innerWidth/2:stage.left+stage.width/2;
          if(!dock.width||dock.left<-.5||dock.right>innerWidth+.5)return false;
          return [dock,box('animBar'),box('cmd-tool-row')].every(b=>
            !b.width||Math.abs(b.left+b.width/2-target)<1)
        },null,{timeout:5000});
        const missed=await bar.locator('button:visible:enabled').evaluateAll(buttons=>buttons.filter(el=>{
          if(!el.closest('#cmd-tool-row')&&el.id!=='animPlay')return false;
          const b=el.getBoundingClientRect();
          return !el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))
        }).map(el=>el.id||el.title));
        assert.deepEqual(missed,[])
      }
      if(!await f.locator('#animBar').isVisible())await f.locator('#ps-df-anim').click();
      await aligned();
      const panel=f.locator(training?'#editorPanel':'#boardTools');
      const toggle=f.locator(training?'.cf-panel-btn:visible':'#boardTools>header>button');
      await toggle.first().click();await panel.waitFor({state:'hidden'});await aligned();
      await (training?toggle.first():f.locator('#boardToolsToggle')).click();
      await panel.waitFor();await aligned();
      await f.locator('#ps-df-fold').click();await aligned();
      await bar.locator('#cmd-dock-handle .open').click();
      for(const width of [1512,1280,1024,1800]){
        await page.setViewportSize({width,height:width>=1512?1035:820});
        await f.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
        await aligned()
      }
      assert.deepEqual(logs.filter(x=>x.type==='pageerror'),[]);
      console.log('PASS',engine,training?'training':'board','pitch, panel, fold and resize')
    }finally{await context.close()}
  }
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
