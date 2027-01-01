// Only the isolated fixture. Seed the two independent records shown on board startup.
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import {startFixture,openApp,root} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',phone=engine==='webkit';
const out=process.env.PS_TEST_OUTPUT||path.join(root,'test-results/board-draft-menu');
fs.mkdirSync(out,{recursive:true});
const fx=await startFixture(),browsers={};
try{
  const {page,logs}=await openApp(fx,phone?'phone':'desktop',{browsers});
  const shot=name=>page.screenshot({path:path.join(out,'drafts-'+engine+'-'+name+'.png'),animations:'disabled'});
  await page.waitForFunction(()=>{
    const w=document.getElementById('fBoard')?.contentWindow;
    return window.PSSync?.dataUnlocked()&&!document.body.classList.contains('ps-booting')&&
      w?.__boardReady&&w.__boardRestoreDone&&w._boardPrivateLoaded&&w.__psVaultDraft;
  },null,{timeout:60000});
  await page.evaluate(()=>document.querySelector('#appSeg button[data-app="board"]').click());
  const f=await (await page.locator('#fBoard').elementHandle()).contentFrame();
  await f.waitForFunction(()=>!boardDraftBusy()&&boardPrivateCurrent(_boardPrivateOwner)&&psVaultUnlocked());
  const trigger=phone?page.locator('#mobileBoardDraftToggle'):f.locator('#boardDraftToggle');
  const panel=f.locator('#boardDraftPanel');
  assert.ok(await trigger.isHidden(),'no pending draft');
  await f.evaluate(async()=>{
    const o=_boardPrivateOwner, v=vaultBoardOwner(), snapshot=boardLiveCapture('board');
    const draft={v:1,uid:o.uid,wid:o.wid,at:Date.now()-2*86400000,raw:snapshot.raw};
    const vault=PSVaultDraft.make(v,{snap:captureSnap()},{libId:'test-recover',name:'빌드업 복사'},Date.now()-7200000);
    localStorage.setItem(boardDraftKey(o),JSON.stringify(draft));
    localStorage.setItem(PSVaultDraft.key(v),vault);
    boardDraftBarShow(o,draft);
    await __psVaultDraft.refresh();
  });
  const records=()=>f.evaluate(()=>[localStorage.getItem(boardDraftKey(_boardPrivateOwner)),
    localStorage.getItem(PSVaultDraft.key(vaultBoardOwner())),__boardDraftPending?.raw,__vaultDraftPending?.text]);
  const before=await records();
  assert.ok(before.every(Boolean));
  await trigger.waitFor({timeout:12000});
  assert.equal(await f.locator('#boardDraftToggle b').textContent(),'2');
  await panel.waitFor({state:'attached'});
  assert.ok(await panel.isHidden());
  assert.equal(await f.getByRole('button',{name:'버리기',exact:true}).count(),0);
  if(!phone){
    const order=await f.locator('#boardPageStrip .tb-r > :is(#boardDraftToggle,#tbExport,#boardManualSave)').evaluateAll(els=>els.map(el=>el.id));
    assert.deepEqual(order,['boardDraftToggle','tbExport','boardManualSave'],'keep export before save');
  }
  await shot('board');
  const open=async()=>{
    if(phone)await trigger.tap();else await trigger.click();
    await panel.waitFor({timeout:4000});
    assert.equal(await trigger.getAttribute('aria-expanded'),'true');
    assert.ok(await panel.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return r.x>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&el.scrollWidth<=el.clientWidth;
    }));
  };
  await open();
  assert.equal(await panel.getByRole('button',{name:'버리기',exact:true}).count(),2);
  assert.equal(await panel.locator('.bd-tx small').innerText(),'2일 전');
  assert.equal(await panel.locator('.vd-tx small').innerText(),'2시간 전');
  await shot('panel');
  await page.keyboard.press('Escape');
  assert.ok(await panel.isHidden());
  assert.ok(await trigger.evaluate(el=>el===el.ownerDocument.activeElement));
  await open();
  await panel.getByRole('button',{name:'닫기',exact:true}).click();
  assert.ok(await panel.isHidden());
  await open();
  await f.evaluate(()=>document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})));
  assert.ok(await panel.isHidden());
  assert.deepEqual(await records(),before,'dismissing either way never edits or discards either record');
  // A workspace switch can invalidate the vault before the personal board.
  await f.evaluate(()=>{
    const owner=vaultBoardOwner;
    window.restoreTestOwner=()=>{window.vaultBoardOwner=owner;};
    window.vaultBoardOwner=()=>({...owner(),wid:'fixture-different-team'});
  });
  await open();
  assert.equal(await f.locator('#boardDraftToggle b').textContent(),'1');
  assert.ok(await panel.locator('#boardDraftBar').isVisible());
  assert.ok(await panel.locator('#psVaultDraftBar').isHidden(),'the other workspace title must not be visible');
  await panel.getByRole('button',{name:'닫기',exact:true}).click();
  await f.evaluate(()=>window.restoreTestOwner());
  assert.deepEqual(await records(),before);
  await open();
  await page.evaluate(()=>localStorage.setItem('ps_ws_switch_guard_v1',JSON.stringify({at:Date.now(),token:'test-switch'})));
  await panel.waitFor({state:'hidden',timeout:5000});
  await trigger.waitFor({state:'hidden',timeout:5000});
  await f.evaluate(()=>document.querySelectorAll('.bd-drop,.vd-drop').forEach(el=>el.click()));
  assert.deepEqual(await records(),before,'a stale hidden control cannot remove a draft');
  assert.deepEqual(logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text)),[]);
  console.log(JSON.stringify({engine,phone,ok:true}));
}finally{
  for(const b of Object.values(browsers))await b.close();
  await fx.close();
}
