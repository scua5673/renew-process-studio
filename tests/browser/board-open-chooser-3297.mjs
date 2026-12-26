import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {startFixture,openApp,ready,SHOTS} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=engine==='webkit'?'phone':'desktop',phone=size==='phone';
const snap=k=>({pitchSpec:'fifa',players:[{id:101,team:'blue',num:'6',x:400+k*20,y:300},{id:201,team:'red',num:'9',x:520,y:330}],equipment:[],drawings:[],ball:{x:410,y:310,scale:.62},orientation:'h',area:'full',pitchView:'full',pitchN:1,tokV:2});
const THUMB='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#4c7136"/></svg>';
const items=[
  {libId:'OC1',type:'board',name:'가상 빌드업 기본형',folder:'가상 미팅 자료',savedAt:Date.now()-3600e3,snap:snap(0),thumb:THUMB,pages:[{snap:snap(0),anim:{frames:[{snap:snap(0)},{snap:snap(1)},{snap:snap(2)}]}},{snap:snap(1),anim:{frames:[]}}]},
  {libId:'OC2',type:'board',name:'가상 수비 전환',folder:'가상 세트피스',savedAt:Date.now()-86400e3*2,snap:snap(1),thumb:THUMB},
  {libId:'OC3',type:'train',name:'가상 훈련 카드',savedAt:Date.now(),snap:snap(2),thumb:THUMB,trainings:[]}
];
const fx=await startFixture(),browsers={};
try{
  const {page,logs}=await openApp(fx,size,{browsers});
  await ready(page);
  const frame=async()=>(await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();
  let f=await frame();
  const showBoard=async()=>{ if(phone&&await page.evaluate(()=>document.body.dataset.psApp!=='board')){ await page.evaluate(()=>{const b=document.querySelector('#appSeg [data-app="board"]:not([data-train])');if(b)b.click();}); await page.waitForTimeout(500); } };

  const check=async()=>{
    await showBoard();
    await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone);
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(()=>document.body.dataset.psApp),'board');
    assert.equal(await f.locator('#psOpenChooser,#psOpenChooserRow,#psOpenChooserSeg,#psOpenChooserPref').count(),0);
    assert.equal(await f.evaluate(()=>!!window.PSOpenChooser),false);
  };
  await check();
  await f.evaluate(async its=>{
    await libWrite(its);libTouch();
    localStorage.setItem('ps_open_chooser_v1','1');
  },items);
  if(!phone){
    const ok=await f.evaluate(async()=>{
      state.players=[{id:901,team:'blue',num:7,x:321,y:370}];
      renderTokens();boardSaveLive();
      return (await window.__boardSaveExplicit())!==false;
    });
    assert.ok(ok);
  }
  await page.reload();await ready(page);f=await frame();await check();
  assert.ok(await f.evaluate(async()=> (await libGet()).some(d=>d.libId==='OC1')));
  if(!phone){
    assert.equal(await f.evaluate(()=>captureSnap().players[0]?.x),321);
    await f.evaluate(()=>{window.__psToggleBoardSettings('open');document.getElementById('cmd-board-settings-pop').__psSelectTab('view')});
    await f.waitForSelector('#cmd-board-settings-pop.on');
    assert.equal(await f.locator('#psOpenChooserRow,#psOpenChooserSeg').count(),0);
    await f.evaluate(()=>window.__psToggleBoardSettings('force-close'));
  }
  await page.screenshot({path:path.join(SHOTS,'direct-board-'+engine+'.png')});
  const errs=logs.filter(l=>l.type==='pageerror');
  assert.deepEqual(errs,[],'페이지 오류 없음');
  fs.writeFileSync(path.join(SHOTS,'..','board-open-chooser-3297-'+engine+'.json'),JSON.stringify({passed:true,engine,size,direct:true},null,1));
  console.log('board-open-chooser-3297 ok · '+engine+' · '+size);
}catch(e){ console.error(e); process.exitCode=1; }
finally{
  for(const b of Object.values(browsers))await b.close().catch(()=>{});
  await fx.close();
}
