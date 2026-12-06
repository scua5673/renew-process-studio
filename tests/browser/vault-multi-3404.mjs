/* 3.404 — 보관함: ⌘/Ctrl+클릭 · Shift+클릭으로 여러 개 고르기 → 하나를 끌어 폴더에 놓으면 함께 · 마우스는 길게 누르지 않고 바로 끈다 ·
   두 번 누르면 «제목 변경»(제보 e0a86af0) · 로빙 패스 단축키는 바로 패스 도구로(06a7eb5b). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {startFixture,openApp,SIZES} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',out=process.env.PS_TEST_OUTPUT||'/tmp/ps-vault-multi-3404';
fs.mkdirSync(out,{recursive:true});
const browsers={},fx=await startFixture();
SIZES.vm={engine,ctx:{viewport:{width:1280,height:860},deviceScaleFactor:1}};
const {page}=await openApp(fx,'vm',{browsers});
const MOD=process.platform==='darwin'&&engine!=='chromium'?'Meta':'Control';
let step='boot';
try{
  await page.waitForFunction(()=>{const w=document.getElementById('fBoard')?.contentWindow;return window.PSSync&&PSSync.dataUnlocked()&&!document.body.classList.contains('ps-booting')&&w&&w.__boardReady===true&&w.__boardRestoreDone===true&&w._boardPrivateLoaded===true;},null,{timeout:60000});
  const f=await (await page.$('#fBoard')).contentFrame();
  // 로빙 패스 단축키 — 이동 도구에서 누르면 패스 도구 + 로빙
  step='lob';
  const lob=await f.evaluate(()=>{state.drawLob=false;document.querySelector('[data-tool="move"]').click();PSBoardShortcuts.run(window,'passLobToggle');const a={tool:state.tool,lob:state.drawLob};PSBoardShortcuts.run(window,'passLobToggle');return {a,b:{tool:state.tool,lob:state.drawLob}};});
  assert.deepEqual(lob.a,{tool:'pass',lob:true});assert.deepEqual(lob.b,{tool:'pass',lob:false},'패스 도구에서는 로빙 ↔ 땅볼');
  await f.evaluate(()=>{state.drawLob=false;document.querySelector('[data-tool="move"]').click();});
  // 자료 넷 + 폴더 하나
  step='seed';
  await f.evaluate(async()=>{const now=Date.now(),mk=(i,folder)=>({libId:'mm'+i,type:'board',name:'여럿 '+i,folder,savedAt:now-i*1000,editedAt:now-i*1000,snap:{players:[{id:1,team:'blue',num:i,x:300,y:300}],equipment:[],drawings:[]}});
    const lib=(await libGet())||[];['','','','모음'].forEach((fo,i)=>lib.push(mk(i+1,fo)));await libWrite(lib);libTouch();});
  await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
  await f.waitForFunction(()=>window.__csView==='session'&&document.getElementById('dfNew'),null,{timeout:20000});
  await f.evaluate(()=>{libFilter.folder='__all';renderDrillFiles();});
  await f.waitForFunction(()=>[...document.querySelectorAll('#drillFiles .vcard')].filter(c=>/^mm/.test(c.__libId||'')).length===4,null,{timeout:20000});
  await page.waitForTimeout(800);
  const row=id=>f.locator('#drillFiles .vcard').filter({hasText:'여럿 '+id.slice(2)}).first();
  const sel=()=>f.evaluate(()=>[...document.querySelectorAll('#drillFiles .vcard.ps-msel')].map(c=>c.__libId).sort());
  const where=()=>f.evaluate(async()=>Object.fromEntries(((await libGet())||[]).filter(x=>/^mm/.test(x.libId)).map(x=>[x.libId,x.folder||''])));
  // ① ⌘/Ctrl+클릭 · Shift+클릭 · 그냥 클릭 · Esc
  step='pick';
  await row('mm1').locator('.vc-nm').click({modifiers:[MOD]});await row('mm3').locator('.vc-nm').click({modifiers:[MOD]});
  assert.deepEqual(await sel(),['mm1','mm3']);
  await row('mm3').locator('.vc-nm').click({modifiers:[MOD]});assert.deepEqual(await sel(),['mm1']);
  await row('mm2').locator('.vc-nm').click();await row('mm1').locator('.vc-nm').click({modifiers:[MOD]});
  await row('mm3').locator('.vc-nm').click({modifiers:['Shift']});assert.deepEqual(await sel(),['mm1','mm2','mm3'],'Shift 는 사이를 한 번에');
  await page.keyboard.press('Escape');await f.evaluate(()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));assert.deepEqual(await sel(),[]);
  await row('mm1').locator('.vc-nm').click({modifiers:[MOD]});await row('mm2').locator('.vc-nm').click({modifiers:[MOD]});
  await row('mm3').locator('.vc-nm').click();assert.deepEqual(await sel(),[],'그냥 누르면 해제');
  // ② 고른 둘 가운데 하나를 마우스로 바로 끌어 폴더에 — 길게 누르지 않는다
  step='drag';
  await row('mm1').locator('.vc-nm').click({modifiers:[MOD]});await row('mm2').locator('.vc-nm').click({modifiers:[MOD]});
  const zone=await f.evaluate(()=>{const els=[...document.querySelectorAll('#drillFiles *')].filter(e=>e.children.length<6&&/모음/.test(e.textContent||'')&&e.getBoundingClientRect().width>40);const e=els.sort((a,b)=>a.textContent.length-b.textContent.length)[0];const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
  const fb=await (await page.$('#fBoard')).boundingBox(),nb=await row('mm1').locator('.vc-nm').boundingBox();
  await page.mouse.move(nb.x+20,nb.y+nb.height/2);await page.mouse.down();
  await page.mouse.move(nb.x+40,nb.y+nb.height/2+14,{steps:3});
  const ghost=await f.evaluate(()=>document.querySelector('.vghost')?.textContent||null);
  assert.equal(ghost,'자료 2개','끄는 꼬리표는 개수');
  await page.mouse.move(fb.x+zone.x,fb.y+zone.y,{steps:8});assert.equal(await f.evaluate(()=>document.querySelectorAll('.vdrop').length),1,'놓을 폴더가 켜진다');await page.screenshot({path:out+'/drag.png'});await page.mouse.up();
  // waitForFunction(async …) 은 Promise 가 참이라 곧바로 지나간다(3.114) — 옮기기(libTurn)가 끝날 때까지 시험 쪽에서 돌려 읽는다
  for(let i=0;i<50;i++){const w=await where();if(w.mm1==='모음'&&w.mm2==='모음')break;await page.waitForTimeout(200);}
  assert.deepEqual(await where(),{mm1:'모음',mm2:'모음',mm3:'',mm4:'모음'},'고른 둘만 함께 옮겨졌다');
  // ③ 두 번 누르면 «제목 변경»
  step='rename';
  await f.waitForFunction(()=>[...document.querySelectorAll('#drillFiles .vcard')].some(c=>c.__libId==='mm3'),null,{timeout:10000});await page.waitForTimeout(600);
  await row('mm3').locator('.vc-nm').dblclick();
  await f.waitForSelector('#psRenIn',{timeout:5000});await f.locator('#psRenIn').fill('새 이름');await page.screenshot({path:out+'/rename.png'});await f.locator('#psRenOk').click();
  let renamed=false;for(let i=0;i<50&&!renamed;i++){renamed=await f.evaluate(async()=>((await libGet())||[]).some(x=>x.libId==='mm3'&&x.name==='새 이름'));if(!renamed)await page.waitForTimeout(200);}
  assert.ok(renamed,'두 번 눌러 바꾼 이름이 보관함에 적혔다');
  console.log(JSON.stringify({passed:true,engine}));
}catch(e){console.error('['+step+']',e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close?.();process.exit(process.exitCode||0);}
