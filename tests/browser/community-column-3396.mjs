import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SHOTS,SIZES,A} from '../fixtures/team-app.mjs';
// 3.396 — 커뮤니티 «칼럼» 칸: 정한 필진(ps_column_writers)의 글만 보이고, 필진만 쓴다. 글 · 소제목 · 사진 · 보관함 작전판.
// 합성 팀 fixture 에서만 돈다(서버 답은 아래 route 가 흉내 낸다).
SIZES.phonec={engine:'chromium',ctx:{viewport:{width:375,height:812},deviceScaleFactor:2,isMobile:true,hasTouch:true}};
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'phone':'desktop');
const OTHER='22222222-2222-4222-8222-222222222222',WRITER2='33333333-3333-4333-8333-333333333333';
const snap=s=>({pitchSpec:'fifa',players:[{id:101,team:'blue',num:'6',pos:'',name:'가상선수',x:400+s*40,y:300},{id:102,team:'red',num:'4',pos:'',x:520,y:330+s*12}],equipment:[],drawings:[],
  ball:{x:410+s*30,y:310,scale:.62},lines:true,gridType:'off',tokenScale:.6,label:'num',tokShape:'circle',orientation:'h',area:'full',pitchView:'full',pitchN:1,tokV:2});
const THUMB='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 60"><rect width="80" height="60" fill="#1b8044"/><circle cx="40" cy="30" r="6" fill="#3a6df0"/></svg>';
// 1×1 PNG
const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const BOARD={name:'가상 빌드업 패턴',type:'train',focus:'bp',minutes:10,snap:snap(0),frames:[0,1,2].map(s=>({snap:snap(s),hold:.6,dur:1.2}))};
const ROW={id:'Kcol1',owner:WRITER2,owner_name:'아무 이름',title:'가상 칼럼 — 압박은 어디서 시작되는가<img src=x onerror="window.__xss=1">',summary:'전방 압박의 첫 걸음을 세 장면으로 살핍니다.',cat:'column',thumb:PNG,views:12,likes:3,created_at:'2026-11-30T03:00:00Z'};
const ITEM={type:'column',v:1,blocks:[
  {t:'p',text:'첫 문단입니다. <script>window.__xss=2</script>\n같은 문단의 둘째 줄.\n\n둘째 문단입니다.'},
  {t:'h',text:'첫 번째 장면'},
  {t:'img',src:PNG,cap:'가상 사진 설명'},
  {t:'img',src:'https://example.invalid/x.png',cap:'바깥 주소 — 그리지 않는다'},
  {t:'img',src:'data:image/svg+xml;base64,PHN2Zy8+',cap:'svg — 그리지 않는다'},
  {t:'board',name:'가상 빌드업 패턴',kind:'훈련',thumb:THUMB,item:BOARD},
  {t:'x',text:'모르는 칸'}]};
const SPOOF={...ROW,id:'Kspoof',owner:OTHER,title:'필진이 아닌 계정의 글'};
const fx=await startFixture(),browsers={};
try{
  const {page,context,logs}=await openApp(fx,size,{browsers});
  let writers=[{uid:WRITER2,name:'가상 필진'}];const store=new Map([[ROW.id,{...ROW,item:ITEM}]]),writes=[],views=[];
  const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
  await context.route('**/rest/v1/ps_column_writers**',route=>route.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify(writers)}));
  await context.route('**/rest/v1/rpc/ps_comm_view**',route=>{views.push(JSON.parse(route.request().postData()||'{}').pid);return route.fulfill({status:204,headers:cors,body:''});});
  await context.route('**/rest/v1/ps_community**',route=>{const r=route.request(),u=new URL(r.url()),m=r.method();
    if(m==='OPTIONS')return route.fulfill({status:204,headers:cors,body:''});
    const json=(b,st=200)=>route.fulfill({status:st,contentType:'application/json',headers:cors,body:JSON.stringify(b)});
    const id=(u.searchParams.get('id')||'').replace(/^eq\./,'');
    if(m==='GET'){
      if(u.searchParams.get('cat')!=='eq.column'&&u.searchParams.get('select')!=='item')return json([]);   // 코치 자료 · 전술노트
      if(u.searchParams.get('select')==='item')return json(store.has(id)?[{item:store.get(id).item}]:[]);
      return json([...store.values()].map(({item,...meta})=>meta).concat([SPOOF]).sort((x,y)=>String(y.created_at).localeCompare(String(x.created_at))));
    }
    const body=r.postData()?JSON.parse(r.postData()):null;writes.push({m,id:id||(body&&body.id),body});
    if(m==='POST'){store.set(body.id,{...body,views:0,likes:0,created_at:'2026-12-02T01:00:00Z'});return json([],201);}
    if(m==='PATCH'){store.set(id,{...store.get(id),...body});return json([],204);}
    if(m==='DELETE'){store.delete(id);return json([],204);}
    return route.fallback();});
  await page.waitForTimeout(2500);
  await page.evaluate(()=>window.__psShowApp('community'));
  let c=await (await page.waitForSelector('#fComm')).contentFrame();
  await c.waitForSelector('#prSeg');
  const shot=n=>page.screenshot({path:path.join(SHOTS,`community-column-${engine}-${size}-${n}.png`)});

  // 1) 칸 · 목록 — 필진의 글만, 다른 계정의 cat 흉내는 안 보인다. 필진이 아니면 «쓰기» 없음
  assert.deepEqual(await c.evaluate(()=>[...document.querySelectorAll('#prSeg button')].map(b=>b.dataset.prTab)),['coach','proc','training','elmiha','fifa','column','manager','files']);
  await c.click('#prTabColumn');
  await c.waitForSelector('#grid .pc-card',{timeout:8000}).catch(async e=>{console.error('DBG',await c.evaluate(()=>({st:PSCommunityColumn.tab&&PSCommunityColumn.tab.state(),grid:document.getElementById('grid').innerHTML.slice(0,300),tab:tabF})),logs.slice(-8));throw e;});
  let s=await c.evaluate(()=>({titles:[...document.querySelectorAll('.pc-card strong')].map(x=>x.textContent),meta:document.querySelector('.pc-card .pc-meta').textContent,write:!!document.querySelector('[data-col-new]'),
    fab:getComputedStyle(document.getElementById('upBtn')).display,sub:document.getElementById('prSub').textContent,pressed:document.getElementById('prTabColumn').getAttribute('aria-pressed'),
    count:document.getElementById('commCount').textContent,vw:innerWidth,docW:document.documentElement.scrollWidth,xss:window.__xss,segH:document.getElementById('prSeg').getBoundingClientRect().height,
    tabs:[...document.querySelectorAll('#prSeg button')].map(b=>Math.round(b.getBoundingClientRect().height))}));
  assert.deepEqual(s.titles,[ROW.title]);assert.match(s.meta,/^가상 필진 · 2026\. 11\. 30\.$/);   // 이름은 필진 표의 것
  assert.equal(s.write,false);assert.equal(s.fab,'none');assert.equal(s.pressed,'true');assert.equal(s.count,'칼럼 1편');assert.equal(s.xss,undefined);
  assert.ok(s.docW<=s.vw+1,'가로 넘침 없음 '+s.docW+'/'+s.vw);
  const lay=await c.evaluate(()=>({tops:[...new Set([...document.querySelectorAll('#prSeg button')].map(b=>Math.round(b.getBoundingClientRect().top)))],clip:[...document.querySelectorAll('#prSeg button')].filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>b.textContent),cover:(r=>Math.round(r.width/r.height*100))(document.querySelector('.pc-cover').getBoundingClientRect())}));
  assert.equal(lay.tops.length,s.vw<=383?2:1,'칸 여덟 — 좁은 폰(≤383)은 네 칸 두 줄, 그 밖은 한 줄');assert.deepEqual(lay.clip,[],'칸 이름이 잘리지 않는다');assert.ok(Math.abs(lay.cover-178)<=2,'표지 16:9 '+lay.cover);
  await shot('list');

  // 2) 읽기 — 글은 글자로만, 사진은 base64 그림만, 조회 한 번, 작전판은 읽기 전용 뷰어
  await c.click('.pc-card');
  await c.waitForSelector('.pc-reader .pc-body p');
  s=await c.evaluate(()=>({h1:document.querySelector('.pc-title h1').textContent,by:document.querySelector('.pc-by').textContent,ps:[...document.querySelectorAll('.pc-body p')].map(x=>x.innerHTML),h2:[...document.querySelectorAll('.pc-body h2')].map(x=>x.textContent),
    imgs:[...document.querySelectorAll('.pc-body .pc-fig:not(.pc-boardfig) img')].map(x=>x.getAttribute('src').slice(0,22)),caps:[...document.querySelectorAll('.pc-body figcaption')].map(x=>x.textContent),
    scripts:document.querySelectorAll('.pc-reader script,.pc-reader [onerror]').length,own:!!document.querySelector('[data-col-edit]'),report:!!document.querySelector('[data-col-report]'),like:document.querySelector('[data-col-like] .lc').textContent,
    xss:window.__xss,vw:innerWidth,docW:document.documentElement.scrollWidth}));
  assert.equal(s.h1,ROW.title);assert.match(s.by,/^가상 필진 · 2026\. 11\. 30\. · 읽는 데 1분$/);
  assert.equal(s.ps.length,2);assert.ok(s.ps[0].includes('&lt;script&gt;')&&s.ps[0].includes('<br>'));
  assert.deepEqual(s.h2,['첫 번째 장면']);assert.deepEqual(s.imgs,['data:image/png;base64,']);assert.deepEqual(s.caps,['가상 사진 설명','훈련 · 가상 빌드업 패턴']);
  assert.deepEqual([s.scripts,s.own,s.report,s.like,s.xss],[0,false,true,'3',undefined]);assert.ok(s.docW<=s.vw+1);
  assert.deepEqual(views,['Kcol1']);
  await shot('read');
  await c.click('[data-col-play="0"]');
  await c.waitForFunction(()=>document.getElementById('cvMask').classList.contains('on'),null,{timeout:20000});
  await page.waitForTimeout(1500);await shot('board');
  assert.deepEqual(views,['Kcol1'],'칼럼 안 작전판은 조회 수를 따로 올리지 않는다');
  await c.click('#cvClose');
  await c.click('[data-col-back]');
  await c.waitForSelector('.pc-card');

  // 3) 필진 계정 — 쓰기: 제목 · 글 · 소제목 · 사진 · 보관함 작전판 → 올리기
  const bf=await (await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();
  await bf.waitForFunction(()=>{ try{ return psVaultUnlocked()&&!!psMyUid(); }catch(_){ return false; } },null,{timeout:20000});
  await bf.evaluate(async items=>{ const lib=await libGet(); items.forEach(d=>{ stampCreator(d); lib.unshift(d); }); await libWrite(lib); libTouch(); },[{...BOARD,libId:'Vcol3396',thumb:THUMB,savedAt:Date.now()}]);
  writers=[{uid:WRITER2,name:'가상 필진'},{uid:A,name:'가상 코치 필진'}];
  await c.evaluate(()=>PSCommunityColumn.tab.reload());
  await c.waitForSelector('[data-col-new]');
  await c.click('[data-col-new]');
  await c.fill('#pcTitle','내가 쓴 가상 칼럼');await c.fill('#pcSum','한 줄 소개입니다.');
  await c.fill('.pc-blk textarea','본문 첫 문단.\n\n본문 둘째 문단.');
  await c.click('[data-col-add="h"]');await c.fill('.pc-blk:last-child input','가상 소제목');
  await c.setInputFiles('#pcFile',{name:'a.png',mimeType:'image/png',buffer:Buffer.from(PNG.split(',')[1],'base64')});
  await c.waitForSelector('.pc-blk img',{timeout:20000}).catch(async e=>{console.error('[community-column] photo',await c.evaluate(()=>({diag:String(PSCommunityColumn.tab.state().diag||''),toast:document.getElementById('toast').textContent,blocks:document.querySelectorAll('.pc-blk').length})));throw e;});
  await c.fill('.pc-blk:last-child input[data-f="cap"]','올린 사진');
  await c.click('[data-col-add="board"]');
  await c.waitForSelector('[data-col-lib]');
  await c.click('[data-col-lib]');
  await c.waitForFunction(()=>document.querySelectorAll('.pc-blk').length===4);
  // 소제목을 맨 위로 올렸다 내린다 — 쓰던 글이 남는다
  await c.click('.pc-blk[data-i="1"] [data-col-up]');await c.click('.pc-blk[data-i="0"] [data-col-down]');
  assert.equal(await c.inputValue('.pc-blk[data-i="0"] textarea'),'본문 첫 문단.\n\n본문 둘째 문단.');
  s=await c.evaluate(()=>({vw:innerWidth,docW:document.documentElement.scrollWidth,btn:[...document.querySelectorAll('.pc-add .pc-btn,.pc-blk-head button')].map(b=>Math.round(b.getBoundingClientRect().height))}));
  assert.ok(s.docW<=s.vw+1);assert.ok(s.btn.every(h=>h>=36),'누르는 자리 36px+ '+s.btn);
  await shot('write');
  await c.click('[data-col-publish]');
  await c.waitForFunction(()=>document.querySelectorAll('.pc-card').length===2,null,{timeout:15000});
  const post=writes.find(w=>w.m==='POST');
  assert.ok(post&&/^K/.test(post.body.id));
  assert.deepEqual([post.body.owner,post.body.owner_name,post.body.cat,post.body.title,post.body.summary,post.body.item.type],[A,'가상 코치 필진','column','내가 쓴 가상 칼럼','한 줄 소개입니다.','column']);
  assert.deepEqual(post.body.item.blocks.map(b=>b.t),['p','h','img','board']);
  assert.match(post.body.item.blocks[2].src,/^data:image\/jpeg;base64,/);assert.match(post.body.thumb,/^data:image\/jpeg;base64,/);
  const pb=post.body.item.blocks[3];assert.equal(pb.item.snap.players[0].name,'','작전판의 선수 이름은 빠진다');assert.equal(pb.item.frames.length,3);
  // 4) 내 글 — 고치기 · 삭제
  await c.click('.pc-card');   // 최신 글이 먼저
  await c.waitForSelector('[data-col-edit]');
  assert.equal(await c.evaluate(()=>!!document.querySelector('[data-col-report]')),false);
  await c.click('[data-col-edit]');
  await c.fill('#pcTitle','내가 쓴 가상 칼럼 (고침)');
  await c.click('[data-col-publish]');
  await c.waitForFunction(()=>[...document.querySelectorAll('.pc-card strong')].some(x=>x.textContent==='내가 쓴 가상 칼럼 (고침)'),null,{timeout:15000});
  const patch=writes.find(w=>w.m==='PATCH');assert.ok(patch&&patch.id===post.body.id&&!('owner' in patch.body)&&!('cat' in patch.body));
  await c.evaluate(()=>{window.confirm=()=>true;});
  await c.click('.pc-card');await c.waitForSelector('[data-col-del]');await c.click('[data-col-del]');
  await c.waitForFunction(()=>document.querySelectorAll('.pc-card').length===1,null,{timeout:15000});
  assert.ok(writes.some(w=>w.m==='DELETE'&&w.id===post.body.id));

  // 5) 코치 자료 칸에는 칼럼이 섞이지 않는다 · 칸을 오가도 그대로
  await c.click('#prTabCoach');
  s=await c.evaluate(()=>({col:document.body.classList.contains('pr-column'),cards:document.querySelectorAll('#grid .pc-card').length,fab:getComputedStyle(document.getElementById('upBtn')).display}));
  assert.deepEqual([s.col,s.cards],[false,0]);assert.notEqual(s.fab,'none');
  await c.click('#prTabColumn');await c.waitForSelector('.pc-card');

  const errs=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));
  assert.deepEqual(errs,[],'페이지 오류 없음');
  console.log(JSON.stringify({engine,size,passed:true}));
}catch(e){console.error(e);process.exitCode=1;
}finally{
  for(const b of Object.values(browsers))await b.close().catch(()=>{});
  await fx.close();
}
