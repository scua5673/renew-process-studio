import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES,A,WT} from '../fixtures/team-app.mjs';
const fx=await startFixture(),browsers={};
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'phone':'desktop');
SIZES[size].engine=engine;
try{
  const {page,logs}=await openApp(fx,size,{browsers,homeStart:true,csp:true});
  const state=()=>page.evaluate(()=>[PSPerms.role(),PSSync.activeWs(),localStorage.cs_perms_v1,document.body.dataset.psApp]);
  const initial=await state();
  assert.equal(await page.locator('#appSeg [data-app="idp"]').isVisible(),false);
  await page.locator('#gearBtn').click({timeout:5000});
  await page.locator('[data-gp-go="general"]').click();
  await page.locator('#playerPreviewOpen').click({timeout:5000});
  for(const tab of ['idp','process','board','community']){
    if(tab!=='idp')await page.locator('[data-preview="'+tab+'"]').click();
    const f=page.frameLocator('#playerPreview iframe');
    const ready={idp:'body.ps-player-role',process:'body.ps-player-schedule',board:'body.ps-viewonly',community:'#prSeg'};
    await f.locator(ready[tab]).waitFor({state:'attached',timeout:15000});
    await f.locator('body[data-preview-locked]').waitFor({state:'attached',timeout:10000});
    assert.equal(await page.locator('#playerPreview iframe').getAttribute('sandbox'),'allow-scripts');
    assert.equal(await f.locator("body").evaluate(()=>{try{return parent.document.body===null;}catch(e){return e.name==="SecurityError";}}),true);
    assert.equal(await f.locator('input:enabled,textarea:enabled,select:enabled').count(),0);
    if(tab==='idp'){
      assert.ok(await f.locator('body.ps-player-role').count());
      await f.locator('#layers [data-l="goal"]').click({timeout:3000});
      await f.locator('[data-idp-layer="goal"]').waitFor({timeout:3000});
    }
  }
  await page.locator('#playerPreview [data-exit]').click();
  assert.deepEqual(await state(),initial);
  await page.locator('#gearBtn').click();
  await page.locator('[data-gp-go="general"]').click();
  await page.locator('#playerPreviewOpen').click();
  const permissions=fx.db.get(WT+'|cs_perms_v1'),data=JSON.parse(permissions.v);
  data.members[A].role='player';
  permissions.v=JSON.stringify(data);
  await page.evaluate(({raw,wid})=>{
    const list=JSON.parse(localStorage.ps_ws_list);
    list.find(w=>w.id===wid).role='member';
    localStorage.ps_ws_list=JSON.stringify(list);
    localStorage.cs_perms_v1=raw;
    dispatchEvent(new CustomEvent('ps-sync-state'));
  },{raw:permissions.v,wid:WT});
  await page.locator('#playerPreview').waitFor({state:'hidden',timeout:5000});
  assert.equal(await page.locator('#playerPreviewOpen').evaluate(b=>b.hidden),true);
  assert.deepEqual(logs.filter(l=>l.type==='pageerror'&&!/Service Worker is disabled because the context is sandboxed/i.test(l.text)).map(l=>l.text),[]);
  console.log(engine,size,'player preview OK');
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
