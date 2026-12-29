import assert from 'node:assert/strict';
import {startFixture,openApp} from '../fixtures/team-app.mjs';

const fx=await startFixture(),browsers={};
try{
  const {page}=await openApp(fx,process.env.PS_BROWSER_ENGINE==='webkit'?'ipad':'desktop',{browsers});
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
  const f=await (await page.waitForSelector('#fBoard',{state:'visible'})).contentFrame();
  await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&window._boardPrivateLoaded&&boardPrivateCurrent(_boardPrivateOwner)&&window.__psPages);
  await f.evaluate(()=>{
    boardShowDefault();
    const pages=Array.from({length:36},(_,i)=>({name:'페이지 '+(i+1),snap:captureSnap(),thumb:'',anim:null}));
    __psPages.restoreContext({pages,idx:0});
  });
  const strip=f.locator('#boardPageStrip .tb-tabs');
  const left=await strip.evaluate(box=>{
    const tab=box.querySelectorAll('.bp-tab')[26];
    box.scrollLeft+=tab.getBoundingClientRect().left-box.getBoundingClientRect().left-box.clientWidth/2;
    return box.scrollLeft;
  });
  assert.ok(left>0);
  for(const idx of [27,26]){
    await strip.locator('.bp-tab').nth(idx).click({position:{x:12,y:12}});
    await f.waitForFunction(i=>__psPages.book.idx()===i,idx,{timeout:3000});
    const after=await strip.evaluate(box=>box.scrollLeft);
    console.log({idx,left,after});
    assert.equal(after,left);
  }
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
