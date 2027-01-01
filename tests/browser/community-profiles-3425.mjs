/* 커뮤니티 «프로필» 칸: 목록 · 거르기 → 한 장(연락처 보기 · 신고) → 이 기기 프로필 만들기 → 올리기 창 → 고쳐 올리기 → 내리기 → 서버 표가 없을 때.
   합성 팀 fixture 에서만 돈다(프로필 표 · 연락처 함수 · 신고는 아래 route 가 흉내 낸다). 이름은 모두 가상. */
import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,ready,SHOTS,SIZES,A} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'ipad':'desktop');
SIZES.phonec={engine:'chromium',ctx:{viewport:{width:375,height:812},deviceScaleFactor:2,isMobile:true,hasTouch:true}};
SIZES.tabletc={engine:'chromium',ctx:{viewport:{width:768,height:1024},deviceScaleFactor:1,hasTouch:true}};
const U=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),DAY=864e5,iso=d=>new Date(Date.now()+d).toISOString();
const PHOTO='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z';
const seed=(n,o)=>({owner:U(n),kind:'player',status:'seek',name:'가상 선수'+n,role:'RB',team:'프로세스FC U15',want:'고등학교 팀',regions:['서울'],birth_year:2010,body:{strengths:'빠름\n일대일'},photo:'',contact:'',
  created_at:iso(-20*DAY),updated_at:iso(-n*DAY),expires_at:iso(80*DAY),hidden_at:null,...o});
const fx=await startFixture(),browsers={};
try{
  const {page,context,logs}=await openApp(fx,size,{browsers});
  const rows=new Map([seed(1,{name:'가1<img src=x onerror="window.__xss=1">',created_at:iso(-2*DAY),contact:'010-0000-0001',photo:PHOTO,body:{strengths:'빠름\n<b>일대일</b>',video:'https://example.invalid/v'}}),
    seed(2,{kind:'coach',name:'가상 코치2',role:'GK 코치',team:'프로세스FC',want:'중등 GK 코치',regions:['부산','경남'],birth_year:1985,status:'open',body:{license:'AFC B',coachJobs:[{team:'프로세스FC U15',role:'GK 코치',from:'2023-03',to:'now'},{team:'<b>OO중학교</b> 축구부',role:'수석코치',from:'2019',to:'2023-02'}]}}),
    seed(3,{name:'가상 선수3',role:'ST',regions:['경기','서울'],birth_year:2011,want:'대학 팀'}),seed(4,{name:'숨긴 선수4',hidden_at:iso(-DAY)}),seed(5,{name:'지난 선수5',expires_at:iso(-DAY)})].map(r=>[r.owner,r]));
  const writes=[],selects=[],contactCalls=[];let missing=false;
  const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
  const J=(route,b,st=200)=>route.fulfill({status:st,contentType:'application/json',headers:cors,body:JSON.stringify(b)});
  const pub=(r,sel)=>{const {contact,body,photo,...o}=r;o.has_contact=!!contact.trim();
    for(const c of sel.split(',')){const m=c.match(/^(\w+):body->(>?)(\w+)$/);if(m){const v=(body||{})[m[3]];o[m[1]]=v===undefined?null:m[2]?(typeof v==='string'?v:JSON.stringify(v)):v;}}
    return /(^|,)body(,|$)/.test(sel)?{...o,body,photo}:o;};
  await context.route('**/rest/v1/ps_comm_profiles**',route=>{const r=route.request(),u=new URL(r.url()),m=r.method(),q=u.searchParams,auth=/fixture-access-A/.test(r.headers().authorization||'');
    if(m==='OPTIONS')return route.fulfill({status:204,headers:cors,body:''});
    if(missing)return J(route,{code:'PGRST205',message:'not found'},404);
    const own=(q.get('owner')||'').replace(/^eq\./,'');
    if(m==='GET'){selects.push(q.get('select')||'');
      const seen=[...rows.values()].filter(x=>(!own||x.owner===own)&&((!x.hidden_at&&Date.parse(x.expires_at)>Date.now())||(auth&&x.owner===A))).sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at));
      return J(route,seen.map(x=>pub(x,q.get('select')||'')));}
    if(!auth)return J(route,{message:'denied'},401);
    const body=r.postData()?JSON.parse(r.postData()):null;writes.push({m,own,body,prefer:r.headers().prefer||''});
    if(m==='POST'){if(rows.has(A))return J(route,{code:'23505'},409);rows.set(A,{...seed(0),...body,owner:A,created_at:iso(0),updated_at:iso(0),expires_at:iso(90*DAY),hidden_at:null});return J(route,[],201);}
    if(m==='PATCH'&&own===A){rows.set(A,{...rows.get(A),...body,updated_at:iso(0),expires_at:iso(90*DAY)});return J(route,[],204);}
    if(m==='DELETE'&&own===A){rows.delete(A);return J(route,[],204);}
    return J(route,{message:'denied'},403);});
  await context.route('**/rest/v1/rpc/ps_comm_profile_contact**',route=>{const r=route.request();if(r.method()==='OPTIONS')return route.fulfill({status:204,headers:cors,body:''});
    const id=JSON.parse(r.postData()).p_owner;contactCalls.push({id,auth:r.headers().authorization||''});return J(route,(rows.get(id)||{contact:''}).contact);});
  await context.route('**/rest/v1/ps_comm_reports**',route=>{const r=route.request();if(r.method()==='OPTIONS')return route.fulfill({status:204,headers:cors,body:''});
    writes.push({m:'REPORT',body:JSON.parse(r.postData())});return J(route,[],201);});
  await page.waitForTimeout(2500);
  await page.evaluate(()=>window.__psShowApp('community'));
  const c=await (await page.waitForSelector('#fComm')).contentFrame();
  await c.waitForSelector('#prSeg');
  await c.evaluate(()=>{window.confirm=()=>true;});   /* fixture 는 확인 창을 닫는다 — 이 시험은 «예»로 */
  const shot=n=>page.screenshot({path:path.join(SHOTS,`community-profiles-${engine}-${size}-${n}.png`)});
  const toast=()=>c.evaluate(()=>document.getElementById('toast').textContent);
  const names=()=>c.evaluate(()=>[...document.querySelectorAll('.pp-card b')].map(b=>b.textContent));
  const dbg=async e=>{console.error('DBG',await c.evaluate(()=>({st:typeof profilesTab!=='undefined'&&profilesTab?profilesTab.state():null,html:document.getElementById('grid').innerHTML.slice(0,500)})));throw e;};
  const box=()=>c.evaluate(()=>({vw:innerWidth,docW:document.documentElement.scrollWidth,
    hit:[...document.querySelectorAll('#grid .pp-btn,#grid .pp-chip,#grid .pp-back,#grid select,#grid .pp-card,#grid .pp-pick,#grid .pp-check')].filter(b=>b.getClientRects().length).map(b=>Math.round(b.getBoundingClientRect().height)),
    font:[...new Set([...document.querySelectorAll('#grid .pp *')].filter(x=>x.getClientRects().length&&x.childNodes.length&&[...x.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())).map(x=>parseFloat(getComputedStyle(x).fontSize)))].sort((a,b)=>a-b)}));
  const fits=async label=>{const b=await box();assert.ok(b.docW<=b.vw+1,label+' 가로 넘침 없음 '+b.docW+'/'+b.vw);assert.ok(b.hit.every(h=>h>=44),label+' 누르는 자리 44px+ '+b.hit);
    assert.ok(b.font.every(f=>[12,14,16,20,28].includes(f)),label+' 글자 크기 '+b.font);return b;};

  // 1) 칸 · 목록 — 숨긴 줄 · 기한 지난 줄은 없다. 카드엔 사진이 없고 글은 글자로만
  await c.click('#prTabJoin');await c.click('#prTabProfiles');
  await c.waitForSelector('.pp-card',{timeout:15000}).catch(dbg);
  let s=await c.evaluate(()=>({tabs:[...document.querySelectorAll('#prSeg button')].map(b=>b.dataset.prTab),pressed:document.getElementById('prTabProfiles').getAttribute('aria-pressed'),sub:document.getElementById('prSub').textContent,
    ph:document.getElementById('commSearch').placeholder,count:document.getElementById('commCount').textContent,imgs:document.querySelectorAll('.pp-card img').length,strip:document.querySelector('.pp-strip-t span').textContent,
    up:!!document.querySelector('.pp-strip [data-pp-up]'),fab:getComputedStyle(document.getElementById('upBtn')).display,xss:window.__xss,
    tops:[...new Set([...document.querySelectorAll('#prSeg button')].map(b=>Math.round(b.getBoundingClientRect().top)))].length,
    clip:[...document.querySelectorAll('#prSeg button')].filter(b=>(g=>{g.selectNodeContents(b);return g.getBoundingClientRect().width;})(document.createRange())>b.clientWidth+1).map(b=>b.textContent)}));
  assert.deepEqual(s.tabs,['field','read','elmiha','files','join']);
  assert.deepEqual(await names(),['가1<img src=x onerror="window.__xss=1">','가상 코치2','가상 선수3']);
  assert.deepEqual([s.pressed,s.sub,s.ph,s.count,s.imgs,s.up,s.fab,s.xss],['true','팀을 찾는 선수 · 자리를 찾는 코치','이름·포지션·소속 검색','프로필 3개 · 이번 주 새로 1',0,true,'none',undefined]);
  /* 3.440 «새로»(올린 지 7일) · 경력 한 줄 — 목록 요청은 body 를 통째로 받지 않고 경력 · 자격 별칭만 */
  const nk=await c.evaluate(()=>({nw:[...document.querySelectorAll('.pp-card')].filter(x=>x.querySelector('.pp-new')).map(x=>x.querySelector('b').textContent),car:[...document.querySelectorAll('.pp-car')].map(x=>x.textContent),b:document.querySelectorAll('.pp-card b').length}));
  assert.deepEqual(nk.nw,['가1<img src=x onerror="window.__xss=1">']);assert.equal(nk.car.length,1);assert.match(nk.car[0],/^지도 경력 \d+년( \d+개월)? · 팀 2곳 · AFC B$/);assert.equal(nk.b,3,'경력 글은 글자로만');
  assert.ok(selects.some(x=>/jc:body->coachJobs/.test(x)&&!/(^|,)body(,|$)/.test(x)),'목록은 별칭만 '+selects.join(' | '));
  assert.match(s.strip,/프로필을 만들고 커뮤니티에 올려 보세요/);
  assert.equal(s.tops,1,'다섯 탭은 한 줄');assert.deepEqual(s.clip,[],'칸 이름이 잘리지 않는다');
  await fits('목록');await shot('list');
  if(size==='phonec'){await page.setViewportSize({width:320,height:700});await page.waitForTimeout(250);
    const n=await c.evaluate(()=>({tops:[...new Set([...document.querySelectorAll('#prSeg button')].map(b=>Math.round(b.getBoundingClientRect().top)))].length,vw:innerWidth,docW:document.documentElement.scrollWidth,
      clip:[...document.querySelectorAll('#prSeg button')].filter(b=>(g=>{g.selectNodeContents(b);return g.getBoundingClientRect().width;})(document.createRange())>b.clientWidth+1).map(b=>b.textContent)}));
    assert.deepEqual([n.tops,n.clip],[1,[]],'320 폭 한 줄 · 잘림 없음');assert.ok(n.docW<=n.vw+1,'320 폭 넘침 없음 '+n.docW);
    await page.setViewportSize({width:375,height:812});await page.waitForTimeout(250);}

  // 2) 거르기: 종류 · 지역 · 출생 연도 · 찾기
  await c.click('[data-pp-kind="coach"]');assert.deepEqual(await names(),['가상 코치2']);
  await c.click('[data-pp-kind="all"]');await c.selectOption('[data-pp-region]','경기');assert.deepEqual(await names(),['가상 선수3']);
  await c.selectOption('[data-pp-region]','');
  assert.deepEqual(await c.evaluate(()=>[...document.querySelectorAll('[data-pp-year] option')].map(o=>o.value)),['','2011','2010','1985']);
  await c.selectOption('[data-pp-year]','1985');assert.deepEqual(await names(),['가상 코치2']);
  await c.selectOption('[data-pp-year]','');
  await c.fill('#commSearch','대학');await c.waitForFunction(()=>document.querySelectorAll('.pp-card').length===1);assert.deepEqual(await names(),['가상 선수3']);
  await c.fill('#commSearch','없는말');await c.waitForSelector('.pp-status');assert.match(await c.locator('.pp-status').innerText(),/조건에 맞는 프로필이 없습니다/);
  await c.fill('#commSearch','');await c.waitForFunction(()=>document.querySelectorAll('.pp-card').length===3);

  // 3) 한 장: 그 사람 것만 더 받는다 · 연락처는 눌러야 · 신고
  await c.click(`[data-pp-open="${U(1)}"]`);
  await c.waitForSelector('.pp-view section',{timeout:10000}).catch(dbg);
  s=await c.evaluate(()=>({h:document.querySelector('.pp-vt h1').textContent,img:(document.querySelector('.pp-vh img')||{}).src||'',li:[...document.querySelectorAll('.pp-view section li')].map(x=>x.textContent),
    b:document.querySelectorAll('.pp-view section b').length,a:document.querySelectorAll('.pp-view a').length,contactBtn:!!document.querySelector('[data-pp-contact]'),text:document.querySelector('.pp-view').innerText,xss:window.__xss}));
  assert.equal(s.h,'가1<img src=x onerror="window.__xss=1">');assert.ok(s.img.startsWith('data:image/jpeg'));assert.deepEqual(s.li,['빠름','<b>일대일</b>']);
  assert.deepEqual([s.b,s.a,s.contactBtn,s.xss],[0,0,true,undefined]);assert.doesNotMatch(s.text,/010-0000-0001/,'누르기 전엔 연락처가 없다');assert.match(s.text,/에 올림 · .*까지 보입니다/);
  await fits('한 장');await shot('view');
  await c.click('[data-pp-contact]');await c.waitForFunction(()=>/010-0000-0001/.test(document.querySelector('.pp-contact').textContent));
  assert.deepEqual(contactCalls.map(x=>[x.id,/fixture-access-A/.test(x.auth)]),[[U(1),true]],'연락처는 로그인 토큰으로 한 건');
  await c.click('[data-pp-report]');await c.waitForFunction(()=>/신고를 접수했습니다/.test(document.getElementById('toast').textContent));
  assert.deepEqual(writes.filter(w=>w.m==='REPORT').map(w=>[w.body.pub_id,w.body.reporter]),[['pf:'+U(1),A]]);
  assert.ok(selects.length>0&&selects.every(x=>!/(^|,)contact(,|$)/.test(x)),'어느 요청도 contact 칸을 읽지 않는다 '+selects.join(' | '));
  await c.click('[data-pp-back]');await c.waitForSelector('.pp-card');
  // 연락처를 안 올린 프로필엔 칸이 없다
  await c.click(`[data-pp-open="${U(2)}"]`);await c.waitForSelector('.pp-view section');
  assert.equal(await c.evaluate(()=>document.querySelectorAll('.pp-contact').length),0);
  /* 3.440 지도 경력 — 최근 것부터 시간줄 · «지금» · 전체 기간 · 팀 이름은 글자로 */
  s=await c.evaluate(()=>({h:document.querySelector('.pp-jobs h3').textContent,li:[...document.querySelectorAll('.pp-jobs ul.pc-tl>li')].map(x=>x.innerText.replace(/\s+/g,' ').trim()),now:document.querySelectorAll('.pp-jobs .pc-now').length,b:document.querySelectorAll('.pp-jobs .pc-tx b b').length}));
  assert.match(s.h,/^지도 경력모두 \d+년/);assert.equal(s.li.length,2);assert.match(s.li[0],/^프 프로세스FC U15 GK 코치\s?지금 2023\.3 – 지금 · \d+년/);assert.match(s.li[1],/<b>OO중학교<\/b> 축구부 수석코치 2019 – 2023\.2 · 4년 2개월$/);
  assert.deepEqual([s.now,s.b],[1,0]);
  await fits('지도 경력');await shot('career');
  await c.click('[data-pp-back]');await c.waitForSelector('.pp-card');

  // 4) 올리기 — 이 기기에 프로필이 없으면 만들기부터
  await c.click('.pp-strip [data-pp-up]');await c.waitForSelector('.pp-form');
  assert.match(await c.locator('.pp-form').innerText(),/먼저 프로필을 만들어 주세요/);
  await c.click('.pp-form [data-pp-edit]');
  const f=await (await c.waitForSelector('.pp-edit iframe')).contentFrame();
  await f.waitForFunction(()=>window.__psProfileApp&&__psProfileApp.loaded(),null,{timeout:30000});
  await f.locator('#pfAddPlayer').click();
  for(const [k,v] of [['name','가상 김선수'],['birth','2010. 3. 14.'],['position','RB · 오른발'],['team','프로세스FC U15'],['strengths','오버래핑\n일대일 수비'],['contact','010-0000-0009']])await f.locator('#pf_'+k).fill(v);
  /* 3.440 경력 한 줄 — 월을 먼저 고르고 해를 나중에(둘 다 적힌다) · 끝은 «지금» */
  await f.locator('[data-jadd="teams"]').click();
  await f.locator('.pc-row[data-j="teams"] [data-c="team"]').fill('프로세스FC U15');await f.locator('.pc-row[data-j="teams"] [data-c="role"]').fill('RB');
  await f.selectOption('.pc-row[data-j="teams"] [data-c="fm"]','03');await f.selectOption('.pc-row[data-j="teams"] [data-c="fy"]','2024');
  await f.check('.pc-row[data-j="teams"] [data-c="now"]');
  assert.equal(await f.evaluate(()=>[...document.querySelectorAll('.pc-row[data-j="teams"] [data-c="ty"],.pc-row[data-j="teams"] [data-c="tm"]')].every(x=>x.disabled)),true,'«지금»이면 끝 고르개를 잠근다');
  s=await c.evaluate(()=>({vw:innerWidth,docW:document.documentElement.scrollWidth,ih:Math.round(document.querySelector('.pp-edit iframe').getBoundingClientRect().height)}));
  assert.ok(s.docW<=s.vw+1&&s.ih>=500,'만들기 틀 '+JSON.stringify(s));
  await c.click('.pp-edit [data-pp-back]');
  await c.waitForFunction(()=>/이 기기에 만든 프로필 1장/.test((document.querySelector('.pp-strip-t span')||{}).textContent||''),null,{timeout:10000}).catch(dbg);

  // 5) 올리기 창 → 서버에 가는 줄
  await c.click('.pp-strip [data-pp-up]');await c.waitForSelector('form.pp-form');
  s=await c.evaluate(()=>({pick:[...document.querySelectorAll('[name=pid]')].map(x=>x.checked),year:document.querySelector('[name=year]').checked,contact:document.querySelector('[name=contact]').checked,consent:document.querySelector('[name=consent]').checked,
    regs:document.querySelectorAll('[data-pp-reg]').length}));
  assert.deepEqual(s,{pick:[true],year:true,contact:false,consent:false,regs:18});
  await fits('올리기 창');await shot('form');
  await c.click('[data-pp-submit]');assert.match(await toast(),/활동 지역을 하나 이상/);
  for(const r of ['서울','경기','인천'])await c.click(`[data-pp-reg="${r}"]`);
  await c.click('[data-pp-reg="부산"]');assert.match(await toast(),/세 곳까지/);
  assert.equal(await c.evaluate(()=>document.querySelector('[data-pp-reg="부산"]').getAttribute('aria-pressed')),'false');
  await c.click('[data-pp-submit]');assert.match(await toast(),/본인 또는 보호자 확인/);
  assert.equal(writes.filter(w=>w.m==='POST').length,0,'확인 전에는 보내지 않는다');
  await c.fill('[name=want]','고등학교 팀 · 오른쪽 수비');await c.check('[name=consent]');
  await c.click('[data-pp-submit]');
  await c.waitForFunction(()=>/올라가 있습니다/.test((document.querySelector('.pp-strip-t span')||{}).textContent||''),null,{timeout:10000}).catch(dbg);
  let w=writes.find(x=>x.m==='POST');
  assert.deepEqual([w.body.kind,w.body.name,w.body.role,w.body.team,w.body.want,w.body.regions,w.body.birth_year,w.body.contact,w.body.consent,w.body.status],
    ['player','가상 김선수','RB · 오른발','프로세스FC U15','고등학교 팀 · 오른쪽 수비',['서울','경기','인천'],2010,'',true,'seek']);
  assert.doesNotMatch(JSON.stringify(w.body),/3\. 14|010-0000-0009|"owner"/,'생일 · 끈 연락처 · owner 는 보내지 않는다');assert.match(w.prefer,/return=minimal/);
  assert.deepEqual(Object.keys(w.body.body).sort(),['strengths','teams']);
  assert.deepEqual(w.body.body.teams,[{team:'프로세스FC U15',role:'RB',from:'2024-03',to:'now'}],'경력 줄 — 해 · 월 · 지금');
  assert.equal((await names())[0],'가상 김선수');assert.equal(await c.evaluate(()=>document.getElementById('commCount').textContent),'프로필 4개 · 이번 주 새로 2');
  assert.match(await c.evaluate(()=>document.querySelector('.pp-card .pp-car').textContent),/^경력 \d+년( \d+개월)? · 팀 1곳$|^경력 \d+개월 · 팀 1곳$/);
  await shot('posted');

  // 6) 고쳐 올리기 — 올린 값이 미리 들어 있고 연락처를 켜면 그때 보낸다
  await c.click('.pp-strip [data-pp-up]');await c.waitForSelector('form.pp-form');
  s=await c.evaluate(()=>({regs:[...document.querySelectorAll('[data-pp-reg][aria-pressed=true]')].map(b=>b.dataset.ppReg),want:document.querySelector('[name=want]').value,consent:document.querySelector('[name=consent]').checked}));
  assert.deepEqual(s,{regs:['서울','경기','인천'],want:'고등학교 팀 · 오른쪽 수비',consent:false});
  await c.check('[name=status][value=open]');await c.check('[name=contact]');await c.check('[name=consent]');await c.click('[data-pp-submit]');
  await c.waitForFunction(()=>!document.querySelector('form.pp-form'),null,{timeout:10000}).catch(dbg);
  w=writes.find(x=>x.m==='PATCH');assert.deepEqual([w.own,w.body.status,w.body.contact],[A,'open','010-0000-0009']);
  // 내 한 장: 신고 단추 없음 · 내 연락처 보기
  await c.click(`.pp-strip [data-pp-open="${A}"]`);await c.waitForSelector('.pp-view section');
  assert.deepEqual(await c.evaluate(()=>[!!document.querySelector('[data-pp-report]'),!!document.querySelector('[data-pp-contact]')]),[false,true]);
  await c.click('[data-pp-back]');await c.waitForSelector('.pp-card');

  // 7) 내리기 — 이 기기의 프로필은 남는다
  await c.click('.pp-strip [data-pp-down]');
  await c.waitForFunction(()=>/이 기기에 만든 프로필 1장/.test((document.querySelector('.pp-strip-t span')||{}).textContent||''),null,{timeout:10000}).catch(dbg);
  assert.deepEqual(writes.filter(x=>x.m==='DELETE').map(x=>x.own),[A]);assert.deepEqual(await names(),['가1<img src=x onerror="window.__xss=1">','가상 코치2','가상 선수3']);

  // 8) 다른 칸과 안 섞인다 · 서버 표가 없으면 준비 중(만들기는 열린다)
  await c.click('#prTabField');
  s=await c.evaluate(()=>({on:document.body.classList.contains('pr-profiles'),cards:document.querySelectorAll('#grid .pp-card,#grid .pp-strip').length,fab:getComputedStyle(document.getElementById('upBtn')).display}));
  assert.deepEqual([s.on,s.cards],[false,0]);assert.notEqual(s.fab,'none');
  missing=true;await page.reload();
  // Initial sync may still replace the shell after the splash disappears. Wait as on first open.
  await ready(page);
  await page.waitForFunction(()=>window.PSSync&&PSSync.dataUnlocked()&&!document.body.classList.contains('ps-booting'),null,{timeout:60000});
  await page.evaluate(()=>window.__psShowApp('community'));
  const c2=await (await page.waitForSelector('#fComm')).contentFrame();
  await c2.waitForSelector('#prSeg');await c2.click('#prTabJoin');await c2.click('#prTabProfiles');
  await c2.waitForSelector('.pp-status [data-pp-edit]',{timeout:15000});
  assert.match(await c2.locator('.pp-status').innerText(),/준비하고 있습니다/);

  const errs=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));
  assert.deepEqual(errs,[],'페이지 오류 없음');
  console.log(JSON.stringify({engine,size,passed:true}));
}catch(e){console.error(e);process.exitCode=1;
}finally{
  for(const b of Object.values(browsers))await b.close().catch(()=>{});
  await fx.close();
}
