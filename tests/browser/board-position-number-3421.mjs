import assert from 'node:assert/strict';
import {startFixture,openApp} from '../fixtures/team-app.mjs';

const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture(),browsers={};
try{
  const {page,context,logs}=await openApp(fx,'desktop',{browsers});
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
  const f=await(await page.waitForSelector('#fBoard')).contentFrame();
  await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&typeof renderTokens==='function');
  await f.evaluate(()=>{
    boardShowDefault();state.players=[{id:'position-number-3421',team:'blue',num:'8',name:'가상 선수',x:420,y:330}];
    state.equipment=[];state.drawings=[];sel=null;multiSel=[];renderTokens();selectItem('player',state.players[0]);__selPanelOpen(true);updateDelUI();
  });
  await f.locator('#posSel').selectOption('CM');
  assert.equal(await f.evaluate(()=>state.label),'pos','selecting a position switches to position labels');
  const num=f.locator('#numInput');
  await num.fill('14');await num.blur();
  await f.waitForFunction(()=>document.querySelector('#tokenLayer .token[data-id="position-number-3421"] > text')?.textContent==='14');
  assert.deepEqual(await f.evaluate(()=>({num:state.players[0].num,override:state.players[0].numLabelOverride,saved:captureSnap().players[0].numLabelOverride})),{num:'14',override:true,saved:true});
  await num.fill('A');await num.blur();await f.waitForFunction(()=>document.querySelector('#tokenLayer .token[data-id="position-number-3421"] > text')?.textContent==='A');
  await num.fill('');await num.blur();await f.waitForFunction(()=>document.querySelector('#tokenLayer .token[data-id="position-number-3421"] > text')?.textContent==='CM');
  assert.equal(await f.evaluate(()=>state.players[0].numLabelOverride||false),false,'clearing the number returns the token to position mode');
  assert.deepEqual(logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text)),[]);
  console.log(JSON.stringify({engine,test:'board-position-number-3421',passed:true}));
  await context.close();
}finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close();}
