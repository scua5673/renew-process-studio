import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture({playerCount:12}),browsers={};
for(const s of Object.values(SIZES))s.engine=engine;
try{for(const size of ['desktop']){
  const {page,logs}=await openApp(fx,size,{browsers});
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="design"]').click());
  const f=await(await page.waitForSelector('#fBoard')).contentFrame();
  await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&window._boardPrivateLoaded&&typeof boardPrivateCurrent==='function'&&boardPrivateCurrent(window._boardPrivateOwner),null,{timeout:30000});
  await page.waitForTimeout(600);
    await f.locator('#dfNew').waitFor({state:'visible'});await f.locator('#dfNew').click();
    await f.locator('#vCreateChooser .vcc-item').filter({hasText:'훈련 설계'}).click();await f.locator('body.editing #editorModal.on').waitFor();
    const snap=async name=>{await page.mouse.move(12,12);await page.waitForTimeout(2700);if(engine==='chromium')await page.screenshot({path:'../../output/groups-on-board-equal/'+name+'.png'})};
    const open=async()=>{await f.locator('.tr-groups').click();await f.locator('[data-pg-place]:enabled').waitFor({timeout:5000})};
    const apply=async()=>{await f.locator('[data-pg-place]').click();await f.locator('.ps-groups').waitFor({state:'detached',timeout:3000})};
    const data=()=>f.evaluate(()=>state.players.filter(p=>p.pgId).map(p=>[p.id,p.x,p.y,p.color,p.num,p.pgBench]));
    await open();
    const nums=f.locator('.ps-groups input[type=number]');
    await nums.first().fill('3');await f.locator('[data-auto]').click();
    await snap('plan');await apply();await snap('field');
    const first=await data();assert.equal(first.length,12);
    const props=()=>f.evaluate(()=>JSON.stringify([state.equipment,state.drawings,state.ball]));
    await f.evaluate(()=>{
      const shot=captureSnap();
      shot.players[0].x+=19;shot.players[0].y+=12;
      shot.players.forEach(p=>{delete p.pgId;delete p.pgBench});
      shot.equipment=[{id:99002,team:'cone',x:120,y:120,color:'#ff6000'}];
      shot.drawings=[{_sceneId:'existing-line',type:'line',color:'#153878',pts:[{x:120,y:120},{x:240,y:120}]}];
      loadSnap(shot);renderTokens()
    });
    const prior=await props();
    const old=await f.evaluate(()=>state.players.map(p=>[p.id,p.x,p.y,p.color,p.num,false]));
    await open();await f.locator('.pg-head select').first().selectOption('3');await apply();
    assert.equal(await props(),prior);
    assert.deepEqual((await data()).map(a=>a.slice(0,3)),old.map(a=>a.slice(0,3)));
    page.removeAllListeners('dialog');page.on('dialog',d=>d.accept());await open();await nums.last().fill('3');await apply();await snap('bench');
    assert.equal(await f.evaluate(()=>new Set(state.players.filter(p=>p.pgId).map(p=>_tokScaleOf(p))).size),1,'field and bench use the same rendered scale');
    assert.equal((await data()).filter(a=>a[5]).length,3);
    await f.evaluate(()=>undoLast());assert.deepEqual(await data(),old.map((a,i)=>i<4?[...a.slice(0,3),'#7543c2',...a.slice(4)]:a));
    const name='그룹 배치 저장 '+engine;
    await f.locator('#epNameTop').fill(name);
    await f.locator('#editorDone').click();
    await f.waitForFunction(async n=>(await libGet()).some(d=>d.name===n),name);
    await f.evaluate(async n=>openLibDrawEditor((await libGet()).find(d=>d.name===n).libId,false),name);
    await f.waitForFunction(()=>state.players.filter(p=>p.pgId).length===12);
    assert.deepEqual((await data()).map(a=>a.slice(0,3)),old.map(a=>a.slice(0,3)));
    assert.ok(await f.evaluate(()=>tokenLayer.textContent.includes('가상 선수')));
    console.log('PASS');
  }
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
