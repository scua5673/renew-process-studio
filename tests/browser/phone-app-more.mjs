import assert from 'node:assert/strict';
import {startFixture,openApp} from '../fixtures/team-app.mjs';
// 폰 하단 여섯 메뉴의 «더보기»(#psMoreBtn · #appMoreSheet). 보관함·IDP·설치와 앱 설정·오류 제보·사용법.
// 2.939: 운동장·보관함은 iframe 이라 그 화면을 눌러도 셸 document 의 pointerdown 이 안 온다 — 그래도 시트가 닫혀야 한다.
// 데스크톱·아이패드 사이드바에는 더보기가 없다. 합성 팀 fixture.
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=engine==='webkit'?'phone':'desktop';
const fx=await startFixture(),browsers={};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
  const {page,logs}=await openApp(fx,size,{browsers,classicMobile:size==='phone'});
  await wait(1500);
  const bar=()=>page.evaluate(()=>[...document.querySelectorAll('#appSeg button')].filter(b=>{const c=getComputedStyle(b),r=b.getBoundingClientRect();return c.display!=='none'&&r.width>0;}).map(b=>(b.querySelector('span')||b).textContent.trim()));
  if(size==='desktop'){
    assert.deepEqual(await bar(),['홈','보드','훈련 설계','보관함','팀 운영','커뮤니티'],'데스크톱은 홈과 훈련 설계를 포함하고 더보기 없음(«학습»은 learning-off.js 로 뺐다)');
    console.log(JSON.stringify({engine,size,passed:true}));
  }else{
    assert.deepEqual(await bar(),['보드','폰보드','보관함','커뮤니티','팀 운영','더보기'],'폰 하단 여섯 메뉴(3.327 «폰보드»가 «보드» 다음 칸 — «프로필»은 더보기 안으로)');
    const more=page.locator('#psMoreBtn'),sheet=page.locator('#appMoreSheet');
    await more.tap();await wait(200);
    assert.equal(await sheet.isVisible(),true,'더보기 → 시트');
    assert.equal(await more.getAttribute('aria-expanded'),'true');
    const shown=()=>page.evaluate(()=>[...document.querySelectorAll('#appMoreSheet .tms-g button')].filter(b=>b.offsetParent!==null).map(b=>b.textContent.trim()));
    const items=await shown();
    // 휴대폰은 보드 보기 전용이므로 더보기에도 저장을 노출하지 않는다.
    assert.deepEqual(items,['보관함','홈 화면에 추가','앱 설정','오류 제보','사용법'],'폰 더보기에는 보드 저장이 없다');
    const board=await (await page.$('#fBoard')).contentFrame();
    await board.evaluate(()=>{window.__bsClicks=0;document.getElementById('boardManualSave').addEventListener('click',()=>{window.__bsClicks++;});});
    assert.equal(await sheet.locator('[data-am=boardsave]').isVisible(),false);
    await sheet.locator('[data-am=boardsave]').evaluate(b=>b.click());await wait(300);
    assert.equal(await sheet.isVisible(),false,'보드 저장을 누르면 시트가 닫힌다');
    assert.equal(await board.evaluate(()=>window.__bsClicks),0,'옛 저장 콜백도 폰의 저장 차단을 우회하지 못한다');
    await more.tap();await wait(200);
    const geo=await page.evaluate(()=>{const s=document.getElementById('appMoreSheet').getBoundingClientRect(),b=document.getElementById('appSeg').getBoundingClientRect();return {bottom:s.bottom,barTop:b.top,left:s.left,right:s.right,vw:innerWidth};});
    assert.ok(geo.bottom<=geo.barTop&&geo.left>=0&&geo.right<=geo.vw,'시트는 하단 바 위 · 화면 안 '+JSON.stringify(geo));
    await sheet.locator('.tms-g button',{hasText:'보관함'}).tap();await wait(900);
    assert.equal(await page.evaluate(()=>document.body.getAttribute('data-ps-app')),'design','시트의 보관함 → 보관함 화면');
    assert.equal(await sheet.isVisible(),false,'고르면 닫힌다');
    assert.equal(await more.evaluate(b=>b.classList.contains('on')),false,'보관함은 전용 버튼에 불');
    assert.equal(await page.locator('#psTrainBtn').getAttribute('aria-current'),'page');
    await more.tap();await wait(200);
    assert.deepEqual(await shown(),['보관함','홈 화면에 추가','앱 설정','오류 제보','사용법'],'보관함 화면에서는 «보드 저장»이 없다');
    await page.keyboard.press('Escape');await wait(150);
    assert.equal(await sheet.isVisible(),false,'Esc 로 닫힌다');
    await page.locator('#appSeg button[data-app="board"]:not([data-train])').tap();await wait(900);
    assert.equal(await more.evaluate(b=>b.classList.contains('on')),false,'보드로 돌아오면 불이 꺼진다');
    await more.tap();await wait(200);
    assert.equal(await sheet.isVisible(),true);
    const inFrame=await page.evaluate(()=>{const e=document.elementFromPoint(180,320);return e&&e.tagName;});
    assert.equal(inFrame,'IFRAME','(180,320) 은 운동장 iframe 화면');
    await page.mouse.click(180,320);await wait(300);
    assert.equal(await sheet.isVisible(),false,'운동장(iframe 화면)을 눌러도 닫힌다');
    const errs=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));
    assert.deepEqual(errs,[],'페이지 오류 없음');
    const ipad=await openApp(fx,'ipad',{browsers});await wait(1200);
    assert.equal(await ipad.page.evaluate(()=>getComputedStyle(document.getElementById('psMoreBtn')).display),'none','아이패드(사이드바)에는 더보기 없음');
    console.log(JSON.stringify({engine,size,passed:true,items}));
  }
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
