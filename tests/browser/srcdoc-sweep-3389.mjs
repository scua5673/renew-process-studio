// 3.389 — 한 틀에 srcdoc 을 잇달아 넣는 미리보기 넷(3.388 작전판 인쇄 미리보기와 같은 경합 — 웹킷은 앞 문서가 서기 전에 넣은 뒤엣것을 버린다).
// 틈을 강제한다: 첫 동작 → 타이머 0(앞 이동이 막 떠난 뒤) → 둘째 동작 → 바쁜 대기(앞 문서가 먼저 서게). 느리게 돌려서는 안 나온다.
// 고치기 전 코드는 웹킷에서 ① ~ ④ 모두 떨어진다(옵션은 둘째 상태 · 종이는 첫 상태 / 닫자마자 다시 열면 빈 종이). 크로미움은 나중 것이 이긴다.
//  ① 미팅 A4 미리보기 — 틀이 처음 서는 순간 다시 그리기(디바운스 100ms 를 넘는 140ms 바쁜 대기 + 둘째 넣기 뒤 25ms)
//  ② 일정 PDF 창(pdf-export.js) — «모양» 둘 잇달아 · 닫기 → 열기 · 열기 → «모양»
//  ③ 앱 «출력» 미리보기(app.html) — «잉크 절약» 둘 잇달아 · 닫기 → 열기
//  ④ 개인 노트 양식 만들기(note.html) — 글자 둘 잇달아 · 블록 둘 잇달아
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {startFixture,openApp} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'ipad':'desktop');
const out=path.join(process.cwd(),'test-results','srcdoc-sweep-3389');fs.mkdirSync(out,{recursive:true});
const NAME='경기 전 미팅 — 상대 4-4-2',BUSY=25;
const fx=await startFixture(),browsers={};
let cur='';const step=s=>{cur=s;try{fx.setStep(s);}catch(_){}};
/* 틀마다 심는 도우미 — tight: 첫 동작 → 타이머 0 → 둘째 동작 → 바쁜 대기 / standing: 선 문서 == 틀의 srcdoc 속성으로 새 틀을 세운 문서 */
const HELP=()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  window.__sw={
    tight(first,second,busy){return new Promise(res=>{first();setTimeout(()=>{second();const t=performance.now();while(performance.now()-t<busy){}res();},0);});},
    async standing(frame){
      const html=frame.getAttribute('srcdoc'),d=frame.contentDocument;if(html==null||!d||d.readyState!=='complete'||!d.documentElement)return false;
      const ref=document.createElement('iframe');ref.style.cssText='position:fixed;left:-9999px;top:0;width:'+(frame.clientWidth||800)+'px;height:'+(frame.clientHeight||600)+'px;visibility:hidden';
      ref.srcdoc=html;document.body.appendChild(ref);await new Promise(r=>ref.addEventListener('load',r,{once:true}));await sleep(40);
      const same=d.documentElement.outerHTML===ref.contentDocument.documentElement.outerHTML;ref.remove();return same;
    },
    /* 마지막으로 넣은 문서가 설 때까지(ms) 기다렸다가 판정 — 고치기 전 코드는 끝까지 앞 문서 */
    async settled(frameOf,ms=4000){const t=performance.now();while(performance.now()-t<ms){if(await this.standing(frameOf()))return true;await sleep(80);}return false;}
  };
};
const log={engine,size,steps:{}};
try{
  const {page}=await openApp(fx,size,{browsers,examples:true});
  await page.waitForTimeout(1500);

  // ① 미팅 A4 미리보기 — 이 창에서 틀(#ksPagePreview)이 처음 서는 순간에만 srcdoc 길이다(그 뒤 넘김은 3.370 swap)
  step('meet-first');
  await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
  const bf=await (await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();
  await bf.waitForFunction(()=>window.__psMeetViewApi&&window.__boardReady,null,{timeout:30000});
  await bf.waitForFunction(n=>[...document.querySelectorAll('#drillFiles .vcard')].some(c=>c.textContent.includes(n)),NAME,{timeout:30000});
  await bf.evaluate(n=>{const c=[...document.querySelectorAll('#drillFiles .vcard')].find(c=>c.textContent.includes(n));(c.querySelector('.vc-nm')||c).click();},NAME);
  await bf.waitForSelector('#drillFiles .vx-preview [data-vx-view]');
  /* 틈을 강제한다: 첫 render 가 srcdoc 을 넣은 다음 회차(앞 이동이 막 떠난 뒤)에 제목을 고치고 다시 그리기를 청한 채 디바운스(100ms)보다 길게 바쁘다 →
     바쁜 동안 앞 문서는 못 서고, 풀리자마자 둘째 render 가 srcdoc 을 또 넣는다 → 그 직후 25ms 더 바쁘다(앞 문서가 먼저 서게).
     오른쪽 칸에 글을 쓰거나 다음 장으로 넘기는 것과 같은 길(__ksRender → __meetingPageRefresh)이다 — 장을 넘기면 뒤따르는 다시 그리기가 때를 흐려 제목으로 본다. */
  const NEW='틈에서 고친 제목';
  await bf.evaluate(NEW=>{
    window.__sw1={hooked:0,sets:0,loads:0,old:null};
    new MutationObserver((_,mo)=>{const fr=document.getElementById('ksPagePreview');if(!fr)return;mo.disconnect();window.__sw1.hooked=1;
      const busy=ms=>{const t=performance.now();while(performance.now()-t<ms){}};
      new MutationObserver(m=>{window.__sw1.sets+=m.length;busy(25);}).observe(fr,{attributes:true,attributeFilter:['srcdoc']});
      fr.addEventListener('load',()=>{window.__sw1.loads++;});
      setTimeout(()=>{window.__sw1.old=anim.slides[0].title;anim.slides[0].title=NEW;window.__meetingPageRefresh();busy(140);},0);
    }).observe(document.getElementById('boardStage'),{childList:true});
  },NEW);
  await bf.click('#drillFiles .vx-preview [data-vx-view]');
  await bf.waitForFunction(()=>window.__sw1.hooked===1,null,{timeout:15000});
  const paper=()=>bf.evaluate(()=>{const fr=document.getElementById('ksPagePreview'),d=fr.contentDocument,pg=d?[...d.querySelectorAll('.mp-page')]:[];
    return {idx:window.__meet.idx(),pages:pg.map(p=>+p.dataset.slideIndex),shown:pg.filter(p=>d.defaultView.getComputedStyle(p).display!=='none').map(p=>+p.dataset.slideIndex),
      pics:d?d.querySelectorAll('.mp-pitch svg,.mp-pitch img').length:-1,title:d?((d.querySelector('.mp-line.title')||{}).textContent||''):'',sets:window.__sw1.sets,loads:window.__sw1.loads};});
  const okMeet=await bf.waitForFunction(NEW=>{const d=document.getElementById('ksPagePreview').contentDocument,pg=d&&d.readyState==='complete'?[...d.querySelectorAll('.mp-page')]:[];
    const shown=pg.filter(p=>d.defaultView.getComputedStyle(p).display!=='none');return shown.length===1&&+shown[0].dataset.slideIndex===0&&d.querySelectorAll('.mp-pitch svg,.mp-pitch img').length>=1&&((d.querySelector('.mp-line.title')||{}).textContent||'')===NEW;},NEW,{timeout:6000}).then(()=>true,()=>false);
  const m1=await paper();log.steps.meet=m1;
  assert.ok(okMeet,'처음 서는 틈에 고친 제목이 종이에 있다 '+JSON.stringify(m1));
  await bf.evaluate(()=>{anim.slides[0].title=window.__sw1.old;window.__meetingPageRefresh();});
  await bf.waitForFunction(()=>((document.getElementById('ksPagePreview').contentDocument.querySelector('.mp-line.title')||{}).textContent||'')===window.__sw1.old,null,{timeout:6000});
  // 그 뒤 넘김은 같은 문서 안에서(3.370) — 틀을 다시 싣지 않는다
  const loads0=m1.loads;
  await bf.evaluate(()=>window.__meet.go(1));
  await bf.waitForFunction(()=>{const d=document.getElementById('ksPagePreview').contentDocument,pg=d?[...d.querySelectorAll('.mp-page')]:[];return pg.length===1&&+pg[0].dataset.slideIndex===1;},null,{timeout:6000});
  assert.equal((await paper()).loads,loads0,'넘김은 같은 문서 안에서');

  // ② 일정 PDF 창 — 고르개 «모양»(깔끔하게 · 자세히)
  step('pdfx');
  const phone=size==='phone';
  await page.evaluate(ph=>{document.querySelector('#appSeg [data-team-hub]').click();const b=document.querySelector(ph?'#teamBottom [data-tb="training"]':'#teamNav [data-team-key="training"]');if(b)b.click();},phone);
  const pf=await (await page.waitForSelector('#fProcess',{state:'attached'})).contentFrame();
  await pf.waitForFunction(()=>typeof week!=='undefined'&&week&&week.length===7&&typeof exportPDF==='function'&&window.PSPdfExport&&window.PSSchedPoster,null,{timeout:30000});
  await pf.evaluate(HELP);
  const pdfx=()=>pf.evaluate(()=>{const f=document.querySelector('#psPdfX iframe'),d=f.contentDocument,p=d&&d.getElementById('printDoc'),on=document.querySelector('#psPdfX [data-pxo="style"].on');
    return {open:document.getElementById('psPdfX').classList.contains('on'),opt:on?on.dataset.v:null,doc:p?(p.classList.contains('poster')?'poster':'plain'):'none',fixed:f.__psDoc?f.__psDoc.fixed:null};});
  await pf.evaluate(()=>{exportPDF('week');});
  await pf.waitForFunction(()=>{const d=document.querySelector('#psPdfX iframe').contentDocument;return !!d&&d.readyState==='complete'&&!!d.getElementById('printDoc');},null,{timeout:10000});
  let s=await pdfx();assert.equal(s.doc,s.opt,'처음 연 종이 = 고른 모양 '+JSON.stringify(s));
  const first=s.opt,other=first==='poster'?'plain':'poster';log.steps.pdfx=[];
  const settle=async(label,want)=>{const ok=await pf.evaluate(()=>__sw.settled(()=>document.querySelector('#psPdfX iframe')));const v=await pdfx();log.steps.pdfx.push({label,ok,...v});
    assert.equal(v.opt,want,label+' — 고른 값');assert.equal(v.doc,want,label+' — 종이가 고른 모양이다 '+JSON.stringify(v));assert.ok(ok,label+' — 선 문서가 마지막으로 넣은 문서다');};
  for(let i=0;i<2;i++){
    // 고르개 둘 잇달아: 다른 모양 → 다시 처음 모양
    await pf.evaluate(([a,b,busy])=>{const hit=v=>()=>document.querySelector('#psPdfX [data-pxo="style"][data-v="'+v+'"]').click();return __sw.tight(hit(a),hit(b),busy);},[other,first,BUSY]);
    await settle('고르개 둘 잇달아 '+(i+1),first);
    // 닫자마자 다시 열기
    await pf.evaluate(busy=>__sw.tight(()=>document.querySelector('#psPdfX [data-px="close"]').click(),()=>exportPDF('week'),busy),BUSY);
    await settle('닫기 → 열기 '+(i+1),first);
  }
  // 열자마자 고르개
  await pf.evaluate(()=>document.querySelector('#psPdfX [data-px="close"]').click());await page.waitForTimeout(250);
  await pf.evaluate(([v,busy])=>__sw.tight(()=>exportPDF('week'),()=>document.querySelector('#psPdfX [data-pxo="style"][data-v="'+v+'"]').click(),busy),[other,BUSY]);
  await settle('열기 → 고르개',other);
  // 제자리로(모양은 기기 키에 남는다) · 닫으면 틀은 비워 둔다
  await pf.evaluate(v=>document.querySelector('#psPdfX [data-pxo="style"][data-v="'+v+'"]').click(),first);await settle('되돌리기',first);
  await pf.evaluate(()=>document.querySelector('#psPdfX [data-px="close"]').click());
  await pf.waitForFunction(()=>{const f=document.querySelector('#psPdfX iframe'),d=f.contentDocument;return !f.hasAttribute('srcdoc')&&!!d&&!d.getElementById('printDoc');},null,{timeout:5000});
  await page.waitForTimeout(300);
  assert.equal(await pf.evaluate(()=>{const f=document.querySelector('#psPdfX iframe');return !f.hasAttribute('srcdoc')&&!f.contentDocument.getElementById('printDoc');}),true,'닫힌 틀에 옛 종이를 되살리지 않는다');

  if(!phone){
    // ③ 앱 «출력» 미리보기 — 매치데이 양식의 «잉크 절약»(fScout 의 __matchdayDoc 을 쓴다)
    step('forms');
    await page.evaluate(()=>{document.querySelector('#appSeg [data-team-hub]').click();const b=document.querySelector('#teamNav [data-team-key="players"]');if(b)b.click();});
    const sf=await (await page.waitForSelector('#fScout',{state:'attached'})).contentFrame();
    await sf.waitForFunction(()=>typeof window.__matchdayDoc==='function',null,{timeout:30000});
    await page.evaluate(()=>window.__psShowApp('print'));
    await page.waitForFunction(()=>document.getElementById('printView').style.display!=='none'&&!!document.querySelector('#printView button[data-pr="matchday"]'),null,{timeout:15000});
    await page.evaluate(HELP);
    await page.evaluate(()=>document.querySelector('#printView button[data-pr="matchday"]').click());
    await page.waitForFunction(()=>{const f=document.getElementById('shPvIfr'),d=f&&f.contentDocument;return !!d&&d.readyState==='complete'&&d.body&&d.body.innerHTML.length>50;},null,{timeout:10000});
    assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('shPvInk')).display),'flex','매치데이 양식엔 «잉크 절약»');
    log.steps.forms=[];
    const formsOk=async(label,checked)=>{const ok=await page.evaluate(()=>__sw.settled(()=>document.getElementById('shPvIfr')));
      const v=await page.evaluate(()=>{const f=document.getElementById('shPvIfr'),d=f.contentDocument;return {checked:document.getElementById('shPvInkCb').checked,body:d&&d.body?d.body.innerHTML.length:-1,frames:document.querySelectorAll('#shPvWrap iframe').length,scale:f.style.transform,w:f.style.width};});
      log.steps.forms.push({label,ok,...v});
      assert.ok(v.body>50,label+' — 종이가 비지 않았다 '+JSON.stringify(v));assert.ok(ok,label+' — 선 문서가 마지막으로 넣은 문서다 '+JSON.stringify(v));
      assert.equal(v.checked,checked,label);assert.equal(v.frames,1,'틀은 하나');assert.match(v.scale,/^scale\(/,'새 틀도 화면 맞춤 그대로');assert.ok(parseInt(v.w,10)>0);};
    for(let i=0;i<2;i++){
      await page.evaluate(busy=>{const cb=document.getElementById('shPvInkCb');return __sw.tight(()=>cb.click(),()=>cb.click(),busy);},BUSY);
      await formsOk('잉크 절약 둘 잇달아 '+(i+1),false);
      await page.evaluate(busy=>__sw.tight(()=>document.getElementById('shPvX').click(),()=>document.querySelector('#printView button[data-pr="matchday"]').click(),busy),BUSY);
      await formsOk('닫기 → 열기 '+(i+1),false);
    }
    // 잉크 절약 한 번 — 종이가 실제로 바뀐다(체크와 같은 종이)
    const normal=await page.evaluate(()=>document.getElementById('shPvIfr').contentDocument.documentElement.outerHTML.length);
    await page.evaluate(()=>document.getElementById('shPvInkCb').click());await formsOk('잉크 절약 켬',true);
    assert.notEqual(await page.evaluate(()=>document.getElementById('shPvIfr').contentDocument.documentElement.outerHTML.length),normal,'잉크 절약 종이는 다른 문서');
    await page.evaluate(()=>document.getElementById('shPvX').click());

    // ④ 개인 노트 «내 양식 만들기» 미리보기 — 치는 대로 · 블록을 더하는 대로
    step('note');
    await page.evaluate(()=>window.__psShowApp('note'));
    const nf=await (await page.waitForSelector('#fNote')).contentFrame();
    await nf.waitForFunction(()=>typeof openBuilder==='function'&&typeof note!=='undefined'&&note&&document.getElementById('bldIfr')&&window.PSPdfExport&&typeof PSPdfExport.setDoc==='function',null,{timeout:30000});
    await nf.evaluate(HELP);
    await nf.evaluate(()=>{openBuilder(null);[...document.querySelectorAll('#bldPal button')].find(b=>/제목/.test(b.textContent)).click();});
    await nf.waitForFunction(()=>{const d=document.getElementById('bldIfr').contentDocument;return !!d&&d.readyState==='complete'&&d.body&&d.body.innerHTML.length>10&&!!document.querySelector('#bldList .bitem input.lb');},null,{timeout:10000});
    log.steps.note=[];
    for(let i=0;i<3;i++){
      const want='화요일 훈련 '+i+'번';
      await nf.evaluate(([want,busy])=>{const inp=document.querySelector('#bldList .bitem input.lb'),type=v=>()=>{inp.value=v;inp.dispatchEvent(new Event('input',{bubbles:true}));};return __sw.tight(type(want.slice(0,-1)),type(want),busy);},[want,BUSY]);
      const ok=await nf.evaluate(()=>__sw.settled(()=>document.getElementById('bldIfr')));
      const txt=await nf.evaluate(()=>document.getElementById('bldIfr').contentDocument.body.textContent);log.steps.note.push({want,ok,has:txt.includes(want)});
      assert.ok(txt.includes(want),'미리보기에 마지막 글자까지 «'+want+'» — '+txt.slice(0,60));assert.ok(ok,'선 문서가 마지막으로 넣은 문서다');
    }
    const n0=await nf.evaluate(()=>bldCur.blocks.length);
    await nf.evaluate(busy=>{const add=()=>[...document.querySelectorAll('#bldPal button')].find(b=>/제목/.test(b.textContent)).click();return __sw.tight(add,add,busy);},BUSY);
    assert.ok(await nf.evaluate(()=>__sw.settled(()=>document.getElementById('bldIfr'))),'블록 둘을 잇달아 더해도 미리보기는 마지막 모습');
    assert.equal(await nf.evaluate(()=>bldCur.blocks.length),n0+2);
    log.steps.noteFixed=await nf.evaluate(()=>{const d=document.getElementById('bldIfr').__psDoc||{};return {puts:d.n,fixed:d.fixed};});   /* fixed = 다시 넣은 횟수(웹킷 > 0 · 크로미움 0) — 기록만 */
    await nf.evaluate(()=>document.getElementById('bldX').click());
  }
  log.passed=true;fs.writeFileSync(path.join(out,size+'.json'),JSON.stringify(log,null,2));
  console.log(JSON.stringify({size,engine,passed:true,meet:{sets:m1.sets,loads:m1.loads},pdfxFixed:log.steps.pdfx.at(-1).fixed,note:log.steps.noteFixed||null}));
}catch(e){console.error('srcdoc-sweep-3389 step '+cur);console.error(e);try{fs.writeFileSync(path.join(out,size+'.json'),JSON.stringify(log,null,2));}catch(_){}process.exitCode=1;}
finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close();}
