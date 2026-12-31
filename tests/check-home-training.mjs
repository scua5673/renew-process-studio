// Local, synthetic check for Home -> new work tab -> training -> library.
import assert from 'node:assert/strict';
import {startFixture,openApp,SHOTS,SIZES} from './fixtures/team-app.mjs';
const fx=await startFixture(),browsers={},engine=process.env.PS_BROWSER_ENGINE||'chromium';
SIZES.desktop.engine=engine;
try{
  const {page,logs}=await openApp(fx,'desktop',{browsers,oneWindow:true});
  page.setDefaultTimeout(18000);
  await page.goto(new URL('?worktabs=1',page.url()).href);
  await page.locator('#psWorkTabs .workDoc').waitFor();
  await page.setViewportSize({width:1280,height:720});
  const home=()=>page.locator('#appSeg [data-app=home]').click();
  const launch=k=>page.locator('#coachHome [data-kind="'+k+'"]').click();
  const shot=name=>page.screenshot({path:SHOTS+'/'+engine+'-'+name+'.png'});
  await home();
  assert.deepEqual(await page.locator('.pc-choices button,.pc-tiles button').evaluateAll(a=>a.map(b=>b.dataset.kind)),
    ['board','train','community','book','setpiece','meeting','opp','analysis']);
  await shot('home');
  await launch('train');
  const frame=await (await page.locator('iframe[data-work-slot]:visible').elementHandle()).contentFrame();
  const tab=key=>frame.locator('#lk-tabs [data-tab='+key+']').click();
  const panel=frame.locator('#editorPanel');
  const name='가상 훈련 도구 확인';
  await frame.locator('#epNameTop').fill(name);
  await tab('settings');
  const content=panel.locator('.cmd-board-settings-content');
  const bar=panel.locator('.cmd-board-settings-tabs');
  assert.deepEqual(await bar.locator('button').allTextContents(),['운동장','선수','배치','움직임','내 화면']);
  const y=(await bar.boundingBox()).y;
  await shot('pitch');
  for(const key of ['pitch','look','form','motion','view']){
    await panel.locator('#cmd-board-settings-'+key+'-tab').click();
    assert.equal(await content.evaluate(el=>el.scrollTop),0);
    const range=await content.evaluate(el=>el.scrollHeight-el.clientHeight);
    if(key==='pitch')assert.ok(range>0);
    if(range>1){
      const r=await content.boundingBox();
      await page.mouse.move(r.x+r.width/2,r.y+r.height/2);
      await page.mouse.wheel(0,2400);
      await frame.waitForFunction(()=>{const c=document.querySelector('#editorPanel .cmd-board-settings-content');return c.scrollHeight-c.clientHeight-c.scrollTop<2;});
      assert.equal((await bar.boundingBox()).y,y);
    }
  }
  await panel.locator('#cmd-board-settings-pitch-tab').click();
  for(const tone of ['calm','navy','train']){
    await panel.locator('.bt-presets [data-tone='+tone+']').click();
    assert.equal(await frame.evaluate(()=>document.documentElement.dataset.pitch||'navy'),tone);
  }
  console.log(engine,'settings and scroll passed');
  await tab('tools');
  const gear=panel.locator('.lk-equipment button');
  const items=await gear.evaluateAll(a=>a.map(b=>b.dataset.pick));
  assert.deepEqual(items,['cone','marker-red','marker-yellow','marker-green','goalH','minigoal','ball','dummy','pole','ladder','hurdle','minihurdle']);
  await panel.locator('.gear-colors [data-tone="#2f6df0"]').click();
  await shot('tools');
  const field=frame.locator('#boardStage > svg.board');
  const box=await field.boundingBox();
  for(const [i,key] of items.entries()){
    const tile=panel.locator('[data-pick="'+key+'"]');
    const x=box.x+box.width*(.18+.16*(i%4)),y=box.y+box.height*(.26+.18*Math.floor(i/4));
    if(i===0){
      await tile.scrollIntoViewIfNeeded();
      const from=await tile.boundingBox();
      await page.mouse.move(from.x+from.width/2,from.y+from.height/2);
      await page.mouse.down();await page.mouse.move(x,y,{steps:10});await page.mouse.up();
    }else{
      await tile.click();await page.mouse.click(x,y);
    }
    assert.equal(await frame.evaluate(()=>state.equipment.length),i+1,key);
  }
  const readings=()=>frame.evaluate(()=>state.equipment.map(it=>[it.team,it.color]));
  const saved=await readings();
  assert.deepEqual(saved.slice(0,4).map(it=>it[1]),['#2f6df0','#e23b3b','#d4a017','#34a56f']);
  await panel.locator('[data-dock=undoBtn]').click();
  assert.equal((await readings()).length,11);
  await panel.locator('[data-dock=redoBtn]').click();
  assert.deepEqual(await readings(),saved);
  await panel.locator('.lk-link').first().click();
  await panel.locator('.bt-format [data-format="8"]').click();
  assert.ok(await panel.locator('.eh-f[data-f="331"]').first().isVisible());
  assert.ok(await panel.locator('.eh-f[data-f="433"]').first().isHidden());
  await tab('tools');
  assert.equal(await gear.count(),12);
  await tab('details');
  console.log(engine,'equipment, undo/redo and formations passed');
  await frame.locator('#editorDone').click();
  await frame.waitForFunction(async n=>(await libGet()).some(d=>d.name===n),name);
  const record=await frame.evaluate(async n=>(await libGet()).find(d=>d.name===n),name);
  await frame.evaluate(id=>openLibDrawEditor(id,false),record.libId);
  await frame.locator('#editorModal.on').waitFor();
  assert.deepEqual(await readings(),saved);
  await frame.locator('#trainingStrip .tr-add:not(.tr-lib)').click();
  assert.equal(await frame.locator('#trainingStrip .tr-tab').count(),2);
  assert.equal(await page.locator('.workDoc').count(),2);
  await home();await launch('analysis');
  await page.frameLocator('#fAnalysis').locator('#teamForm #teamName').waitFor();
  assert.deepEqual(logs.filter(x=>x.type==='pageerror').map(x=>x.text?.slice(0,100)),[]);
  console.log(engine,'save, reopen, training tabs, team form passed');
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
