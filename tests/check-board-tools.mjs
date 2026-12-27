import {startFixture,openApp,ready} from './fixtures/team-app.mjs';
import assert from 'node:assert/strict';
const fx=await startFixture(),browsers={},size=process.argv[2]||'desktop';
try{
 const {page:p,logs}=await openApp(fx,size,{browsers,dark:process.env.DARK==='1'});
 p.setDefaultTimeout(8000);
 const b=await p.locator('#fBoard').elementHandle(),f=await b.contentFrame();

 await p.locator('#appSeg [data-app=board]:not([data-train])').evaluate(n=>n.click());
 await f.waitForFunction(()=>window.__boardRestoreDone);
  const tools=f.locator('#boardTools'),open=f.locator('#boardToolsToggle'),fold=tools.locator('header button[aria-controls=boardTools]');
  const pick=key=>tools.locator('[data-pick="'+key+'"]'+(key==='player'?'[data-team=blue]':''));
  const data=()=>f.evaluate(()=>[state.players.length,state.equipment.length,state.drawings.length,document.body.dataset.tool]);
  const stage=f.locator('#boardStage > svg.board');
  const drag=async (key,x,y)=>{
    await pick(key).scrollIntoViewIfNeeded();
    const a=await pick(key).boundingBox(),box=await stage.boundingBox();
    await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down();
    await p.mouse.move(box.x+box.width*x,box.y+box.height*y,{steps:16});await p.mouse.up();
  };
  await tools.waitFor();
  assert.equal(await tools.locator('.lk-team-row [data-pick]').count(),20);
  assert.equal(await tools.locator('.lk-board-gear [data-pick]').count(),10);
  assert.equal(await tools.locator('[data-pick]').count(),45);
  const tabs=tools.locator('.bt-tabs button');
  assert.deepEqual(await tabs.allTextContents(),['작전판 도구','보드 설정','가용인원']);
  const before=await data();
  await tabs.last().click();
  await tools.locator('#training-pool').waitFor();
  assert.ok(await pick('pass').isHidden());
  await tabs.nth(1).click();
  assert.equal(await tools.locator('#training-pool').count(),0);
  await tools.locator('.bt-inline-settings').waitFor();
  assert.equal(await tabs.nth(1).getAttribute('aria-pressed'),'true');
  assert.ok(await pick('pass').isHidden());
  const settings=tools.locator('.cmd-board-settings-content');
  const menus=tools.locator('.cmd-board-settings-tabs button');
  await tools.locator('#cmd-board-settings-motion-tab').waitFor();
  assert.equal(await menus.count(),5);
  for(const name of ['pitch','look','form','motion','view']){
    const section=tools.locator('#cmd-board-settings-'+name+'-tab');
    await section.click();
    assert.equal(await section.getAttribute('aria-selected'),'true');
    assert.equal(await settings.evaluate(el=>el.scrollTop),0);
    if(name==='form'){
      await tools.locator('[data-format="8"]').click();
      assert.ok(await tools.locator('.eh-f[data-f="331"]').first().isVisible());
      assert.ok(await tools.locator('.eh-f[data-f="433"]').first().isHidden());
      await tools.locator('[data-format="all"]').click();
    }
    if(name==='motion')assert.ok(await tools.locator('.bt-playback').isVisible());
    if(size==='desktop' && await settings.evaluate(el=>el.scrollHeight>el.clientHeight+1)){
      const box=await settings.boundingBox(),y=(await section.boundingBox()).y;
      await p.mouse.move(box.x+box.width/2,box.y+box.height/2);
      await p.mouse.wheel(0,1800);
      await f.waitForFunction(()=>{
        const el=document.querySelector('#boardTools .cmd-board-settings-content');
        return el.scrollTop>0 && el.scrollHeight-el.clientHeight-el.scrollTop<2;
      },null,{timeout:3000});
      assert.equal((await section.boundingBox()).y,y);
    }
  }
  await menus.first().click();
  await tools.locator('#cmdOrientSeg [data-o="v"]').click();
  await tools.locator('#cmdOrientSeg [data-o="h"]').click();
  await p.waitForTimeout(450);
  await tabs.first().click();
  assert.deepEqual(await data(),before);
  assert.equal(await tabs.first().getAttribute('aria-pressed'),'true');
  const area=await stage.boundingBox(),pan=await tools.boundingBox();
  assert.ok(area.x+area.width<=pan.x);
  const prior=await data();
  await pick('pass').click();
  assert.equal((await data())[3],'pass');
  await tools.locator('[data-ink="#ff453a"]').click();
  assert.equal(await f.evaluate(()=>state.color),'#ff453a');
  await pick('move').click();
  await drag('player',.33,.36);
  await f.waitForFunction(x=>state.players.length===x+1,prior[0]);
  await drag('cone',.66,.62);
  await f.waitForFunction(x=>state.equipment.length===x+1,prior[1]);
  await tools.locator('[data-dock="undoBtn"]').click();
  assert.equal((await data())[1],prior[1]);
  await tools.locator('[data-dock="redoBtn"]').click();
  assert.equal((await data())[1],prior[1]+1);
  const placed=await data();
  await fold.click();await open.waitFor();
  const free=await stage.boundingBox();assert.ok(free.width>area.width+250);
  assert.deepEqual(await data(),placed);
  await f.evaluate(()=>document.querySelector('#toolSeg [data-tool="pass"]').click());
  await open.click();
  assert.equal(await pick('pass').getAttribute('aria-pressed'),'true');
  await pick('move').click();
  await fold.click();
  await p.reload();await ready(p);
  const frame=await (await p.locator('#fBoard').elementHandle()).contentFrame();
  await frame.locator('#boardToolsToggle').waitFor();
  await frame.locator('#boardToolsToggle').click();await frame.locator('#boardTools').waitFor();
  await frame.locator('#boardTools [data-bt-tab=available]').click();
  await frame.locator('#boardTools #training-pool .cards button').first().waitFor();
  await p.evaluate(()=>document.querySelector('#appSeg [data-app=design]').click());
  await frame.locator('#dfNew').click();
  await frame.locator('#vCreateChooser .vcc-item').filter({hasText:'훈련 설계'}).click();
  await frame.locator('#editorModal.on').waitFor();
  assert.ok(await frame.locator('#boardTools').isHidden());
  await frame.locator('#lk-tabs [data-tab=available]').click();
  await frame.locator('#editorPanel #training-pool .cards button').first().waitFor();
  assert.ok(await frame.locator('#training-pool [data-grids="1"]').isVisible());
  assert.equal(await frame.locator('#training-pool .board-teams button').count(),0);
  await frame.locator('#lk-tabs [data-tab=tools]').click();
  await frame.locator('#editorPanel #lk-tools [data-pick=pass]').click();
  assert.equal(await frame.locator('#lk-tools').count(),1);
  assert.deepEqual(logs.filter(l=>l.type==='pageerror'),[]);
  console.log(size,'board tools, drag, undo, fold and training switch passed');
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
