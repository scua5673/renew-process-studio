/* 3.442 — 커뮤니티 › «프로필» 칸의 겹친 다시 그리기.
   목록(`community-profiles.js` paint)은 내용이 같아도 그릴 때마다 innerHTML 을 통째로 갈아 끼웠고, 셸(app.html showApp('profile'))은
   `profilesTab` 을 두 번(200ms 뒤 + 프레임 load 뒤 200ms) 보냈다. 단추가 보이자마자 누르면 누르는 사이(down ↔ up)에 단추가 새 요소로 바뀌어
   click 이 생기지 않았다(웹킷 idp `profile-app-3280` 58줄 — «.pp-edit iframe» 45초 초과 · 3.434 경기 목록과 같은 뿌리).
   ① 누르는 사이 `profilesTab` 이 한 번 더 와도 편집 칸이 열린다 ② 같은 내용이면 요소를 그대로 둔다 ③ 내용이 바뀌면 · 다른 칸에 다녀오면 다시 그린다
   ④ 올리기 창에 적던 글이 남는다 ⑤ 편집 칸(iframe)은 그대로 ⑥ 셸은 한 번만 보낸다(처음 띄울 때 · 이미 떠 있을 때). 합성 팀 fixture 에서만 돈다. */
import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',browsers={};
SIZES.prDesk={engine,ctx:{viewport:{width:1360,height:860},deviceScaleFactor:1}};
SIZES.prPhone={engine,ctx:{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:SIZES.phone.ctx.userAgent}};
/* 모든 프레임에서 앱보다 먼저: 받은 `profilesTab` 을 센다 */
const init={fn:()=>{if(window.__pfOn)return;window.__pfOn=1;window.__pfMsgs=[];window.addEventListener('message',e=>{if(e.data&&e.data.type==='profilesTab')window.__pfMsgs.push(Math.round(performance.now()));});},arg:null};
const fx=await startFixture();
let stage='boot';
const commOf=async page=>(await page.waitForSelector('#fComm')).contentFrame();
/* 목록이 그려졌다 = «내 프로필» 띠가 있다(받는 중 · 편집 · 올리기 창에는 없다). community.html 의 함수는 IIFE 안이라 화면으로 본다 */
const listed=c=>c.waitForFunction(()=>!!document.querySelector('#prTabProfiles[aria-pressed="true"]')&&!!document.querySelector('#grid .pp-strip [data-pp-edit]'),null,{timeout:30000});
/* 칸의 render() 를 부르는 길 — 찾기 칸의 input(글은 그대로) */
const rerender=c=>c.evaluate(()=>{document.getElementById('commSearch').dispatchEvent(new Event('input',{bubbles:true}));});
const msgs=c=>c.evaluate(()=>window.__pfMsgs.length);
/* 부모(셸)가 `profilesTab` 을 한 번 더 보내고, 칸이 그것을 다 처리할 때까지 기다린다 */
const again=async(page,c)=>{const n=await msgs(c);await page.evaluate(()=>document.getElementById('fComm').contentWindow.postMessage({type:'profilesTab'},'*'));await c.waitForFunction(n=>window.__pfMsgs.length>n,n);};
/* 누르고(down) → between() → 뗀다(up) */
const press=async(page,loc,between)=>{await loc.scrollIntoViewIfNeeded();const box=await loc.boundingBox();assert.ok(box,'단추가 화면에 있다');await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();try{await between();}finally{await page.mouse.up();}};
const editorOpens=(c,why)=>c.waitForSelector('.pp-edit iframe',{timeout:5000}).catch(async()=>{throw new Error(why+' — 편집 칸이 열리지 않았다 '+(await c.evaluate(()=>document.getElementById('grid').innerHTML.slice(0,300))));});
const backToList=async c=>{await c.locator('.pp-edit [data-pp-back]').click();await listed(c);};
try{
  /* ── 넓은 화면 ── */
  const {page,logs}=await openApp(fx,'prDesk',{browsers,init});
  await page.waitForTimeout(1200);
  stage='first-open';
  assert.equal(await page.evaluate(()=>document.getElementById('fComm').getAttribute('src')),null,'커뮤니티 프레임은 아직 띄우지 않았다(처음 띄우는 길을 본다)');
  await page.evaluate(()=>window.__psShowApp('profile'));
  const c=await commOf(page);
  await listed(c);
  await page.waitForTimeout(900);   /* 셸이 더 보낼 것이 있다면 이 안에 온다(예전: load 뒤 200ms) */
  const firstOpen=await msgs(c);

  stage='press-during-message';
  await press(page,c.locator('#grid .pp-strip [data-pp-edit]'),()=>again(page,c));
  await editorOpens(c,'누르는 사이 profilesTab 이 한 번 더 왔다');

  stage='edit-kept';
  await c.evaluate(()=>{document.querySelector('.pp-edit iframe').__mark=1;});
  await again(page,c);await rerender(c);
  assert.equal(await c.evaluate(()=>{const f=document.querySelector('.pp-edit iframe');return !!(f&&f.__mark);}),true,'편집 칸은 다시 그리지 않는다');
  await backToList(c);

  stage='press-during-render';
  await press(page,c.locator('#grid .pp-strip [data-pp-edit]'),()=>rerender(c));
  await editorOpens(c,'누르는 사이 목록을 다시 그렸다');
  await backToList(c);

  stage='same-keeps-nodes';
  await c.evaluate(()=>{document.querySelector('#grid .pp-strip [data-pp-edit]').__mark=1;document.querySelector('#grid .pp').__mark=1;});
  await again(page,c);await rerender(c);
  assert.deepEqual(await c.evaluate(()=>({btn:!!document.querySelector('#grid .pp-strip [data-pp-edit]').__mark,root:!!document.querySelector('#grid .pp').__mark})),{btn:true,root:true},'같은 내용이면 요소를 그대로 둔다');

  stage='changed-repaints';
  await c.locator('#grid [data-pp-kind="coach"]').click();
  assert.deepEqual(await c.evaluate(()=>({root:!!document.querySelector('#grid .pp').__mark,on:document.querySelector('#grid [data-pp-kind="coach"]').getAttribute('aria-pressed')})),{root:false,on:'true'},'내용이 바뀌면 다시 그린다');
  await c.locator('#grid [data-pp-kind="all"]').click();
  /* 다른 칸은 같은 #grid 에 그린다 — 다녀오면 (글이 같아도) 다시 그려야 한다 */
  await c.evaluate(()=>{document.querySelector('#grid .pp').__mark=1;});
  await c.locator('#prTabFiles').click();
  await c.waitForFunction(()=>document.querySelector('#prTabFiles[aria-pressed="true"]')&&!document.querySelector('#grid .pp-strip'));
  await c.locator('#prTabJoin').click();await c.locator('#prTabProfiles').click();
  await listed(c);
  assert.equal(await c.evaluate(()=>!!document.querySelector('#grid .pp').__mark),false,'다른 칸에 다녀오면 새로 그린다');
  assert.ok(await c.locator('#grid .pp-strip [data-pp-edit]').isVisible(),'돌아온 목록에 «만들기 · 고치기»');

  stage='upload-form-kept';
  await c.locator('#grid .pp-strip [data-pp-edit]').click();
  const f=await (await c.waitForSelector('.pp-edit iframe')).contentFrame();
  await f.waitForFunction(()=>window.__psProfileApp&&__psProfileApp.loaded(),null,{timeout:30000});
  await f.locator('#pfAddPlayer').click();await f.locator('#pf_name').fill('가상 다시선수');
  await backToList(c);
  await c.locator('#grid .pp-strip [data-pp-up]').click();
  await c.waitForSelector('#grid form[data-pp-form] [name="want"]');
  await c.locator('#grid [name="want"]').fill('가상 고등학교 팀');
  await c.locator('#grid [data-pp-reg="서울"]').click();
  await c.locator('#grid input[name="consent"]').check();
  await again(page,c);await rerender(c);
  assert.deepEqual(await c.evaluate(()=>({want:document.querySelector('#grid [name="want"]').value,reg:document.querySelector('#grid [data-pp-reg="서울"]').getAttribute('aria-pressed'),ok:document.querySelector('#grid input[name="consent"]').checked})),
    {want:'가상 고등학교 팀',reg:'true',ok:true},'올리기 창에 적던 것이 남는다');
  await c.locator('#grid form[data-pp-form] .pp-submit [data-pp-back]').click();
  await listed(c);

  stage='shell-sends-once';
  assert.equal(firstOpen,1,'처음 띄울 때 셸은 profilesTab 을 한 번 보낸다');
  /* 이미 떠 있는 프레임: 다른 칸 · 다른 앱에 있다가 옛 길로 다시 */
  await c.locator('#prTabFiles').click();
  await c.waitForFunction(()=>document.querySelector('#prTabFiles[aria-pressed="true"]'));
  await page.evaluate(()=>window.__psShowApp('board'));
  const before=await msgs(c);
  await page.evaluate(()=>window.__psShowApp('profile'));
  await listed(c);
  await page.waitForTimeout(900);
  assert.equal(await msgs(c)-before,1,'이미 떠 있을 때도 한 번');
  assert.deepEqual(await page.evaluate(()=>[document.body.dataset.psApp,getComputedStyle(document.getElementById('fComm')).display]),['community','block']);
  /* 떠 있는 프레임에 걸어 둔 «load 뒤 보내기»가 남아 있으면, 나중에 프레임이 다시 읽힐 때 보던 칸이 «프로필»로 튄다 */
  await c.locator('#prTabFiles').click();
  await c.waitForFunction(()=>document.querySelector('#prTabFiles[aria-pressed="true"]'));
  await page.evaluate(()=>new Promise(ok=>{const fr=document.getElementById('fComm');fr.addEventListener('load',()=>ok(),{once:true});fr.contentWindow.location.reload();}));
  const c2=await commOf(page);
  await c2.waitForFunction(()=>document.querySelector('#prTabFiles[aria-pressed="true"]')&&Array.isArray(window.__pfMsgs));
  await page.waitForTimeout(900);
  assert.deepEqual(await c2.evaluate(()=>({n:window.__pfMsgs.length,files:document.querySelector('#prTabFiles').getAttribute('aria-pressed')})),{n:0,files:'true'},'다시 읽힌 프레임은 보던 칸 그대로');
  const errs=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));assert.deepEqual(errs,[],'no page errors');

  /* ── 폰 크기(CI 가 떨어진 자리) ── */
  stage='phone-first-open';
  const ph=await openApp(fx,'prPhone',{browsers,init});
  await ph.page.waitForTimeout(1200);
  await ph.page.evaluate(()=>window.__psShowApp('profile'));
  const pc=await commOf(ph.page);
  await listed(pc);
  await ph.page.waitForTimeout(900);
  assert.equal(await msgs(pc),1,'폰: 처음 띄울 때 한 번');
  stage='phone-press-during-message';
  await press(ph.page,pc.locator('#grid .pp-strip [data-pp-edit]'),()=>again(ph.page,pc));
  await editorOpens(pc,'폰: 누르는 사이 profilesTab 이 한 번 더 왔다');
  const perrs=ph.logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));assert.deepEqual(perrs,[],'no page errors (phone)');
  stage='done';
  console.log(JSON.stringify({passed:true,engine,test:'profiles-repaint-3442'}));
}catch(e){console.error('[profiles-repaint-3442] '+stage);console.error(e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close();}
