import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SHOTS} from '../fixtures/team-app.mjs';
// 3.424 — 미팅 편집 막대의 오른쪽 위 주 단추는 «보관함에 저장»(사용자 12/10 «보관함에 저장이 되어야 하는데 커뮤니티에 올리기로 나와»).
// 예전: 커뮤니티 «감독» 칸 미팅에만 서야 할 «커뮤니티에 올리기»(board-manager.js)가 hidden 속성으로 숨겨졌는데,
// board.html 의 .btn{display:inline-flex} 가 그 속성을 이겨 모든 미팅 편집 화면에 보였다(눌러도 아무 일 없음). 저장 단추는 미팅에서 숨겨져 있었다.
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'ipad':'desktop');
const NAME='경기 전 미팅 — 상대 4-4-2';
const fx=await startFixture(),browsers={};
try{
  const {page,logs}=await openApp(fx,size,{browsers,examples:true});
  await page.waitForTimeout(1500);
  await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
  const f=await (await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();
  await f.waitForFunction(()=>window.__psMeetViewApi&&window.__boardReady,null,{timeout:30000});
  await f.waitForFunction(n=>[...document.querySelectorAll('#drillFiles .vcard')].some(c=>c.textContent.includes(n)),NAME,{timeout:30000});
  await f.evaluate(n=>{const c=[...document.querySelectorAll('#drillFiles .vcard')].find(c=>c.textContent.includes(n));(c.querySelector('.vc-nm')||c).click();},NAME);
  await f.waitForFunction(n=>{const p=document.querySelector('#drillFiles .vx-preview');return p&&p.textContent.includes(n)&&p.querySelector('[data-vx-view]')&&p.querySelector('[data-vx-edit]');},NAME,{timeout:10000});
  const libId=await f.evaluate(()=>window.__vaultPreviewId);
  // 막대에서 실제로 보이는 단추(크기가 있고 · 화면 안이고 · 그 자리를 누르면 그 단추가 받는다)
  const seen=()=>f.evaluate(()=>{const bar=document.getElementById('vCreateBar'),W=innerWidth;
    return {vw:W,docW:document.documentElement.scrollWidth,btns:[...bar.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();if(!(r.width>0&&r.height>0))return null;
      const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      return {id:b.id,text:b.textContent.trim(),in:r.left>=-0.5&&r.right<=W+0.5,hit:!!(hit&&(hit===b||b.contains(hit))),h:Math.round(r.height)};}).filter(Boolean)};});

  // 1) 보기 전용 — 저장 단추도 «커뮤니티에 올리기»도 없다
  await f.click('#drillFiles .vx-preview [data-vx-view]');
  await f.waitForFunction(()=>document.body.classList.contains('meet-mode')&&document.body.classList.contains('vcreating')&&window.__vaultReadOnly===true,null,{timeout:15000});
  await page.waitForTimeout(700);
  const ro=await seen();
  assert.ok(!ro.btns.some(b=>b.id==='vCreateSave'||b.id==='vCreateMgrUp'),'보기 전용 막대 '+JSON.stringify(ro.btns));

  // 폰은 작전판이 보기 전용이라 «편집»이 없다 — 보기 막대에 두 단추가 없는 것까지만 본다
  if(size==='phone'){
    assert.ok(ro.btns.every(b=>b.in),'단추가 화면 안 '+JSON.stringify(ro.btns));assert.ok(ro.docW<=ro.vw+1);
    console.log(JSON.stringify({ok:true,engine,size,vw:ro.vw,buttons:ro.btns}));
  }else{
  // 2) 편집 — «닫기» + «보관함에 저장» · «커뮤니티에 올리기»는 보이지 않는다
  await f.click('#vCreateEdit');
  await f.waitForFunction(id=>document.body.classList.contains('meet-mode')&&document.body.classList.contains('vcreating')&&window.__vaultReadOnly===false&&window.__curVaultId===id,libId,{timeout:15000});
  await page.waitForTimeout(700);
  const ed=await seen();
  await page.screenshot({path:path.join(SHOTS,`meeting-save-3424-${engine}-${size}-edit.png`)});
  const texts=ed.btns.map(b=>b.text);
  assert.ok(await f.evaluate(()=>!!document.getElementById('vCreateMgrUp')),'감독 단추는 막대에 달려 있다(숨긴 채)');
  assert.ok(!texts.includes('커뮤니티에 올리기'),'«커뮤니티에 올리기»가 보이지 않는다 '+texts);
  const save=ed.btns.find(b=>b.id==='vCreateSave');
  assert.ok(save,'저장 단추가 보인다 '+texts);assert.equal(save.text,'보관함에 저장');
  assert.equal(ed.btns[ed.btns.length-1].id,'vCreateSave','맨 오른쪽이 저장 단추');
  assert.ok(ed.btns.some(b=>b.id==='vCreateCancel'&&b.text==='닫기'));
  assert.ok(ed.btns.every(b=>b.in&&b.hit),'단추가 화면 안에 있고 가려지지 않는다 '+JSON.stringify(ed.btns));
  assert.ok(ed.docW<=ed.vw+1,'가로 넘침 없음');

  // 3) 고치고 «보관함에 저장» — 보관함에 담기고 막대가 닫힌다
  const t0=await f.evaluate(()=>anim.slides[0].title);
  await f.evaluate(()=>{const e=document.getElementById('ksTitle');e.value=e.value+' 저장';e.dispatchEvent(new Event('input',{bubbles:true}));});
  await f.waitForFunction(t=>anim.slides[0].title===t+' 저장',t0,{timeout:5000});
  await f.click('#vCreateSave');
  await f.waitForFunction(()=>!document.getElementById('vCreateBar').classList.contains('on')&&!document.body.classList.contains('vcreating'),null,{timeout:20000});
  const kept=await f.evaluate(async id=>{const lib=await libGet();const it=(lib||[]).find(x=>x&&x.libId===id);return it?{n:(it.slides||[]).length,t:it.slides[0].title}:null;},libId);
  assert.ok(kept,'보관함에 그 미팅이 있다');assert.equal(kept.t,t0+' 저장','고친 제목이 보관함에');assert.ok(kept.n>=1);

  console.log(JSON.stringify({ok:true,engine,size,vw:ed.vw,buttons:ed.btns,kept}));
  }
  const errs=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));
  assert.deepEqual(errs,[],'페이지 오류 없음 '+JSON.stringify(errs));
}finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close?.();}
