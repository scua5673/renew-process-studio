import assert from 'node:assert/strict';
import {startFixture,openApp,A,WT,SIZES} from '../fixtures/team-app.mjs';

const fx=await startFixture(),browsers={},engine=process.env.PS_BROWSER_ENGINE||'chromium';
SIZES.desktop.engine=engine;
SIZES.desktop.ctx={viewport:{width:1100,height:1152},hasTouch:true};
if(engine==='chromium')SIZES.desktop.ctx.userAgent='Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
try{
  const {page,logs}=await openApp(fx,'desktop',{browsers,homeStart:true});
  page.setDefaultTimeout(20000);
  const home=page.locator('#coachHome:visible');
  await home.getByText('보관함에 저장된 자료가 없습니다.',{exact:true}).waitFor();
  async function receive(id,type,name){
    const at=Date.now();
    const item={libId:id,type,name,savedAt:at,editedAt:at,snap:{players:[]}};
    fx.lib.set(WT+'|'+id,{workspace_id:WT,lib_id:id,type,name,item,saved_at:at,updated_at:new Date(at).toISOString(),deleted_at:null,private:true,owner_id:A});
    await page.evaluate(()=>PSSync.syncNow('fixture-new-files'));
    await page.waitForFunction(async id=>(await document.querySelector('#fBoard').contentWindow.libGet()).some(f=>f.libId===id),id);
  }
  await receive('first','board','가상 전술');
  await home.locator('.pc-recent:visible').getByText('가상 전술',{exact:true}).waitFor();
  // Home cards now create directly. The rail still opens the training library.
  await page.locator('#appSeg [data-training-home]').click();
  await receive('second','train','가상 패스');
  await home.locator('.pc-recent:visible').getByText('가상 패스',{exact:true}).waitFor();
  await home.getByRole('button',{name:'저장된 훈련 불러오기'}).click();
  const search=home.getByRole('searchbox');
  await search.fill('압박');
  const list=home.locator('.pc-start-list');
  await receive('third','train','가상 압박');
  await list.getByRole('button',{name:'가상 압박',exact:true}).waitFor();
  assert.equal(await search.inputValue(),'압박');
  assert.equal(await list.getByText('가상 패스').count(),0);
  // Missing device copy, unchanged server and revision. Leave the sync metadata intact.
  await page.evaluate(()=>PSSync.syncNow('fixture-confirm'));
  await page.waitForFunction(()=>JSON.parse(localStorage.ps_sync_meta).ls?.rev===localStorage.cs_lib_rev);
  const retained=await page.evaluate(async()=>{
    const raw=(await storage.get('cs_drill_lib_v1')).value;
    await storage.del('cs_drill_lib_v1');
    return JSON.parse(raw).map(f=>f.libId).sort();
  });
  assert.deepEqual(retained,['first','second','third']);
  const nav=page.waitForNavigation({waitUntil:'domcontentloaded'});
  await page.evaluate(()=>document.getElementById('psBrand').click());
  await nav;
  await home.locator('.pc-recent:visible').getByText('가상 압박',{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(async()=>JSON.parse((await storage.get('cs_drill_lib_v1')).value).map(f=>f.libId).sort()),retained);
  const jump=home.getByRole('button',{name:'커뮤니티',exact:true});
  const cards=await home.locator('.pc-choices button').evaluateAll(items=>items.map(item=>{
    const {x,y,width,height}=item.getBoundingClientRect();
    return {x,y,width,height,kind:item.dataset.kind};
  }));
  assert.deepEqual(cards.map(card=>card.kind),['board','train','community']);
  assert.ok(cards.every((card,i)=>card.y===cards[0].y && Math.abs(card.width-cards[0].width)<1 &&
    card.height===cards[0].height && (!i || card.x>cards[i-1].x)));
  await jump.click();
  await page.frameLocator('#fComm').locator('#prTabRead').waitFor();
  assert.equal(await home.isVisible(),false);
  await page.locator('#appSeg [data-app="home"]').click();
  await home.locator('.pc-recent:visible').getByText('가상 압박',{exact:true}).waitFor();
  assert.equal(fx.writes.filter(w=>w.k.startsWith('ps_library:')).length,0);
  assert.deepEqual(logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text)),[]);
  console.log(JSON.stringify({engine,ok:true,test:'coach-library-refresh'}));
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
