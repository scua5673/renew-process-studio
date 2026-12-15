import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SIZES,SHOTS} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture(),browsers={};
if(engine==='chromium')SIZES.phone.ctx.userAgent='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const problems=[];
async function check(frame,locator,label,minWidth=44){
  const result=await locator.evaluateAll(es=>es.map(e=>{
    const b=e.getBoundingClientRect(),hit=(x,y)=>e.contains(document.elementFromPoint(b.left+x,b.top+y));
    const ok=[[b.width/2,b.height/2],[4,b.height/2],[b.width-4,b.height/2],[b.width/2,4],[b.width/2,b.height-4]].every(([x,y])=>hit(x,y));
    return [e.id||e.title||e.textContent.slice(0,8),Math.round(b.width),Math.round(b.height),ok];
  }).filter(([,w,h])=>w&&h));
  console.log(label,JSON.stringify(result));
  if(!result.length||result.some(([,w,h,hit])=>w<minWidth||h<44||!hit))problems.push(label);
  assert.ok(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'page fits '+label);
}
try{
 for(const size of ['ipad','phone']){
  SIZES[size].engine=engine;
  const {page,context,logs}=await openApp(fx,size,{browsers,examples:true});
  const f=await(await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();
  await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&window._boardPrivateLoaded);
  if(size==='ipad'){
    await f.locator('#boardManualSave').waitFor({state:'visible',timeout:12000});
    await page.waitForTimeout(650);
    await check(f,f.locator('#boardPageStrip :is(#boardManualSave,#bpAddPage,#ehDoor,#bpBoardSettings,#tbExport,.bp-tab)'),'board');
    await check(f,f.locator('#toolSeg>button,#undoBtn,#redoBtn,#viewBtn,#ps-df-toggles>button,#lineStyleBtn'),'tools');
    await page.screenshot({path:path.join(SHOTS,'tablet.png')});
    await f.locator('#toolSeg [data-tool="move"]').tap({position:{x:20,y:4},timeout:5000});
  }
  await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
  await f.locator('#drillFiles .vcard').first().waitFor({timeout:22000});
  await page.waitForTimeout(1000);
  for(const width of size==='phone'?[320,390,430]:[1100,820]){
    await page.setViewportSize({width,height:width===820?1100:820});
    await page.waitForTimeout(850);
    for(const mode of ['list','cards']){
      const toggle=f.locator('#vaultBar .vviewtog[data-view='+mode+']');
      await toggle.evaluate(e=>e.scrollIntoView({block:'center'}));
      await page.waitForTimeout(320);
      if(!await toggle.evaluate(e=>e.classList.contains('on'))){
        // A no-op refresh in the middle of a tap must preserve the target.
        await toggle.evaluate(e=>e.addEventListener('pointerdown',()=>{window.renderDrillFiles();},{once:true}));
        // WebKit sends touchscreen coordinates in the scaled visual viewport.
        // Chromium accepts CSS coordinates in the full layout viewport.
        const b=await toggle.boundingBox(),scale=engine==='webkit'?await page.evaluate(()=>visualViewport.scale):1;
        await page.touchscreen.tap((b.x+b.width/2)*scale,(b.y+b.height/2)*scale);
        await page.waitForTimeout(600);
      }
      assert.equal(await f.evaluate(()=>window.__vaultView),mode,'one tap at '+width);
      const card=f.locator('#drillFiles.v'+mode+' .vcard').first();
      await card.waitFor({timeout:6000});
      const actions=card.locator('.vc-act.view,.vc-act.edit,.vc-more');
      await actions.first().evaluate(e=>e.scrollIntoView({block:'center'}));
      await page.waitForTimeout(300);
      await check(f,actions,width+'-'+mode);
      await page.screenshot({path:path.join(SHOTS,width+'-'+mode+'.png')});
    }
  }
  const more=f.locator('#drillFiles .vcard').first().locator('.vc-more');
  await more.evaluate(e=>e.scrollIntoView({block:'center'}));
  await page.waitForTimeout(300);
  const box=await more.boundingBox(),scale=engine==='webkit'?await page.evaluate(()=>visualViewport.scale):1;
  await page.touchscreen.tap((box.x+box.width/2)*scale,(box.y+5)*scale);
  await f.locator('#vMenu').getByRole('button',{name:'보기',exact:true}).waitFor({timeout:5000});
  assert.deepEqual(logs.filter(x=>x.type==='pageerror'&&!/ResizeObserver loop/.test(x.text)),[]);
  await context.close();
 }
 assert.deepEqual(problems,[]);
}finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close();}
