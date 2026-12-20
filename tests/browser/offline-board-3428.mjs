import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {startFixture,pw,A,WT,root,OUT} from '../fixtures/team-app.mjs';
// 3.428 — 인터넷 없이 다시 연 앱(오픈 채팅 «갤탭으로 할 때 데이터 연결 안 되어 있어도 그리거나 미리 저장한 것을 보여 줄 수 있나요?»).
// 앱을 닫으면 서버와 같은 팀 자료를 기기에서 지우고(sync.js wipeTeamCacheSoft), 다음에 인터넷 없이 열면 «오프라인이에요» 덮개가
// 화면 칸 전체(.frames)에 깔려 작전판 · 보관함까지 가렸다. 이 시험은 실제 서비스 워커로 앱을 받아 두고 → 닫고 → 인터넷 없이 다시 연다:
//  ① 작전판 · 보관함은 덮이지 않는다(작전판 가운데를 누르면 작전판) ② 보관함에 미리 받아 둔 훈련이 보이고 «보기»로 열린다
//  ③ 작전판에 그릴 수 있고 «저장»한 그림이 인터넷 없이 다시 열어도 남는다 ④ 팀 운영은 예전처럼 덮개(+ 쓸 수 있는 화면 안내 한 줄)
//  ⑤ 인터넷이 돌아오면 덮개가 걷히고 팀 자료가 다시 오며, 인터넷 없이 저장한 그림이 서버에 올라간다.
// 고치기 전 코드(offline-cover.js 없음)는 ① 에서 떨어진다.
const engine=process.env.PS_BROWSER_ENGINE||'chromium';
const out=path.join(OUT,'offline-board-3428');fs.mkdirSync(out,{recursive:true});
const CTX={
  // 갤럭시 탭(안드로이드 크롬) · 아이패드(사파리) — 둘 다 왼쪽 메뉴가 있는 태블릿 화면
  chromium:{viewport:{width:1280,height:800},deviceScaleFactor:1,hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'},
  webkit:{viewport:{width:1100,height:820},deviceScaleFactor:1,hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'}
}[engine];
// PS_PREVIOUS_DIST replays the same flow across two packaged releases on one local origin.
const previous=process.env.PS_PREVIOUS_DIST;
const candidate=path.join(root,'dist');
let site=previous?path.resolve(previous):root;
const readBuild=dir=>JSON.parse(fs.readFileSync(path.join(dir,'sw-manifest.json'),'utf8')).build;
const from=previous&&readBuild(site), to=previous&&readBuild(candidate);
if(previous)assert.ok(from&&to&&from!==to,'use distinct packaged releases');
const fx=await startFixture();
const now=Date.now(),NAME='오프라인 시험 훈련';
const it={libId:'LOFF1',type:'train',name:NAME,folder:'',tags:[],savedAt:now,createdBy:A,snap:{players:[{id:1,team:'blue',x:420,y:300,num:'7'}],equipment:[],drawings:[]}};
fx.lib.set(WT+'|LOFF1',{workspace_id:WT,lib_id:'LOFF1',type:'train',name:NAME,folder:'',tags:[],pin:false,item:it,saved_at:now,updated_at:new Date(now).toISOString(),deleted_at:null,owner_id:A,private:false});
// 서비스 워커가 실제로 파일을 받아야 하므로(라우팅은 워커의 요청을 못 본다) 정적 파일 + API 를 한 출처에서 낸다. offline 이면 접속을 끊는다.
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.jpg':'image/jpeg'};
const api=new URL(fx.base);let offline=false,base;
const server=http.createServer((req,res)=>{
  if(offline){req.socket.destroy();return;}
  const u=new URL(req.url,'http://x');
  if(u.pathname.startsWith('/rest/v1/')||u.pathname.startsWith('/auth/v1/')){
    const p=http.request({host:api.hostname,port:api.port,path:req.url,method:req.method,headers:{...req.headers,host:api.host}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});
    p.on('error',()=>{try{res.writeHead(502);res.end();}catch(_){ res.destroy(); }});req.pipe(p);return;
  }
  const file=path.resolve(site,'.'+decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(site+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);return res.end('');}
  let c=fs.readFileSync(file);
  if(u.pathname==='/studio/app.html')c=Buffer.from(c.toString().replace(/(window\.PS_SYNC=\{url:")[^"]+("[,}])/,(_,a,b)=>a+base+b));
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(c);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
const browser=await pw[engine].launch({headless:true,...(engine==='chromium'&&process.env.PS_CHROME_PATH?{executablePath:process.env.PS_CHROME_PATH}:{})});
let step='init';const errors=[];
const shot=n=>cur&&cur.screenshot({path:path.join(out,engine+'-'+n+'.png')}).catch(()=>{});
let cur=null;
try{
  const ctx=await browser.newContext({...CTX,timezoneId:'Asia/Seoul',locale:'ko-KR'});
  await ctx.addInitScript(({A,WT,base})=>{
    if(location.origin!==base)return;
    /* 인터넷 끊김 흉내: 웹킷의 setOffline 은 워커보다 먼저 이동을 끊어 쓰지 않는다 — 접속은 서버가 끊고, navigator.onLine 은 이 표시가 정한다(모든 프레임) */
    try{const d=Object.getOwnPropertyDescriptor(Navigator.prototype,'onLine');Object.defineProperty(Navigator.prototype,'onLine',{configurable:true,get(){try{if(localStorage.getItem('__pt_offline')==='1')return false;}catch(_){}return d.get.call(this);}});}catch(_){}
    if(window.top!==window)return;
    try{localStorage.setItem('ps_one_window','0');localStorage.setItem('ps_open_chooser_v1','0');}catch(_){}
    if(localStorage.getItem('wt_seeded'))return;localStorage.setItem('wt_seeded','1');
    localStorage.setItem('ps_sync_session',JSON.stringify({uid:A,at:'fixture-access-A',rt:'fixture-refresh-A',exp:Date.now()+36000000,email:'a@example.invalid'}));
    localStorage.setItem('ps_active_ws',WT);localStorage.setItem('ps_cache_owner_v1',JSON.stringify({uid:A,wid:WT}));
    localStorage.setItem('ps_ws_list',JSON.stringify([{id:WT,kind:'team',name:'가상 테스트 FC',role:'owner',owner_id:A}]));
    localStorage.setItem('ps_board_tilt3d','0');localStorage.setItem('ps_vault_px_v1',JSON.stringify({[A+'|'+WT]:1}));
  },{A,WT,base});
  await ctx.routeWebSocket('**/*',s=>s.close());
  const open=async()=>{
    const p=await ctx.newPage();p.setDefaultTimeout(45000);cur=p;
    /* 웹킷은 인터넷 없이 못 받은 파일(서비스 워커가 미리 받지 않는 글꼴 조각 · 캐시 밖 파일 · /auth/v1/user)을 주소만 든 오류로 알린다 — 스크립트 오류가 아니다(CI 첫 실행) */
    p.on('pageerror',e=>{const m=e.message||'';if(!/Failed to fetch|Load failed|NetworkError|network connection was lost|ERR_INTERNET|abort/i.test(m)&&!/^\S*:\d+\/\S*$/.test(m))errors.push(step+': '+m.slice(0,200));});
    p.on('dialog',d=>d.dismiss().catch(()=>{}));
    await p.goto(base+'/studio/app.html',{waitUntil:'domcontentloaded'});
    await p.waitForFunction(({WT})=>window.PSSync&&PSSync.dataUnlocked()&&PSSync.activeWs()===WT,{WT},{timeout:45000});
    await p.waitForFunction(()=>document.body&&!document.body.classList.contains('ps-booting')&&!document.querySelector('#loading:not(.ps-boot-done)'),null,{timeout:45000});
    await p.waitForTimeout(2500);   // 부팅 검은 덮개(app.html — 1.8초 뒤 걷힘)
    return p;
  };
  const board=async p=>{const f=await (await p.waitForSelector('#fBoard')).contentFrame();await f.waitForFunction(()=>window.__boardReady===true&&window.__boardRestoreDone===true,null,{timeout:45000});return f;};
  const cover=p=>p.evaluate(()=>{const ov=document.getElementById('psCacheWait');const f=document.getElementById('fBoard').getBoundingClientRect();const e=document.elementFromPoint(f.left+f.width/2,f.top+f.height/2);
    return {app:document.body.dataset.psApp,ov:!!ov,offline:!!(ov&&ov.querySelector('[data-ps-cw-retry]')),shown:ov?getComputedStyle(ov).display!=='none':false,text:ov?ov.innerText:'',hit:e&&(e.id||e.tagName)};});
  const nav=async(p,name,app)=>{await p.getByRole('button',{name,exact:true}).first().click();await p.waitForFunction(a=>document.body.dataset.psApp===a,app);await p.waitForTimeout(800);};

  // ── 인터넷이 있을 때 한 번 연다: 서비스 워커가 앱 파일을 받고, 보관함 훈련이 기기에 온다 ──
  step='online';
  let page=await open();
  if(previous)assert.equal(await page.evaluate(()=>window.PS_BUILD),from);
  await page.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration();if(!(r&&r.active))return false;const k=(await caches.keys()).find(n=>/^process-/.test(n));if(!k)return false;const c=await caches.open(k);return !!(await c.match('/studio/board.html'))&&!!(await c.match('/studio/offline-cover.js'))&&!!(await c.match('/studio/scout.html'));},null,{timeout:120000,polling:1000});
  await page.waitForFunction(()=>window.PSSync&&PSSync.state().kind==='ok'&&!PSSync.pending().count,null,{timeout:45000});
  await page.waitForTimeout(16500);   // 닫을 때 지우기는 연 지 15초 뒤부터(sync.js wipeAllowedNow)
  step='close';
  /* 크로미움은 실제로 닫으며(pagehide) 지운다. 웹킷이 창 닫기에 pagehide 를 안 보내는 경우를 위해 웹킷은 같은 함수를 닫기 직전에 부른다 */
  if(engine!=='chromium')await page.evaluate(()=>PSSync.cache.wipe());
  await page.close({runBeforeUnload:false});
  const probe=await ctx.newPage();await probe.goto(base+'/manifest.json');
  const wiped=await probe.evaluate(()=>({flag:!!localStorage.getItem('ps_cache_wiped_v1'),sched:!!localStorage.getItem('process_coach_v1')}));
  assert.deepEqual(wiped,{flag:true,sched:false},'닫으면 서버와 같은 팀 자료를 지우고 표시를 남긴다(이 시험의 전제)');
  await probe.evaluate(()=>localStorage.setItem('__pt_offline','1'));await probe.close();

  // ── 인터넷 없이 다시 연다 ──
  step='offline-open';offline=true;if(engine==='chromium')await ctx.setOffline(true);
  page=await open();
  await page.waitForFunction(()=>!!document.getElementById('psCacheWait'),null,{timeout:20000});
  let c=await cover(page);await shot('1-board');
  assert.equal(c.app,'board');assert.ok(c.offline,'인터넷 없이 연 덮개는 «오프라인» 판: '+JSON.stringify(c));
  assert.equal(c.shown,false,'① 작전판은 «오프라인이에요» 덮개에 가리지 않는다: '+JSON.stringify(c));
  assert.equal(c.hit,'fBoard','① 작전판 가운데를 누르면 작전판이 받는다: '+JSON.stringify(c));
  let bf=await board(page);

  step='vault';
  await nav(page,'보관함','design');
  c=await cover(page);assert.equal(c.shown,false,'① 보관함도 덮이지 않는다');
  await bf.waitForFunction(n=>((document.getElementById('drillFiles')||{}).innerText||'').includes(n),NAME,{timeout:20000});
  await shot('2-vault');
  const row=bf.locator('#drillFiles').getByText(NAME,{exact:true}).first();await row.click();
  await bf.locator('[data-vx-view]:visible').first().click();
  /* 훈련은 훈련 보기(편집기 · 보기 전용)로 열린다 */
  await bf.waitForFunction(()=>document.body.classList.contains('editing')&&state.players.some(p=>String(p.num)==='7'),null,{timeout:20000});
  await shot('3-view');
  await bf.getByRole('button',{name:'닫기',exact:true}).first().click();
  await bf.waitForFunction(()=>!document.body.classList.contains('editing'),null,{timeout:20000});

  step='draw';
  await nav(page,'보드','board');
  bf=await board(page);
  const n0=await bf.evaluate(()=>state.drawings.length);
  /* 다른 화면에서 돌아오면 판이 한 번 더 자리를 잡는다(3.097) — 그은 획이 안 들어갔으면 판 자리를 다시 재고 다시 긋는다 */
  for(let t=0;t<3;t++){
    await bf.locator('[data-tool="free"]:visible').first().click();await page.waitForTimeout(600);
    const fr=await (await page.$('#fBoard')).boundingBox(),sv=await (await bf.$('svg.board')).boundingBox();
    const X=a=>fr.x+sv.x+sv.width*a,Y=a=>fr.y+sv.y+sv.height*a;
    await page.mouse.move(X(.40),Y(.50));await page.mouse.down();await page.mouse.move(X(.50),Y(.42),{steps:6});await page.mouse.move(X(.58),Y(.48),{steps:6});await page.mouse.up();
    if(await bf.waitForFunction(n=>state.drawings.length===n+1,n0,{timeout:4000}).then(()=>true,()=>false))break;
  }
  assert.equal(await bf.evaluate(()=>state.drawings.length),n0+1,'③ 인터넷 없이 작전판에 그린다');
  const drawn=await bf.evaluate(()=>JSON.stringify(state.drawings[state.drawings.length-1].pts||state.drawings[state.drawings.length-1]));
  const firstX=await bf.evaluate(()=>{const d=state.drawings[state.drawings.length-1];return String(((d.pts||[])[0]||{}).x||'');});
  const saved=await bf.evaluate(()=>window.__boardSaveOne());
  await bf.evaluate(()=>{const v=document.getElementById('vPssSkip')||[...document.querySelectorAll('button')].find(b=>/^(나중에|담지 않기|취소)$/.test((b.textContent||'').trim())&&b.offsetParent);if(v)v.click();});
  await shot('4-draw');
  step='offline-reopen';
  // Close with a local edit. Only the installer goes online during the upgrade.
  // The board must recover the drawing before it can reach the fixture server.
  if(previous){
    await page.close({runBeforeUnload:false});
    step='upgrade-install';
    offline=false;
    if(engine==='chromium')await ctx.setOffline(false);
    page=await ctx.newPage();
    await page.goto(base+'/manifest.json');
    site=candidate;
    await page.evaluate(async()=>{const reg=await navigator.serviceWorker.ready;await reg.update();});
    const expected='process-'+to;
    let stats;
    for(let i=0;i<120&&!stats;i++){
      stats=await page.evaluate(async name=>{
        const reg=await navigator.serviceWorker.getRegistration(), active=reg&&reg.active;
        if(!active||active.state!=='activated'||!(await caches.has(name)))return null;
        const cache=await caches.open(name),info=await cache.match('/__ps_sw_install__');
        if(!info)return null;
        const ch=new MessageChannel();
        const reply=new Promise(resolve=>{
          const timer=setTimeout(()=>resolve(''),1000);
          ch.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data.release);};
        });
        active.postMessage({type:'ps-release-query'},[ch.port2]);
        try{return (await reply)===name?await info.json():null;}finally{ch.port1.close();}
      },expected);
      if(!stats)await page.waitForTimeout(400);
    }
    assert.equal(stats?.release,expected);
    assert.ok(stats.manifest&&stats.reused>0&&stats.fetched>0);
    console.log(JSON.stringify({from,to,stats}));
    offline=true;
    if(engine==='chromium')await ctx.setOffline(true);
    step='upgrade-reopen';
  }
  // 선택 파일 하나만 없는 기기. 팀 탭은 다시 열되 이미 연 작전판을 다시 띄우면 안 된다.
  assert.equal(await page.evaluate(async version=>{
    const cache=await caches.open('process-'+(version||window.PS_BUILD));
    return cache.delete('/studio/scout.html',{ignoreSearch:true});
  },to),true);
  await page.close({runBeforeUnload:false});
  page=await open();bf=await board(page);
  if(previous)assert.equal(await page.evaluate(()=>window.PS_BUILD),to);
  // 재접속 전에 실제 셸과 작전판에 적용된 CSS를 확인한다. 캐시 목록에만 있어서는 부족하다.
  for(const [doc,sheet] of [[page,'design-shell.css'],[bf,'design-views.css']]){
    const styles=await doc.evaluate(()=>({
      active:getComputedStyle(document.body).getPropertyValue('--pui-signal').trim(),
      loaded:Array.from(document.styleSheets,s=>s.href&&new URL(s.href).pathname)
    }));
    assert.ok(styles.active&&styles.loaded.includes('/studio/'+sheet),'offline design: '+sheet);
  }
  assert.ok(await bf.evaluate(()=>window.PSBoardScoutImport&&window.__ksInit&&window.__startFormInit));
  await bf.waitForFunction(n=>state.drawings.length===n+1,n0,{timeout:20000}).catch(()=>{});
  const kept=await bf.evaluate(()=>state.drawings.map(d=>JSON.stringify(d.pts||d)));
  assert.ok(kept.includes(drawn),'③ 인터넷 없이 그려 «저장»한 그림이 다시 열어도 남는다: saved='+saved+' kept='+kept.length);
  c=await cover(page);assert.equal(c.shown,false,'다시 열어도 작전판은 덮이지 않는다');

  step='team';
  await nav(page,'팀 운영','scout');
  c=await cover(page);await shot('5-team');
  assert.equal(c.shown,true,'④ 팀 운영은 예전처럼 덮개(지운 팀 자료는 인터넷이 연결되면 온다)');
  assert.match(c.text,/팀 자료는 인터넷이 연결되면 나타나요/);
  assert.match(c.text,/작전판 · 보관함 · 개인 노트는 지금도 쓸 수 있어요/,'④ 덮개에 쓸 수 있는 화면 안내 한 줄');
  assert.equal((c.text.match(/작전판 · 보관함/g)||[]).length,1,'안내 한 줄은 한 번만');

  const team=page.frameLocator('#fScout');
  await team.locator('html[data-ps-frame-unavailable]').waitFor({state:'attached'});
  assert.equal(await page.locator('#fScout').evaluate(f=>f.__psReady),false);
  assert.equal(await team.locator('#fBoard').count(),0,'앱을 중첩해서 열지 않는다');

  step='back-online';
  /* 기기의 «다시 연결됨» 신호는 모든 화면(프레임)에 온다 — 작전판은 그 신호에 맞춰 못 올린 저장을 다시 보낸다(board.html boardPrivateRetry).
     시험이 그 신호를 직접 보낸다: 느린 실행기에서는 크로미움의 setOffline 흉내가 인터넷 없이 연 창에 걸리지 않아
     setOffline(false) 가 어느 프레임에도 online 을 보내지 않았다(CI 첫 실행 · 이 컨테이너에서 CPU 4배 느리게 하면 매번 — online/offline 이벤트 0). */
  offline=false;await page.evaluate(()=>localStorage.setItem('__pt_offline','0'));
  if(engine==='chromium')await ctx.setOffline(false);
  for(const f of page.frames())await f.evaluate(()=>window.dispatchEvent(new Event('online'))).catch(()=>{});
  await page.getByRole('button',{name:'다시 시도'}).click().catch(()=>{});
  await page.waitForFunction(()=>!document.getElementById('psCacheWait')&&!!localStorage.getItem('process_coach_v1'),null,{timeout:45000});
  await page.waitForFunction(()=>window.PSSync&&!PSSync.pending().count,null,{timeout:45000});
  const pts=firstX;assert.ok(pts.length>3,'그림 첫 점 '+drawn.slice(0,80));
  const onServer=await (async()=>{for(let i=0;i<60;i++){for(const r of fx.db.values())if(String(r.v).includes(pts))return true;await new Promise(r=>setTimeout(r,500));}return false;})();
  if(!onServer)console.error('[offline-board-3428] 서버 쓰기',JSON.stringify(fx.calls.filter(c=>c.m!=='GET').slice(-8).map(c=>c.m+' '+c.p+' '+(c.q||'').slice(0,60))));
  assert.ok(onServer,'⑤ 인터넷 없이 저장한 그림은 연결되면 서버에 올라간다');
  step='retry-team';
  await nav(page,'보드','board');
  await nav(page,'팀 운영','scout');
  assert.equal(await page.locator('body.ps-frame-wait').count(),0,'다시 들어온 화면에서 로딩 표시가 재시도 링크를 가리지 않는다');
  await team.getByRole('link',{name:'다시 시도'}).click();
  await page.waitForFunction(()=>{
    const f=document.querySelector('#fScout');
    return f.__psReady&&f.contentDocument.getElementById('ps-team-shell-style')&&typeof f.contentWindow.setView==='function';
  });
  assert.ok(await bf.evaluate(drawn=>state.drawings.some(d=>JSON.stringify(d.pts||d)===drawn),drawn),'기존 작전판은 그대로');
  await shot('6-online');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,passed:true,wiped,saved,kept:kept.length,onServer}));
  await ctx.close();
}catch(e){console.error('[offline-board-3428] step='+step);await shot('fail-'+step);throw e;}
finally{await browser.close();server.close();await fx.close();}
