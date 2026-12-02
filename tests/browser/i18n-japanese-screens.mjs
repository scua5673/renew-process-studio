import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES,OUT,SHOTS} from '../fixtures/team-app.mjs';

// 일본어 모드(cs_lang=ja): 셸과 각 화면(작전판 · 보관함 · 팀 운영 · 일정 · IDP · 게임모델 · 커뮤니티 · 개인 노트 · 설정)을
// 세 폭(데스크톱 1280 · 아이패드 768 · 폰 393)에서 열고, 보이는 글 · 번역 대상 속성에 남은 한글을 센다.
// 합성 팀(가상 테스트 FC · 가상 선수 N · A팀/B팀) · 판 소개 글 · 발행된 레터의 제목과 소개(커뮤니티 목록 — 영어 화면도 한국어)는 사용자 자료 · 내용이라 뺀다.
// 단정: 셸(app.html)은 0 · 화면마다 남은 한글 토막이 PS_JA_MAX(기본 12)개 이하 · 가로 넘침 없음 · 메뉴 글이 잘리지 않음.
// PS_SIZE=desktop|ipad|phone 로 한 폭만. 결과: test-results/team-app/i18n-japanese-screens.json(화면마다 남은 글).
const only=process.env.PS_SIZE||'';
const MAX=+(process.env.PS_JA_MAX||12);
SIZES.ipad={...SIZES.ipad,ctx:{...SIZES.ipad.ctx,viewport:{width:768,height:1024}}};
SIZES.phone={...SIZES.phone,ctx:{...SIZES.phone.ctx,viewport:{width:393,height:852}}};
const fx=await startFixture(),browsers={},report={};
const seedLang=lang=>({fn:l=>{if(window.top!==window||localStorage.getItem('i18n_test_seed'))return;localStorage.setItem('i18n_test_seed','1');localStorage.setItem('cs_lang',l);},arg:lang});
const USER_DATA=/가상|[A-D]팀|테스트 FC|v\d\.\d{3} ·|^\d+\.\d{3}$/;

function leftovers(page){
  return page.evaluate(({attrs})=>{
    const H=/[ㄱ-ㆎ가-힣]/,out=[];
    function scan(doc,where,frameEl){
      if(!doc||!doc.body)return;
      const view=doc.defaultView;
      const fr=frameEl?frameEl.getBoundingClientRect():{left:0,top:0,width:innerWidth,height:innerHeight};
      if(frameEl&&(!frameEl.getClientRects().length||fr.width<2||fr.height<2))return;
      const shown=el=>{
        if(!el||!el.getClientRects().length)return false;
        if(el.checkVisibility&&!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return false;
        const r=el.getBoundingClientRect();
        return r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<view.innerHeight&&r.left<view.innerWidth;
      };
      const skip=el=>el.closest('script,style,noscript,template,textarea,[contenteditable="true"],[translate="no"],.notranslate,[data-i18n-skip],svg.board,svg#board,g.token,.pl-row-copy');
      const w=doc.createTreeWalker(doc.body,view.NodeFilter.SHOW_TEXT);let n;
      while((n=w.nextNode())){
        const t=n.nodeValue.replace(/\s+/g,' ').trim(),p=n.parentElement;
        if(!t||!H.test(t)||!p||skip(p)||!shown(p))continue;
        out.push({where,kind:'text',text:t.slice(0,120),el:p.id?'#'+p.id:p.tagName.toLowerCase()+(typeof p.className==='string'&&p.className?'.'+p.className.split(' ')[0]:'')});
      }
      for(const el of doc.body.querySelectorAll('*')){
        if(skip(el)||!shown(el))continue;
        for(const a of attrs){if(a==='aria-label'&&el.matches('.pl-row'))continue;const v=el.getAttribute(a);if(v&&H.test(v))out.push({where,kind:a,text:v.replace(/\s+/g,' ').trim().slice(0,120),el:el.id?'#'+el.id:el.tagName.toLowerCase()});}
      }
      for(const f of doc.querySelectorAll('iframe')){
        let d=null;try{d=f.contentDocument;}catch(_){}
        if(d&&d.location&&d.location.href!=='about:blank')scan(d,(d.location.pathname.split('/').pop()||'frame'),f);
      }
    }
    scan(document,'app.html',null);
    return out;
  },{attrs:['placeholder','title','aria-label','alt','data-tip','data-ph','data-title']});
}
function overflow(page){
  return page.evaluate(()=>{
    const out=[];
    const docs=[document,...[...document.querySelectorAll('iframe')].map(f=>{try{return f.getClientRects().length&&f.contentDocument;}catch(_){return null;}}).filter(Boolean)];
    for(const d of docs){
      const w=d.defaultView;if(!w)continue;
      if(d.documentElement.scrollWidth>w.innerWidth+1)out.push({doc:d.location.pathname.split('/').pop(),sw:d.documentElement.scrollWidth,iw:w.innerWidth});
    }
    for(const el of document.querySelectorAll('.appbar *,#appSeg *,#teamBottom *,#teamNav *,#gearPop .gp-tab')){
      if(el.children.length||!el.getClientRects().length||!el.textContent.trim())continue;
      if(el.scrollWidth>el.clientWidth+1&&getComputedStyle(el).overflow!=='visible')out.push({clipped:el.id||el.className||el.tagName,text:el.textContent.trim().slice(0,30),sw:el.scrollWidth,cw:el.clientWidth});
    }
    return out;
  });
}
const STOPS=[
  ['board',p=>p.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click())],
  ['vault',p=>p.evaluate(()=>document.querySelector('#appSeg [data-app="design"]').click())],
  ['community',p=>p.evaluate(()=>document.querySelector('#appSeg [data-app="community"]').click())],
  ['idp',p=>p.evaluate(()=>document.querySelector('#appSeg [data-app="idp"]').click())],
  ['team-today',p=>p.evaluate(()=>document.querySelector('[data-team-key="today"]').click())],
  ['team-match',p=>p.evaluate(()=>document.querySelector('[data-team-key="match"]').click())],
  ['team-training',p=>p.evaluate(()=>document.querySelector('[data-team-key="training"]').click())],
  ['team-players',p=>p.evaluate(()=>document.querySelector('[data-team-key="players"]').click())],
  ['team-avail',p=>p.evaluate(()=>document.querySelector('[data-team-key="avail"]').click())],
  ['team-scouting',p=>p.evaluate(()=>document.querySelector('[data-team-key="scouting"]').click())],
  ['team-attrs',p=>p.evaluate(()=>document.querySelector('[data-team-key="attrs"]').click())],
  ['team-playbook',p=>p.evaluate(()=>document.querySelector('[data-team-key="playbook"]').click())],
  ['team-idp',p=>p.evaluate(()=>document.querySelector('[data-team-key="idp"]').click())],
  ['settings',async p=>{await p.evaluate(()=>document.getElementById('gearBtn').click());}]
];
try{
  for(const size of ['desktop','ipad','phone']){
    if(only&&only!==size)continue;
    const app=await openApp(fx,size,{browsers,init:seedLang('ja')});
    const {page,logs}=app;
    await page.evaluate(()=>PSI18n.ready);
    assert.equal(await page.evaluate(()=>PSI18n.lang()),'ja');
    assert.equal(await page.evaluate(()=>document.documentElement.lang),'ja');
    assert.ok(await page.evaluate(()=>!!document.getElementById('psJaCss')),'Japanese font · line-break CSS');
    report[size]={};
    for(const [name,go] of STOPS){
      try{await go(page);}catch(e){report[size][name]={error:String(e.message||e).slice(0,200)};continue;}
      await page.waitForTimeout(1600);
      const left=(await leftovers(page)).filter(x=>!USER_DATA.test(x.text));
      const uniq=[...new Map(left.map(x=>[x.where+'|'+x.kind+'|'+x.text,x])).values()];
      const of=await overflow(page);
      report[size][name]={left:uniq.length,shell:uniq.filter(x=>x.where==='app.html').length,overflow:of,items:uniq.slice(0,60)};
      await page.screenshot({path:path.join(SHOTS,'ja-'+size+'-'+name+'.png')});
      if(name==='settings')await page.keyboard.press('Escape').catch(()=>{});
    }
    report[size].errors=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text)).map(l=>l.text.slice(0,200));
    await app.context.close();
  }
  fs.writeFileSync(path.join(OUT,'i18n-japanese-screens.json'),JSON.stringify(report,null,1));
  const sum={};for(const s in report){sum[s]={};for(const n in report[s])if(n!=='errors')sum[s][n]=report[s][n].left??report[s][n].error;}
  console.log(JSON.stringify(sum));
  if(!process.env.PS_JA_MEASURE){
    for(const s in report){
      assert.deepEqual(report[s].errors,[],s+' runtime errors');
      for(const n in report[s]){
        if(n==='errors')continue;const r=report[s][n];
        assert.ok(!r.error,s+' '+n+' '+r.error);
        assert.equal(r.shell,0,s+' '+n+' — shell Korean: '+JSON.stringify(r.items.filter(x=>x.where==='app.html').slice(0,8)));
        assert.ok(r.left<=MAX,s+' '+n+' — '+r.left+' Korean bits left: '+JSON.stringify(r.items.slice(0,12).map(x=>x.where+':'+x.text)));
        assert.deepEqual(r.overflow,[],s+' '+n+' overflow');
      }
    }
  }
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
