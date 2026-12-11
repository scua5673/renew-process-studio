import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import {startFixture,openApp,SHOTS,SIZES} from '../fixtures/team-app.mjs';
// 3.398 — 커뮤니티 «자료실» 칸: 게시판 목록 → 글(소개 · 미리보기) → 내려받기. 합성 팀 fixture 에서만 돈다.
SIZES.phonec={engine:'chromium',ctx:{viewport:{width:375,height:812},deviceScaleFactor:2,isMobile:true,hasTouch:true}};
SIZES.narrow={engine:'chromium',ctx:{viewport:{width:320,height:700},deviceScaleFactor:2,isMobile:true,hasTouch:true}};
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'phone':'desktop');
const fx=await startFixture();const browsers={};
try{
  const {page,logs}=await openApp(fx,size,{browsers});
  await page.waitForTimeout(2500);
  await page.evaluate(()=>window.__psShowApp('community'));
  const c=await (await page.waitForSelector('#fComm')).contentFrame();
  await c.waitForSelector('#prSeg');
  const shot=n=>page.screenshot({path:path.join(SHOTS,`community-files-${engine}-${size}-${n}.png`)});
  const over=()=>c.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);

  // 1) 칸 일곱 · 목록
  assert.deepEqual(await c.evaluate(()=>[...document.querySelectorAll('#prSeg button')].map(b=>b.dataset.prTab)),['coach','proc','training','elmiha','manager','files','profiles']);
  await c.click('#prTabFiles');await c.waitForSelector('#grid button.pf-row');
  let s=await c.evaluate(()=>({rows:[...document.querySelectorAll('button.pf-row .pf-ttl b')].map(x=>x.textContent.replace(/\s*NEW$/,'')),pressed:document.getElementById('prTabFiles').getAttribute('aria-pressed'),
    fab:getComputedStyle(document.getElementById('upBtn')).display,sub:document.getElementById('prSub').textContent,count:document.getElementById('commCount').textContent,
    tabs:[...document.querySelectorAll('#prSeg button')].map(b=>[Math.round((g=>{g.selectNodeContents(b);return g.getBoundingClientRect().width;})(document.createRange())-b.clientWidth-1),Math.round(b.getBoundingClientRect().height)]),rowH:Math.round(document.querySelector('button.pf-row').getBoundingClientRect().height)}));
  assert.deepEqual([s.rows,s.pressed,s.fab,s.sub,s.count],[['상대 분석 양식 — 국면별 분석과 경기 계획','코치 프로필 덱 — 원칙과 방법론','PROCESS 양식 모음'],'true','none','내려받아 쓰는 양식과 파일','자료 3개']);
  assert.ok(s.tabs.every(t=>t[0]<=0&&t[1]>=44),'칸 이름이 잘리지 않는다 '+JSON.stringify(s.tabs));assert.ok(s.rowH>=44);
  assert.ok(await over()<=0,'가로 넘침 없음');
  await shot('list');

  // 2) 글 — 소개 · 미리보기 · 내려받기 둘
  await c.click('button.pf-row[data-file-open="process-forms"]');await c.waitForSelector('[data-file-post]');
  await c.waitForFunction(()=>[...document.querySelectorAll('.pf-post img')].every(i=>i.complete&&i.naturalWidth>0),null,{timeout:10000});
  s=await c.evaluate(()=>({h:document.querySelector('.pf-post h1').textContent,focus:document.activeElement===document.querySelector('.pf-post h1'),imgs:document.querySelectorAll('.pf-shots img').length,
    downs:[...document.querySelectorAll('.pf-down')].map(a=>[a.getAttribute('href'),a.getAttribute('download'),Math.round(a.getBoundingClientRect().height)]),meta:document.querySelector('.pf-filebox span').textContent}));
  assert.deepEqual([s.h,s.focus,s.imgs,s.meta],['PROCESS 양식 모음',true,6,'PPT · 18장 · 1.9MB']);
  assert.equal(s.downs.length,2);for(const d of s.downs){assert.deepEqual(d.slice(0,2),['files/process-forms.pptx','PROCESS 양식 모음.pptx']);assert.ok(d[2]>=44);}
  assert.ok(await over()<=0,'글에서도 가로 넘침 없음');
  await shot('post');

  // 3) 파일이 실제로 내려온다(같은 바이트 · PPTX = zip)
  const got=await c.evaluate(async()=>{const r=await fetch(document.querySelector('.pf-down').href);const b=new Uint8Array(await r.arrayBuffer());return {ok:r.ok,n:b.length,head:[b[0],b[1],b[2],b[3]]};});
  assert.deepEqual(got,{ok:true,n:fs.statSync('studio/files/process-forms.pptx').size,head:[0x50,0x4b,3,4]});
  if(engine==='chromium'&&size==='desktop'){const [dl]=await Promise.all([page.waitForEvent('download',{timeout:15000}),c.click('.pf-filebox .pf-down')]);assert.ok(dl,'내려받기가 시작된다');await dl.cancel().catch(()=>{});}

  // 3-2) 둘째 글 — 코치 프로필 덱
  await c.click('[data-file-back]');await c.waitForSelector('button.pf-row');
  await c.click('button.pf-row[data-file-open="process-coach-profile"]');await c.waitForSelector('[data-file-post]');
  await c.waitForFunction(()=>[...document.querySelectorAll('.pf-post img')].every(i=>i.complete&&i.naturalWidth>0),null,{timeout:10000});
  s=await c.evaluate(()=>({h:document.querySelector('.pf-post h1').textContent,imgs:document.querySelectorAll('.pf-shots img').length,meta:document.querySelector('.pf-filebox span').textContent,
    downs:[...document.querySelectorAll('.pf-down')].map(a=>[a.getAttribute('href'),a.getAttribute('download')])}));
  assert.deepEqual([s.h,s.imgs,s.meta,s.downs],['코치 프로필 덱 — 원칙과 방법론',6,'PPT · 21장 · 97KB',[['files/process-coach-profile.pptx','코치 프로필 덱.pptx'],['files/process-coach-profile.pptx','코치 프로필 덱.pptx']]]);
  assert.ok(await over()<=0,'둘째 글도 가로 넘침 없음');
  await shot('post2');

  // 3-2) 셋째 글(3.406 상대 분석 양식) — 그림 여섯 · 실제 바이트
  await c.click('[data-file-back]');await c.waitForSelector('button.pf-row');
  await c.click('button.pf-row[data-file-open="process-opponent-analysis"]');await c.waitForSelector('[data-file-post]');
  await c.waitForFunction(()=>[...document.querySelectorAll('.pf-shots img')].every(i=>i.complete&&i.naturalWidth>0));
  s=await c.evaluate(async()=>{const r=await fetch(document.querySelector('.pf-down').href);return {h:document.querySelector('.pf-post h1').textContent,imgs:document.querySelectorAll('.pf-shots img').length,meta:document.querySelector('.pf-filebox span').textContent,n:(await r.arrayBuffer()).byteLength};});
  assert.deepEqual(s,{h:'상대 분석 양식 — 국면별 분석과 경기 계획',imgs:6,meta:'PPT · 19장 · 93KB',n:fs.statSync('studio/files/process-opponent-analysis.pptx').size});
  assert.ok(await over()<=0,'셋째 글도 가로 넘침 없음');
  await shot('post3');

  // 4) 목록으로 · 검색 · 다른 칸
  await c.click('[data-file-back]');await c.waitForSelector('button.pf-row');
  await c.fill('#commSearch','없는자료');await c.waitForSelector('.pf-status');
  assert.equal(await c.evaluate(()=>document.querySelectorAll('button.pf-row').length),0);
  await c.fill('#commSearch','토큰');await c.waitForSelector('button.pf-row');
  await c.fill('#commSearch','');
  await c.click('#prTabCoach');
  s=await c.evaluate(()=>({f:document.body.classList.contains('pr-files'),rows:document.querySelectorAll('#grid .pf-row').length,fab:getComputedStyle(document.getElementById('upBtn')).display}));
  assert.deepEqual([s.f,s.rows],[false,0]);assert.notEqual(s.fab,'none');

  const errs=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));
  assert.deepEqual(errs,[],'페이지 오류 없음');
  console.log(JSON.stringify({engine,size,passed:true}));
}catch(e){console.error(e);process.exitCode=1;
}finally{
  for(const b of Object.values(browsers))await b.close().catch(()=>{});
  await fx.close();
}
