import assert from 'node:assert/strict';
import {startFixture,openApp} from '../fixtures/team-app.mjs';
const fx=await startFixture(), browsers={};
try{
  const {page,logs}=await openApp(fx,process.env.PS_SIZE||'desktop',{browsers,oneWindow:true});
  await page.goto(new URL('?worktabs=1',page.url()).href);
  await page.waitForFunction(()=>typeof window.__psShowApp==='function'&&!document.body.classList.contains('ps-booting'));
  await page.evaluate(()=>window.__psShowApp('design'));
  page.setDefaultTimeout(8500);
  const plus=async kind=>{
    await page.click('.addWork');
    await page.click('#psWorkMenu button:nth-child('+kind+')');
    const f=await page.locator('[data-work-slot]').last().elementHandle();
    return f.contentFrame();
  };
  const a=await plus(1);
  await a.waitForSelector('#vCreateBar.on');
  await a.click('#bpAddPage');
  await a.waitForFunction(()=>__psPages.exportList()?.length===2);
  await a.waitForSelector('.tb-tabs .bp-tab[aria-current=page]');
  assert.equal(await a.locator('.bp-tab.on > span').first().textContent(),'페이지 2');
  assert.ok(await a.locator('#bpAddPage').evaluate(b=>parseFloat(getComputedStyle(b).fontSize)>=12));
  await a.locator('.tb-tabs .bp-tab').first().click();
  await a.locator('.tb-tabs .bp-tab').nth(1).click();
  const b=await plus(1);
  await b.waitForSelector('#vCreateBar');
  assert.equal(await b.evaluate(()=>__psPages.exportList()?.length||1),1);
  const c=await plus(2);
  await c.fill('#epNameTop','가상 훈련');
  const settings=c.locator('#lk-tabs [data-tab=settings]');
  await settings.click();
  await c.click('#editorPanel #cmd-board-settings-look-tab');
  await c.click('#editorPanel #cmd-board-settings-pitch-tab');
  if(process.env.PS_TAB_SHOT)await page.screenshot({path:process.env.PS_TAB_SHOT});
  const pitch=c.locator("#editorPanel #pitchSeg");
  assert.equal(await pitch.locator("button.on").getAttribute("data-p"),"train");
  for(const value of ["calm","train"]){
    await pitch.locator("[data-p="+value+"]").click();
    assert.equal(await c.evaluate(()=>document.documentElement.dataset.pitch),value);
  }
  await c.click('#lk-tabs [data-tab=tools]');
  assert.equal(await c.locator('#editorPanel #cmd-board-settings-pop').count(),0);
  await c.click('#lk-tabs [data-tab=available]');
  await c.waitForSelector('#training-pool');
  await c.click('#lk-tabs [data-tab=details]');
  await c.click('#trainingStrip .tr-add');
  assert.equal(await c.locator('#trainingStrip .tr-tab').count(),2);
  assert.equal(await page.locator('.workDoc').count(),4);
  await page.click('.workDoc:nth-child(2) button');
  assert.equal(await a.evaluate(()=>__psPages.exportList()?.length),2);
  await a.evaluate(()=>{state.players=[{id:901,team:'blue',num:7,x:300,y:370}];renderTokens();});
  if(process.env.PS_PAGE_SHOT)await page.screenshot({path:process.env.PS_PAGE_SHOT});
  await a.click('#vCreateSave');
  await a.fill('#pssName','가상 탭 저장');
  await a.click('#pssOk');
  await a.waitForFunction(()=>!_vaultBoardContext);
  await page.click('.workDoc:nth-child(4) button');
  assert.equal(await c.inputValue('#epNameTop'),'가상 훈련');
  await page.click('#psWorkTabs button:text-is("불러오기")');
  const vault=await (await page.locator('[data-work-slot]').last().elementHandle()).contentFrame();
  await vault.locator('.vcard').filter({hasText:'가상 탭 저장'}).first().waitFor();
  const row=vault.locator('.vcard').filter({hasText:'가상 탭 저장'}).first();
  await row.click({position:{x:60,y:12}});
  await row.locator('.vc-act.edit').click();
  await vault.waitForSelector('#vCreateBar.on');
  await vault.waitForFunction(()=>__psPages.exportList()?.length===2);
  const pages=await vault.evaluate(()=>[0,1].map(i=>{
    if(__psPages.curName()!=='페이지 '+(i+1))__psPages.pageNav(1);
    return captureSnap().players.map(x=>x.num);
  }));
  assert.deepEqual(pages,[[],[7]]);
  assert.deepEqual(logs.filter(x=>x.type==='pageerror').map(x=>x.text?.slice(0,100)),[]);
  console.log('tabs, pages, training, vault save and reopen passed');
  // Reopen the personal board even when a vault document was the last visible tab.
  await page.reload();
  await page.waitForSelector('#psWorkTabs .workDoc.current');
  await page.waitForFunction(()=>document.querySelectorAll('.workDoc').length===5);
  await page.waitForFunction(()=>[...document.querySelectorAll('[data-work-slot]')].every(f=>f.contentWindow.__boardRestoreDone));
  assert.equal(await page.locator('.workDoc.current').innerText(),'기본 작업');
  assert.equal(await page.locator('[data-work-slot]:visible').count(),0);
  assert.equal(await page.frameLocator('#fBoard').locator('#psOpenChooser').count(),0);
  await page.click('#psWorkTabs button:text-is("불러오기")');
  await page.frameLocator('[data-work-slot]:visible').locator('.vcard').filter({hasText:'가상 탭 저장'}).first().waitFor();
  await page.locator('.workDoc').first().locator('button').first().click();
  const main=await (await page.locator('#fBoard').elementHandle()).contentFrame();
  const original=await main.evaluate(()=>{
    state.players=[{id:907,team:'blue',num:9,x:333,y:370}];
    renderTokens();boardSaveLive();
    const snap=captureSnap().players;
    __psPages.newBoard();
    return snap;
  });
  const load=main.locator('#nbSetup .empty + .load');
  await load.waitFor();
  assert.ok(await load.evaluate(b=>b.offsetLeft>b.previousElementSibling.offsetLeft && b.offsetTop===b.previousElementSibling.offsetTop));
  assert.ok(await main.locator("#nbSetup footer button").evaluateAll(bs=>bs.every(b=>b.scrollWidth<=b.clientWidth+1)));
  if(process.env.PS_LOAD_SHOT)await page.screenshot({path:process.env.PS_LOAD_SHOT});
  await load.click();
  await main.waitForSelector('#nbSetup',{state:'detached'});
  assert.equal(await page.locator('.workDoc').count(),7);
  await page.frameLocator('[data-work-slot]:visible').locator('.vcard').filter({hasText:'가상 탭 저장'}).first().waitFor();
  await page.locator('.workDoc').first().locator('button').first().click();
  assert.deepEqual(await main.evaluate(()=>captureSnap().players),original);
  console.log('new board load and original preserved');
  // Hold the queue until the original team is no longer active.
  await page.evaluate(()=>{
    const board=document.getElementById('fBoard').contentWindow;
    const source=document.querySelector('[data-work-slot]').contentWindow;
    const wait=new Promise(resolve=>{window.finishQueue=resolve;});
    board.libTurn(()=>wait);
    window.queuedResult=window.psTabQueue(()=>true,source).catch(()=>false);
    localStorage.setItem('ps_active_ws','other');
  });
  await page.waitForFunction(()=>!document.querySelector('[data-work-slot]'));
  assert.equal(await page.evaluate(()=>{window.finishQueue();return window.queuedResult;}),false);
}finally{
  for(const b of Object.values(browsers))await b.close();
  await fx.close();
}
