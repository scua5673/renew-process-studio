/* 3.445 — 커뮤니티 › «프로필» 칸: 폰에서 «만드는 칸»이 화면을 쓴다(사용자 12/14 아이폰 화면 «만드는 칸이 너무 작아» → 목업 A «머리 접기»).
   편집 중(body.pr-edit)엔 폰(폭 767px 아래)에서 커뮤니티 머리(제목 · 찾기 · 탭 줄)를 접고 «← 프로필 목록» 한 줄 + 편집 칸이 프레임 높이를 쓴다.
   ① 폰: 머리가 접히고 편집 칸이 프레임에 꽉 찬다 · 바깥 스크롤이 없다 · 이름 칸이 내리지 않아도 보인다 · «← 프로필 목록»이 눌린다
   ② 목록으로 돌아오면 머리가 돌아온다 ③ 다른 앱에 다녀와도 편집 칸 그대로 ④ 다른 칸으로 넘어가면(셸의 감독 올리기 길) 머리가 돌아온다
   ⑤ 작은 폰(375×667)도 바깥 스크롤이 없다 ⑥ 아이패드(768) · 데스크톱(1280)은 그대로. 합성 팀 fixture 에서만 돈다. */
import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',browsers={};
SIZES.erPhone={engine,ctx:{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:SIZES.phone.ctx.userAgent}};
SIZES.erWide={engine,ctx:{viewport:{width:1280,height:800},deviceScaleFactor:1}};
const fx=await startFixture();
let stage='boot';
const commOf=async page=>(await page.waitForSelector('#fComm')).contentFrame();
const listed=c=>c.waitForFunction(()=>!!document.querySelector('#prTabProfiles[aria-pressed="true"]')&&!!document.querySelector('#grid .pp-strip [data-pp-edit]'),null,{timeout:30000});
const editorOf=async c=>{const f=await (await c.waitForSelector('.pp-edit iframe',{timeout:15000})).contentFrame();await f.waitForFunction(()=>window.__psProfileApp&&__psProfileApp.loaded(),null,{timeout:30000});return f;};
/* 화면에 실제로 놓인 모습 — 보이는지(자리를 차지하는지) · 편집 칸의 자리 · 바깥 스크롤 · «← 프로필 목록» 자리에 정말 그 단추가 있는지 */
const geo=c=>c.evaluate(()=>{
  const vis=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
  const r=e=>{if(!e)return null;const b=e.getBoundingClientRect();return {top:Math.round(b.top),bottom:Math.round(b.bottom),h:Math.round(b.height)};};
  const fr=document.querySelector('.pp-edit iframe'),back=document.querySelector('.pp-edit [data-pp-back]');
  const bb=back&&back.getBoundingClientRect(),hit=bb&&document.elementFromPoint(bb.left+bb.width/2,bb.top+bb.height/2);
  return {vh:innerHeight,over:document.documentElement.scrollHeight-innerHeight,edit:document.body.classList.contains('pr-edit'),
    head:vis(document.querySelector('.cl-heading')),title:vis(document.getElementById('clTitle')),tabs:vis(document.getElementById('prSeg')),search:vis(document.getElementById('commSearch')),
    bar:r(document.querySelector('.pp-edit-bar')),fr:r(fr),backHit:!!(hit&&back&&(hit===back||back.contains(hit)))};
});
/* 폰: 머리가 접히고 편집 칸이 프레임을 쓴다 */
const roomy=(g,why,slack)=>{
  assert.deepEqual({edit:g.edit,head:g.head,title:g.title,tabs:g.tabs,search:g.search},{edit:true,head:false,title:false,tabs:false,search:false},why+': 편집 중엔 커뮤니티 머리를 접는다 '+JSON.stringify(g));
  assert.ok(g.fr&&g.bar,why+': 편집 칸이 있다');
  assert.ok(g.over<=1,why+': 바깥 화면은 스크롤되지 않는다(스크롤은 편집 칸 안 하나) '+JSON.stringify(g));
  assert.ok(g.fr.bottom<=g.vh&&g.fr.top>=g.bar.bottom,why+': 편집 칸이 프레임 안에, «← 프로필 목록» 줄 아래에 '+JSON.stringify(g));
  assert.ok(g.fr.h>=g.vh-slack,why+': 편집 칸이 프레임 높이를 쓴다 '+JSON.stringify(g));
  assert.equal(g.backHit,true,why+': «← 프로필 목록» 자리에 그 단추가 있다(가려지지 않았다)');
};
try{
  /* ── 폰 390×844 ── */
  const {page,logs}=await openApp(fx,'erPhone',{browsers});
  await page.waitForTimeout(1200);
  await page.evaluate(()=>window.__psShowApp('profile'));
  const c=await commOf(page);
  await listed(c);
  stage='phone-list';
  let g=await geo(c);
  assert.deepEqual({edit:g.edit,head:g.head,tabs:g.tabs,search:g.search},{edit:false,head:true,tabs:true,search:true},'목록에서는 머리가 그대로 '+JSON.stringify(g));

  stage='phone-edit';
  await c.locator('#grid .pp-strip [data-pp-edit]').click();
  let f=await editorOf(c);
  g=await geo(c);
  roomy(g,'폰',90);
  await f.locator('#pfAddPlayer').click();await f.locator('#pf_name').fill('가상 넓은선수');
  await f.evaluate(()=>{document.activeElement&&document.activeElement.blur();window.scrollTo(0,0);});
  const name=await f.evaluate(()=>{const b=document.getElementById('pf_name').getBoundingClientRect();return {top:Math.round(b.top),bottom:Math.round(b.bottom)};});
  g=await geo(c);
  assert.ok(name.top>=0&&g.fr.top+name.bottom<=g.vh,'폰: 이름 칸이 내리지 않아도 보인다 '+JSON.stringify({name,fr:g.fr,vh:g.vh}));

  stage='phone-away-and-back';
  await c.evaluate(()=>{document.querySelector('.pp-edit iframe').__mark=1;});
  await page.evaluate(()=>window.__psShowApp('board'));
  await page.evaluate(()=>window.__psShowApp('profile'));
  await page.waitForTimeout(900);
  assert.equal(await c.evaluate(()=>{const x=document.querySelector('.pp-edit iframe');return !!(x&&x.__mark);}),true,'다른 앱에 다녀와도 편집 칸은 그대로');
  roomy(await geo(c),'폰(다녀온 뒤)',90);

  stage='phone-small';
  await page.setViewportSize({width:375,height:667});
  await page.waitForTimeout(400);
  roomy(await geo(c),'작은 폰',110);
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(300);

  stage='phone-back';
  await c.locator('.pp-edit [data-pp-back]').click();
  await listed(c);
  g=await geo(c);
  assert.deepEqual({edit:g.edit,head:g.head,title:g.title,tabs:g.tabs,search:g.search},{edit:false,head:true,title:true,tabs:true,search:true},'목록으로 돌아오면 머리가 돌아온다 '+JSON.stringify(g));
  assert.match(await c.locator('#grid .pp-strip .pp-strip-t').innerText(),/이 기기에 만든 프로필 1장/,'편집 칸에서 만든 프로필이 남았다(목록으로 나올 때 저장)');

  stage='phone-leave-while-editing';
  await c.locator('#grid .pp-strip [data-pp-edit]').click();
  f=await editorOf(c);
  roomy(await geo(c),'폰(다시 열기)',90);
  /* 편집 중에 셸이 다른 칸으로 넘긴다(감독 «올리기» 길) — 탭 줄이 접혀 있어도 머리가 돌아와야 한다 */
  await page.evaluate(()=>document.getElementById('fComm').contentWindow.postMessage({type:'managerUpload',libId:''},'*'));
  await c.waitForFunction(()=>!document.body.classList.contains('pr-edit')&&!document.querySelector('.pp-edit iframe'),null,{timeout:15000});
  g=await geo(c);
  assert.deepEqual({edit:g.edit,head:g.head,tabs:g.tabs},{edit:false,head:true,tabs:true},'다른 칸으로 넘어가면 머리가 돌아온다 '+JSON.stringify(g));
  assert.equal(await c.evaluate(()=>document.getElementById('prTabManager').getAttribute('aria-pressed')),'true');
  const errs=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));assert.deepEqual(errs,[],'no page errors (phone)');

  /* ── 아이패드 768 · 데스크톱 1280: 그대로(머리가 남고 편집 칸은 화면 높이 − 170, 아래 한도 520) ── */
  stage='wide';
  const w=await openApp(fx,'erWide',{browsers});
  await w.page.waitForTimeout(1200);
  await w.page.evaluate(()=>window.__psShowApp('profile'));
  const wc=await commOf(w.page);
  await listed(wc);
  await wc.locator('#grid .pp-strip [data-pp-edit]').click();
  await editorOf(wc);
  for(const [label,vw,vhh] of [['데스크톱',1280,800],['아이패드',768,1024]]){
    stage='wide-'+vw;
    await w.page.setViewportSize({width:vw,height:vhh});
    await w.page.waitForTimeout(400);
    const k=await geo(wc);
    assert.deepEqual({edit:k.edit,head:k.head,title:k.title,tabs:k.tabs},{edit:true,head:true,title:true,tabs:true},label+': 머리는 그대로 '+JSON.stringify(k));
    assert.equal(k.fr.h,Math.max(520,k.vh-170),label+': 편집 칸 높이는 그대로 '+JSON.stringify(k));
  }
  const werrs=w.logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));assert.deepEqual(werrs,[],'no page errors (wide)');
  stage='done';
  console.log(JSON.stringify({passed:true,engine,test:'profile-edit-room-3445'}));
}catch(e){console.error('[profile-edit-room-3445] '+stage);console.error(e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close();}
