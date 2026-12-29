import assert from 'node:assert/strict';
import {startFixture,openApp} from '../fixtures/team-app.mjs';
import T from '../../studio/community-training.js';

// The fixture owns all sessions and intercepts every public read and write.
const engine=process.env.PS_BROWSER_ENGINE||'chromium';
const fx=await startFixture(),browsers={};
try {
  const {page,context,logs}=await openApp(fx,engine==='webkit'?'phone':'desktop',{browsers});
  const headers={'access-control-allow-origin':'*'};
  const rows=[];
  const json=(r,data)=>r.fulfill({contentType:'application/json',headers,body:JSON.stringify(data)});
  await context.route('**/rest/v1/ps_handles**',r=>json(r,[{handle:'코치'}]));
  await context.route('**/rest/v1/ps_community**',r=>{
    const req=r.request(),query=new URL(req.url()).searchParams;
    if(req.method()==='POST'){
      rows.push(req.postDataJSON());
      return r.fulfill({status:201,headers,body:''});
    }
    if(req.method()!=='GET')return r.fallback();
    if(query.get('select')==='item')return json(r,rows.filter(p=>'eq.'+p.id===query.get('id')).map(({item})=>({item})));
    // Even a mixed response must keep publications in the correct feed.
    return json(r,rows.map(({item,...p})=>({...p,minutes:item.minutes,item_type:item.type})));
  });
  const board=await (await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();
  await board.waitForFunction(()=>typeof psVaultUnlocked==='function'&&psVaultUnlocked()&&!!psMyUid());
  await board.evaluate(async()=>{
    const lib=await libGet();
    const t={libId:'Vtestidea',type:'train',name:'연결 훈련',focus:'bp',minutes:15,savedAt:Date.now(),
      snap:{players:[],ball:{x:50,y:50}},method:'옆으로 패스',coaching:'몸 방향',prog:'한 번에 패스',space:'12 × 12m'};
    stampCreator(t);lib.unshift(t);await libWrite(lib);libTouch();
  });
  await page.evaluate(()=>window.__psShowApp('community'));
  const c=await(await page.waitForSelector('#fComm')).contentFrame();
  await c.click('#prTabField');
  const start=async()=>{
    await c.click('#upBtn');
    await c.click('#upFromLib');
    await c.waitForSelector('#upSummary');
    await c.locator('#upPick .pk').filter({hasText:'연결 훈련'}).click();
    await c.fill('#upPlayers','6');
    await c.fill('#upSummary','다음 패스 각도');
  };
  await start();
  assert.equal(await c.locator('#upSource').count(),0);
  await c.click('#upGo');
  await c.waitForSelector('.cc-coach');
  assert.equal(rows.length,1);
  assert.match(rows[0].id,/^C/);
  assert.equal(rows[0].summary,'다음 패스 각도');
  assert.equal(rows[0].item.method,'옆으로 패스');
  await c.click('#prTabLibrary');await c.click('#prTabIdeas');
  await c.waitForSelector('.idea-practice');
  assert.equal(await c.locator('.idea-post').count(),0);
  assert.equal(await c.locator('#upBtn').isVisible(),false);
  await c.click('#prTabMember');
  await page.evaluate(uid=>{
    const session=window.PSSync.session();
    window.PSSync.session=()=>({...session,uid});
  },T.catalog.owner);
  await c.click('#prTabLibrary');await c.click('#prTabIdeas');
  await start();
  assert.equal(await c.inputValue('#upSource'),'ideas');
  await c.fill('#upTitle','프로세스 연결 훈련');
  await c.click('#upGo');
  await c.waitForSelector('.idea-post');
  assert.equal(rows.length,2);
  assert.match(rows[1].id,/^PI-/);
  assert.equal(await c.locator('.idea-post .field-title').textContent(),rows[1].title);
  assert.match(await c.locator('.idea-post .field-facts').textContent(),/6명 · 15분/);
  await c.click('.idea-post .field-open');
  await c.waitForSelector('#cvMask.on');
  assert.match(await c.locator('.cd-author').textContent(),/프로세스 아이디어/);
  assert.match(await c.locator('#cd-panel-description').textContent(),/옆으로 패스/);
  assert.equal(await c.locator('#cdDelete').count(),1);
  await c.click('#cvClose');
  await c.click('#prTabMember');
  assert.deepEqual(await c.locator('.cc-coach .field-title').allTextContents(),[rows[0].title]);
  await c.click('.cc-coach .field-open');
  await c.waitForSelector('#cvMask.on');
  assert.match(await c.locator('.cd-author').textContent(),/회원 아이디어/);
  assert.equal(await c.locator('#cdDelete').count(),0);
  await c.click('#cvClose');
  assert.deepEqual(logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text)),[]);
  console.log('Verified both upload forms, routing and details on '+engine);
} finally {
  for (const browser of Object.values(browsers)) await browser.close();
  await fx.close();
}
