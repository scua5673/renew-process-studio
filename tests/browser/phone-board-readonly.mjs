import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {startFixture,openApp,SIZES,OUT,SHOTS,ready} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture(),browsers={};
for(const s of Object.values(SIZES))s.engine=engine;
try{for(const size of ['phone','ipad','desktop']){
 const {page,context,logs}=await openApp(fx,size,{browsers,classicMobile:size==='phone',examples:true,tilt3d:false});
 await ready(page);
 await page.locator('#appSeg [data-app="board"]:not([data-train])').click();
 const f=await(await page.waitForSelector('#fBoard')).contentFrame();
 // The local head can load before the same restore's remote read and apply.
 // Seed only after that current-owner lifecycle and its write tail settle.
 const restoreScalar=()=>f.evaluate(()=>({generation:typeof _boardPrivateGeneration==='undefined'?null:_boardPrivateGeneration,restoring:window.__boardRestoring||0,flight:!!window._boardPrivateFlight,loaded:!!window._boardPrivateLoaded,ownerCurrent:typeof boardPrivateCurrent==='function'&&boardPrivateCurrent(window._boardPrivateOwner),ids:typeof state==='undefined'?[]:state.players.map(p=>p.id)}));
 try{
  await f.waitForFunction(()=>window.__boardReady&&window.__boardRestoreDone&&window._boardPrivateLoaded&&window.__psPhoneBoardView&&!window.__boardRestoring&&!window._boardPrivateFlight&&typeof boardPrivateCurrent==='function'&&boardPrivateCurrent(window._boardPrivateOwner));
  await f.evaluate(()=>{if(!window._boardPrivateLoaded||window.__boardRestoring||window._boardPrivateFlight||!boardPrivateCurrent(window._boardPrivateOwner))throw Error('board restore premise changed before fixture seed');loadSnap({players:[{id:9901,team:'blue',num:7,x:400,y:300}],equipment:[],drawings:[],orientation:'h',pitchN:1});renderTokens();renderDrawings();});
 }catch(error){const observed=await restoreScalar().catch(e=>({observationError:e.name}));fs.writeFileSync(path.join(OUT,'phone-board-restore-failure-'+size+'.json'),JSON.stringify({engine,size,stage:'before-seed',observed},null,2));throw error;}
 const read=()=>f.evaluate(()=>({players:state.players.map(p=>({id:p.id,x:p.x,y:p.y})),drawings:state.drawings,dirty:boardManualChanged()}));
 const token=f.locator('#tokenLayer [data-id="9901"] .tok-c');await token.waitFor({state:'visible'});
 // Read the live token, board state and both coordinate spaces together.
 // renderTokens replaces nodes: a handle captured before a render can report
 // no box even while its replacement is visible. Missing/hidden live content
 // still fails immediately; do not retry until a desired measurement appears.
 let input;
 try{input=await f.evaluate(()=>{
  const token=document.querySelector('#tokenLayer [data-id="9901"] .tok-c'),frame=window.frameElement;
  if(!token?.isConnected||!frame?.isConnected)throw Error('current token/frame is missing');
  const r=token.getBoundingClientRect(),outer=frame.getBoundingClientRect(),style=getComputedStyle(token),frameStyle=parent.getComputedStyle(frame);
  if(!(r.width>0&&r.height>0&&outer.width>0&&outer.height>0)||style.visibility==='hidden'||frameStyle.visibility==='hidden'||frameStyle.display==='none')throw Error('current token/frame has no visible geometry');
  const sx=outer.width/innerWidth,sy=outer.height/innerHeight;
  return {start:{players:state.players.map(p=>({id:p.id,x:p.x,y:p.y})),drawings:state.drawings,dirty:boardManualChanged()},box:{x:outer.x+r.x*sx,y:outer.y+r.y*sy,width:r.width*sx,height:r.height*sy},tokenConnected:token.isConnected,frameConnected:frame.isConnected};
 });}catch(error){const observed=await restoreScalar().catch(e=>({observationError:e.name}));fs.writeFileSync(path.join(OUT,'phone-board-restore-failure-'+size+'.json'),JSON.stringify({engine,size,stage:'live-geometry',observed,message:error.message},null,2));throw error;}
 const {start,box}=input;
 fs.writeFileSync(path.join(OUT,'phone-board-input-'+size+'.json'),JSON.stringify({engine,size,...input},null,2));
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+35,box.y+box.height/2+20,{steps:6});await page.mouse.up();
 if(size==='phone'){
  assert.deepEqual(await read(),start,'phone pointer drag leaves the board unchanged');
  await f.locator('#psPhoneBoardNotice').waitFor({state:'visible'});
  // 3.300 — 띠는 «보기 전용» 한 줄(+ 단추), 설명은 판을 누를 때 알림 · 화면 낭독기는 띠의 aria-label
  assert.equal((await f.locator('#psPhoneBoardNotice .ps-pv-ro').innerText()).trim(),'보기 전용');
  assert.match(await f.locator('#psPhoneBoardNotice').getAttribute('aria-label'),/보드 수정은 아이패드나 컴퓨터에서 가능합니다/);
  assert.ok((await f.locator('#psPhoneBoardNotice').boundingBox()).height<=60,'one slim line above the board');
  await page.keyboard.press('Delete');await page.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await read(),start,'keyboard cannot modify the phone board');
  assert.equal(await f.evaluate(()=>__boardSaveExplicit({quiet:true})),false,'explicit board save blocked');
  assert.equal(await f.locator('.sel-ctl').isVisible(),false);
  /* 손가락 누름이 알림을 띄운다 — 위의 저장 시도 · 마우스 끌기가 남긴 알림을 지우고, 6초 간격이 지난 뒤 누른다(click 이 오지 않는 touch 길) */
  await page.waitForTimeout(6200);
  await f.evaluate(()=>{const t=document.getElementById('cs-ftoast');if(t)t.textContent='';});
  await f.locator('#tokenLayer [data-id="9901"] .tok-c').tap();
  assert.deepEqual(await read(),start,'touch tap leaves the board unchanged');
  await f.waitForFunction(()=>/보드 수정은 아이패드나 컴퓨터에서 가능합니다/.test((document.getElementById('cs-ftoast')||{}).textContent||''),null,{timeout:5000});
  await page.waitForTimeout(2800);
  await page.screenshot({path:path.join(SHOTS,'phone-board-readonly-'+engine+'-portrait.png')});
  await page.setViewportSize({width:852,height:393});
  await f.waitForFunction(()=>psPhoneBoardReadOnly()&&document.getElementById('psPhoneBoardNotice').offsetWidth>0);
  assert.equal(await f.locator('#ps-command-dock').isVisible(),false,'landscape cannot expose editing tools');
  assert.deepEqual((await read()).players,start.players);
  await page.waitForTimeout(700);
  await page.screenshot({path:path.join(SHOTS,'phone-board-readonly-'+engine+'-landscape.png')});
  await page.setViewportSize({width:393,height:852});
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="design"]:not([data-train])').click());
  const name='4-3-3 — 공격 형태와 수비 블록';
  await f.waitForFunction(n=>[...document.querySelectorAll('#drillFiles .vcard')].some(c=>c.textContent.includes(n)),name);
  // On first use the sample library is created locally before it is sent to
  // the fixture. Finish that write before opening the viewer. Keep comparing
  // every field of every server row, including timestamps, during playback.
  const samples=await f.evaluate(async()=>(await boardStore.get('cs_drill_lib_v1')||[])
    .map(item=>item.libId).filter(id=>/^Vpx/.test(id)).sort());
  assert.ok(samples.length>0,'first-use library was seeded');
  const uploaded=()=>[...fx.lib.values()].map(row=>row.lib_id).filter(id=>/^Vpx/.test(id)).sort();
  const deadline=Date.now()+30000;
  while(uploaded().length<samples.length&&Date.now()<deadline)await page.waitForTimeout(100);
  assert.deepEqual(uploaded(),samples,'all first-use samples reached the fixture before playback');
  await f.evaluate(n=>{const c=[...document.querySelectorAll('#drillFiles .vcard')].find(c=>c.textContent.includes(n));[...c.querySelectorAll('button')].find(b=>b.textContent.trim()==='편집').click();},name);
  await f.waitForFunction(()=>window.__vaultReadOnly===true&&document.body.classList.contains('vcreating')&&anim.frames.length>1);
  const original=await f.evaluate(()=>JSON.stringify(__vvItem));
  assert.equal(await f.locator('#vCreateSave').isVisible(),false);
  const stored=JSON.stringify([...fx.lib.values()]);
  await f.locator('#boardPageStrip .bp-tab').nth(1).tap();
  await f.locator('#boardPageStrip .bp-tab').nth(0).tap();
  await f.locator('#psVvPlay').tap();await f.waitForFunction(()=>animPlaying);
  await f.evaluate(()=>stopAnim());
  assert.equal(await f.evaluate(()=>JSON.stringify(__vvItem)),original,'playback and page changes preserve source');
  assert.equal(JSON.stringify([...fx.lib.values()]),stored,'viewing does not write library content');
  await page.waitForTimeout(1200);
  await page.screenshot({path:path.join(SHOTS,'phone-board-readonly-'+engine+'-vault.png')});
  await f.locator('#vCreateCancel').click();
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="design"]:not([data-train])').click());
  const training='빌드업 세션 — 압박을 풀고 전진';
  await f.waitForFunction(n=>[...document.querySelectorAll('#drillFiles .vcard')].some(c=>c.textContent.includes(n)),training);
  await f.evaluate(n=>{const c=[...document.querySelectorAll('#drillFiles .vcard')].find(c=>c.textContent.includes(n));c.querySelector('.vc-act.edit').click();},training);
  await f.waitForFunction(()=>document.body.classList.contains('editing')&&editorReadOnly);
  await f.locator('#psPhoneBoardNotice').waitFor({state:'visible'});
  assert.equal(await f.locator('#editorDone').isVisible(),false,'training save action hidden');
  assert.equal(await f.locator('#epRoBanner button').count(),0,'no editing entry inside the read-only training');
  const trainingBefore=JSON.stringify([...fx.lib.values()]);
  const trainingPlayers=await f.evaluate(()=>{sel={type:'player',ref:state.players[0]};multiSel=[];document.body.tabIndex=-1;document.body.focus();return JSON.stringify(state.players);});
  await page.keyboard.press('h');await page.keyboard.press('Delete');
  assert.equal(await f.evaluate(()=>JSON.stringify(state.players)),trainingPlayers,'training viewer blocks document-level editing shortcuts');
  await f.evaluate(()=>closeEditor(true));
  await f.waitForFunction(()=>!document.body.classList.contains('editing'));
  assert.equal(JSON.stringify([...fx.lib.values()]),trainingBefore,'even a stale save callback cannot modify phone training');
 }else{
  assert.equal(await f.evaluate(()=>psPhoneBoardReadOnly()),false);
  assert.notDeepEqual((await read()).players,start.players,'iPad/desktop can still move a player');
  assert.equal(await f.locator('#psPhoneBoardNotice').isVisible(),false);
 }
 assert.deepEqual(logs.filter(x=>x.type==='pageerror'&&!/ResizeObserver loop/.test(x.text)),[]);
 console.log(JSON.stringify({engine,size,passed:true}));await context.close();
}}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
