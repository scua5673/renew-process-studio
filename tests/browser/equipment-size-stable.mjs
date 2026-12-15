import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture(),browsers={};
try{
 SIZES.desktop={...SIZES.desktop,engine};
 const {page}=await openApp(fx,'desktop',{browsers});
 await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
 const f=await(await page.waitForSelector('#fBoard')).contentFrame();
 await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone);
 await f.evaluate(()=>{boardShowDefault();openEditor(null,'train');__setTilt(false);});
 await f.waitForFunction(()=>document.body.classList.contains('editing'));
 for(const scale of [.25,.355,.55,.9])for(const team of ['minigoal','minigoalV','cone','goalH']){
  const result=await f.evaluate(({scale,team})=>{
   state.players=[{id:'keep-size',team:'blue',num:8,x:450,y:340,scale:1.2}];state.ball={x:CX,y:CY};state.equipment=[];state.tokenScale=scale;renderTokens();
   const read=()=>({scale:state.tokenScale,player:tokenLayer.querySelector('[data-id="keep-size"]').getAttribute('transform'),ball:tokenTransform(state.ball)});
   const before=read();dropToken('equip',team,{x:CX,y:CY});const after=read(),saved=captureSnap();
   const added=state.equipment.length;undoLast();return {before,after,undo:read(),savedScale:saved.tokenScale,added};
  },{scale,team});
  assert.deepEqual(result.after,result.before,team+' preserves player/ball size at '+scale);
  assert.deepEqual(result.undo,result.before,'undo preserves size');assert.equal(result.savedScale,scale);assert.equal(result.added,1);
 }
 console.log(JSON.stringify({engine,test:'equipment-size-stable',passed:true,cases:16}));
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
