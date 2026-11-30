import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

// Actual scout iframe + actual shared storage, in a fresh browser profile.
// Every external request is blocked. Only synthetic players and dates exist.
const require=createRequire(import.meta.url),pw=require(process.env.PS_PLAYWRIGHT_MODULE||'playwright');
const root=process.env.PS_TEST_REPO||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const out=process.env.PS_TEST_OUTPUT||path.join(root,'test-results/injury-body-3386'),engine=process.env.PS_BROWSER_ENGINE||'chromium';
fs.mkdirSync(out,{recursive:true});
const build=fs.readFileSync(path.join(root,'studio/app.html'),'utf8').match(/window\.PS_BUILD='([^']+)'/)[1];
const UID='fixture-attendance-coach',WID='fixture-attendance-team',TODAY='2026-09-15',KEY='scout_tool_v1';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
const server=http.createServer((request,response)=>{
  const url=new URL(request.url,'http://local');
  if(url.pathname==='/fixture-attendance.html'){
    response.writeHead(200,{'Content-Type':mime['.html'],'Cache-Control':'no-store'});
    response.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,iframe{margin:0;border:0;width:100%;height:100%}iframe{display:block}</style></head><body><script>window.PS_BUILD='+JSON.stringify(build)+';</script><script src="/studio/storage.js"></script><script src="/studio/scouting-store.js"></script><iframe id="fixtureScout" src="/studio/scout.html?fixture=attendance"></iframe></body></html>');return;
  }
  let file;try{file=path.resolve(root,'.'+decodeURIComponent(url.pathname));}catch(_){response.writeHead(400).end();return;}
  if(!file.startsWith(root+path.sep)){response.writeHead(403).end();return;}
  try{response.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});response.end(fs.readFileSync(file));}catch(_){response.writeHead(404).end();}
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
const base='http://127.0.0.1:'+server.address().port;
const sync=fs.readFileSync(path.join(root,'studio/sync.js'),'utf8');
function sourceFunction(name){const start=sync.indexOf('function '+name+'('),end=sync.indexOf('\nfunction ',start+1);assert.ok(start>=0&&end>start,name);return sync.slice(start,end);}
const readiness=`var MATCH_KEY='cs_team_matches_v1',SCHEDULE_KEY='process_coach_v1',SCOUT_KEY='cs_scout_targets_v1',MKEY='ps_sync_meta',OWNERKEY='ps_cache_owner_v1';
var matchReadyPending=false,scheduleReadyPending=false,scoutReadyPending=false;
function getSess(){return JSON.parse(localStorage.getItem('ps_sync_session')||'null');}
function activeWs(){return localStorage.getItem('ps_active_ws');}
function dataUnlocked(){return true;}
function isTeamWs(){return true;}
function activeWsObj(){return JSON.parse(localStorage.getItem('ps_ws_list')||'[]').find(w=>w.id===activeWs());}
function permsRaw(){return localStorage.getItem('cs_perms_v1');}
${['meta','keyReady','scheduleReadyRaw','scoutWriteAllowed','scoutReadyRaw'].map(sourceFunction).join('\n')}
return keyReady;`;
const fixture={attrs:[],positions:[{id:'fixture-gk',name:'GK',targets:{}},{id:'fixture-cm',name:'CM',targets:{}}],
  players:[
    {id:'p1',name:'가상 강민',num:'1',grp:'A팀',posId:'fixture-gk',status:'ok'},
    {id:'p2',name:'가상 부상 <img src=x onerror="window.fixtureXss=1">',num:'2',grp:'A팀',posId:'fixture-cm',status:'injury'},
    {id:'p3',name:'가상 재활',num:'3',grp:'B팀',posId:'fixture-cm',status:'rehab'},
    {id:'p4',name:'가상 정상',num:'4',grp:'B팀',posId:'fixture-cm',status:'ok'},
    {id:'p5',name:'가상 신규',num:'5',grp:'A팀',posId:'fixture-cm',status:'ok'},
  ],meta:{evalMode:'fifa',statusRuns:{p1:[{s:'ok',from:'2026-09-02',to:TODAY}],p2:[{s:'injury',from:'2026-09-02',to:TODAY}],p3:[{s:'rehab',from:'2026-09-02',to:TODAY}],p4:[{s:'ok',from:'2026-09-02',to:TODAY}],p5:[{s:'ok',from:'2026-09-14',to:TODAY}]}}};
const train=()=>({board:{sched:'훈련',theme:'합성 훈련'}}),off=()=>({off:true,board:{sched:'OFF'}});
const aWeeks={'-1':[{}, {}, {}, {}, train(), off(), {}],'0':[train(), {match:{opponent:'가상 상대'},board:{sched:'경기'}}, {}, {}, {}, off(), off()]};
const bWeeks={'-1':[{}, {}, {}, train(), {}, off(), {}],'0':[train(), {}, {}, {}, {}, off(), off()]};
const schedule={v:1,anchorMonday:'2026-09-14',weeks:aWeeks,grpWeeks:{'A팀':aWeeks,'B팀':bWeeks}};
async function makeContext(browser,width){
  const context=await browser.newContext({locale:'ko-KR',viewport:{width,height:900},hasTouch:width<600,isMobile:width<600,timezoneId:'Asia/Seoul',serviceWorkers:'block'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort('blockedbyclient'));
  await context.routeWebSocket('**/*',socket=>socket.close());
  await context.addInitScript(({UID,WID,readiness})=>{
    if(!localStorage.getItem('fixture-attendance-now'))localStorage.setItem('fixture-attendance-now','2026-09-15T12:00:00+09:00');
    const NativeDate=Date;class FixtureDate extends NativeDate{constructor(...args){super(...(args.length?args:[NativeDate.parse(localStorage.getItem('fixture-attendance-now'))]));}static now(){return NativeDate.parse(localStorage.getItem('fixture-attendance-now'));}}
    window.Date=FixtureDate;window.fixtureXss=0;
    if(!localStorage.getItem('fixture-attendance-seeded')){
      localStorage.setItem('fixture-attendance-seeded','1');
      localStorage.setItem('ps_sync_session',JSON.stringify({uid:UID,at:'synthetic-only'}));localStorage.setItem('ps_active_ws',WID);
      localStorage.setItem('ps_cache_owner_v1',JSON.stringify({v:1,uid:UID,wid:WID,nonce:'synthetic'}));
      localStorage.setItem('ps_ws_list',JSON.stringify([{id:WID,kind:'team',name:'가상 출석 테스트 팀',role:'owner'}]));
      localStorage.setItem('cs_perms_v1',JSON.stringify({v:1,defaultRole:'player',members:{[UID]:{role:'executive',scopes:['team','schedule']}}}));
      localStorage.setItem('cs_lang','ko');localStorage.setItem('ps_sched_grp','');
      const seal=localStorage.getItem('ps_cache_owner_v1');localStorage.setItem('ps_sync_meta',JSON.stringify({h:{},c:{},r:{process_coach_v1:{w:WID,u:UID,o:seal,present:false},cs_scout_targets_v1:{w:WID,u:UID,o:seal,present:false}}}));
    }
    // This isolated server confirms an initially absent synthetic roster.
    window.PSSync={session:()=>JSON.parse(localStorage.getItem('ps_sync_session')||'null'),dataUnlocked:()=>true,rosterReady:()=>true,keyReady:new Function(readiness)()};
    window.PSItems={active:()=>false};
  },{UID,WID,readiness});
  return context;
}
async function ready(page){const frame=page.frame({url:/studio\/scout\.html/});await frame.waitForFunction(()=>typeof renderAvail==='function'&&window.PSParticipation&&window.PSPerms&&typeof scoutBootPending!=='undefined'&&!scoutBootPending);return frame;}
/* 3.386 — 부상 리포트 개인 한 장의 사람 그림 · 세부 자리 · 메모(사용자 11/30 «사람 그림 나오고 부위 눌러서 정확히 어디 부위인지» · «메모할 수 있는 것도» → 목업 A안).
   ① 앞 · 뒤 그림에 부상마다 번호 · 자리 칠 · 확대 그림 ② 번호를 누르면 확대가 그 부상으로 ③ 메모 더하기 · 고치기 · 지우기(지움 표시) · 지난 부상의 메모
   ④ 그림의 부위를 누르면 부상 기록 창이 그 부위 확대로 ⑤ 창에서 자리 고르기 · 저장(z) · 부위를 바꾸면 자리 비움 · «자리 모름» ⑥ A4 그림 ⑦ 세 폭 넘침 0.
   고치기 전 코드는 ①(그림 없음)에서 떨어진다. */
async function seedOpen(frame){
  await frame.evaluate(async()=>{await PSStorage.sharedReady();await scPrepare();load();await scoutStore.ready(true);
    const T='2026-09-15',set=(id,o)=>Object.assign(data.players.find(p=>p.id===id),o);
    data.meta.teamName='프로세스FC';
    data.meta.statusRuns={p1:[{s:'ok',from:'2026-09-02',to:T}],
      p2:[{s:'ok',from:'2026-03-01',to:'2026-03-13'},{s:'injury',from:'2026-03-14',to:'2026-03-27'},{s:'rehab',from:'2026-03-28',to:'2026-04-04'},{s:'ok',from:'2026-04-05',to:'2026-08-20'},
          {s:'injury',from:'2026-08-21',to:'2026-08-28'},{s:'ok',from:'2026-08-29',to:'2026-09-01'},{s:'injury',from:'2026-09-02',to:T}],
      p3:[{s:'rehab',from:'2026-09-09',to:T}],p4:[{s:'ok',from:'2026-09-02',to:T}],p5:[{s:'ok',from:'2026-09-02',to:T}]};
    data.meta.injuryInfo={p2:{'2026-03-14':{at:1,part:'햄스트링',side:'R',z:'가운데 바깥쪽',when:'train'},'2026-08-21':{at:1,part:'햄스트링',side:'R',z:'위 바깥쪽',when:'train'},
      '2026-09-02':{at:1,part:'무릎',side:'L',z:'안쪽',when:'match',n:'태클 받을 때 꺾임 <b>굵게</b>'}},p3:{'2026-09-09':{at:1,part:'발목',side:'R'}}};
    data.meta.injuryNotes={p2:{n1:{ep:'2026-09-02',d:'2026-09-10',t:'자전거 20분',by:'가상 코치',at:1},gone:{ep:'2026-09-02',d:'2026-09-11',del:true,at:2}}};
    set('p2',{status:'injury',statusUntil:'2026-09-24'});set('p3',{status:'rehab'});set('p4',{status:'ok'});set('p5',{status:'ok'});
    save();availRange=14;availDay=null;availMode='days';availInjPlayer=null;setView('avail');});
}
async function open(frame){
  for(let n=0;;n++){try{await seedOpen(frame);break;}catch(e){if(n>=2||!/garbage collected/.test(String(e&&e.message)))throw e;console.error('[injury-body-3386] retry open',n+1,e.message);await new Promise(r=>setTimeout(r,500));}}
  await frame.locator('#avDailyCard [data-av-st="p4"]').waitFor();
}
const look=frame=>frame.evaluate(()=>{const q=s=>[...document.querySelectorAll(s)],t=e=>e?e.textContent.replace(/\s+/g,' ').trim():'',root=document.getElementById('avInjReport'),box=document.querySelector('.ir-body'),zoom=document.querySelector('.ir-zoomcol .ib-zoom');
  const r=e=>{const b=e.getBoundingClientRect();return [Math.round(b.left),Math.round(b.top),Math.round(b.width),Math.round(b.height)];};
  return {figs:q('.ir-figs .ib-fig').map(s=>s.getAttribute('data-inj-view')+':'+Math.round(s.getBoundingClientRect().width)),
    badges:q('.ir-figs .ib-fig').map(s=>[...s.querySelectorAll('[data-ib-n]')].map(g=>g.getAttribute('data-ib-n')+(g.classList.contains('ib-bcur')?'c':'o')).join('')),
    zones:q('.ir-figs .ib-z').map(z=>z.getAttribute('class').replace('ib-z ib-z','')),tints:q('.ir-figs .ib-cur,.ir-figs .ib-old,.ir-figs .ib-re').map(e=>e.getAttribute('data-part')+e.getAttribute('data-side')+':'+e.getAttribute('class')),
    zh:t(document.querySelector('.ir-zh')),zoom:zoom?{part:zoom.getAttribute('data-ib-zoom'),view:zoom.getAttribute('data-ib-view'),cls:zoom.getAttribute('class'),on:[...zoom.querySelectorAll('.ib-zr.on')].map(z=>z.getAttribute('data-zone')),n:zoom.querySelectorAll('.ib-zr').length,box:r(zoom)}:null,
    counts:q('.ir-pc li').map(t),heads:q('.ir-ep .ir-ep-h').map(t),tl:q('.ir-ep').map(a=>[...a.querySelectorAll('.ir-tl li')].map(t)),sum:q('.ir-md summary').map(t),
    over:document.documentElement.scrollWidth-document.documentElement.clientWidth,inRoot:root.scrollWidth-root.clientWidth,body:box?r(box):null,rootBox:r(root),
    add:q('.ir-add').map(f=>[...f.querySelectorAll('input,button')].map(e=>Math.round(e.getBoundingClientRect().height))),xss:window.fixtureXss||(window.parent&&window.parent.fixtureXss)||0,raw:root.innerHTML.includes('<b>굵게</b>')};});
const notes=frame=>frame.evaluate(()=>JSON.parse(JSON.stringify((data.meta.injuryNotes||{}).p2||{})));
const info=frame=>frame.evaluate(()=>JSON.parse(JSON.stringify(data.meta.injuryInfo.p2['2026-09-02'])));
async function sheets(frame){return frame.evaluate(()=>{const o=irCanvases(tmOurs(),stAddDays(stYmd(),-13),stYmd());return {name:o.name,list:o.list.map(c=>{const g=c.getContext('2d'),d=g.getImageData(0,0,c.width,c.height).data;let ink=0,red=0,gray=0;for(let i=0;i<d.length;i+=4*97){if(d[i]<200||d[i+1]<200||d[i+2]<200)ink++;if(d[i]>170&&d[i+1]<100&&d[i+2]<100)red++;if(Math.abs(d[i]-126)<6&&Math.abs(d[i+1]-133)<6&&Math.abs(d[i+2]-143)<6)gray++;}return {w:c.width,h:c.height,ink,red,gray,url:c.toDataURL('image/png')};})};});}
let browser;const results=[];
try{
  browser=await pw[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PS_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}:{})});
  for(const width of [1280,768,393]){
    const context=await makeContext(browser,width),page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(String(e&&e.message||e)));
    await page.goto(base+'/fixture-attendance.html');
    const frame=await ready(page);page.setDefaultTimeout(20000);
    await frame.evaluate(async({seed,schedule,UID,WID})=>{
      await PSStorage.sharedReady();data=JSON.parse(JSON.stringify(seed));scoutStore.set('scout_tool_v1',data);await scoutStore.ready();
      await psSaveSharedAsync('process_coach_v1',JSON.stringify(schedule));await PSStorage.sharedVerified('process_coach_v1',JSON.stringify(schedule));
      const seal=localStorage.getItem('ps_cache_owner_v1');localStorage.setItem('ps_sync_meta',JSON.stringify({h:{},c:{},r:{process_coach_v1:{w:WID,u:UID,o:seal,present:true},cs_scout_targets_v1:{w:WID,u:UID,o:seal,present:false}}}));
    },{seed:fixture,schedule,UID,WID});
    await open(frame);
    await frame.locator('[data-av-mode="injury"]').click();await frame.locator('#avInjReport').waitFor();
    // 팀 한 장: 부위 칸에 자리
    assert.match(await frame.locator('.ir-now tbody tr').first().innerText(),/무릎[\s\S]*왼쪽 · 안쪽/,'팀 표의 부위 칸에 쪽 · 자리');
    // ① 개인 한 장 — 앞 · 뒤 그림 · 번호 · 자리 · 확대
    await frame.locator('.ir-now [data-ir-player="p2"]').click();await frame.locator('.ir-one .ir-body').waitFor();
    let a=await look(frame);
    assert.equal(a.figs.length,2);assert.deepEqual(a.figs.map(x=>x.split(':')[0]),['front','back']);
    assert.deepEqual(a.badges,['1c','1c2o3o'],'앞: 무릎 1 · 뒤: 무릎 1(안쪽은 뒤에서도 보인다) + 햄스트링 2 · 3');
    assert.equal(a.zones.filter(z=>z==='cur').length,2,'무릎 안쪽(앞 · 뒤)');assert.equal(a.zones.filter(z=>z==='old').length,2,'햄스트링 두 자리');
    assert.ok(a.tints.includes('무릎L:ib-cur')&&a.tints.includes('햄스트링R:ib-old')&&!a.tints.some(x=>/^무릎R|^햄스트링L/.test(x)),a.tints.join());
    assert.equal(a.zh,'1무릎 · 왼쪽 · 안쪽');assert.deepEqual([a.zoom.part,a.zoom.view,a.zoom.on.join()],['무릎','front','안쪽']);assert.equal(a.zoom.n,5,'앞 그림의 무릎 다섯 자리');
    assert.deepEqual(a.counts,['햄스트링 · 오른쪽2건','무릎 · 왼쪽1건']);
    assert.equal(a.heads.length,3);assert.match(a.heads[0],/^1무릎 · 왼쪽 · 안쪽진행 중/);assert.match(a.heads[1],/^2햄스트링 · 오른쪽 · 위 바깥쪽복귀햄스트링 · 오른쪽 2번째/);assert.match(a.heads[2],/^3햄스트링 · 오른쪽 · 가운데 바깥쪽복귀/);assert.ok(!/번째/.test(a.heads[2]),'첫 번째에는 꼬리표 없음');
    assert.deepEqual(a.tl[0],['9/2태클 받을 때 꺾임 <b>굵게</b>다칠 때 적은 메모','9/10자전거 20분가상 코치'],'메모 한 줄 — 지운 메모는 안 보인다');
    assert.deepEqual(a.sum,['메모 더하기','메모 더하기']);
    assert.equal(a.xss,0);assert.equal(a.raw,false,'메모는 글자로');
    assert.ok(a.over<=0&&a.inRoot<=1,'가로 넘침 '+a.over+' / '+a.inRoot+' @'+width);
    assert.ok(a.zoom.box[2]<=300&&a.zoom.box[0]>=a.body[0]&&a.zoom.box[0]+a.zoom.box[2]<=a.body[0]+a.body[2]+1,'확대 그림이 칸 안 '+a.zoom.box+' / '+a.body);
    assert.ok(a.add[0].every(h=>h>=36),'메모 칸 · 단추 높이 '+a.add[0]);
    await page.screenshot({path:path.join(out,engine+'-'+width+'-player.png')});
    // ② 번호 → 확대가 그 부상으로 · 기록의 번호 → 되돌아옴
    await frame.locator('.ir-figs svg[data-inj-view="back"] [data-ib-n="2"]').click();
    await frame.waitForFunction(()=>document.querySelector('.ir-zoomcol .ib-zoom')&&document.querySelector('.ir-zoomcol .ib-zoom').getAttribute('data-ib-zoom')==='햄스트링');
    a=await look(frame);assert.equal(a.zh,'2햄스트링 · 오른쪽 · 위 바깥쪽');assert.deepEqual([a.zoom.view,a.zoom.on.join()],['back','위 바깥쪽']);assert.match(a.zoom.cls,/ib-told/,'지난 부상은 회색');
    await frame.locator('.ir-ep [data-ir-focus="2026-09-02"]').click();
    await frame.waitForFunction(()=>document.querySelector('.ir-zoomcol .ib-zoom').getAttribute('data-ib-zoom')==='무릎');
    // ③ 메모 더하기 → 고치기 → 지우기
    const form=frame.locator('.ir-ep').first().locator('form.ir-add');
    assert.equal(await form.locator('.ir-add-d').inputValue(),'2026-09-15','날짜는 오늘');
    await form.locator('.ir-add-t').fill('조깅 10분 시작');await form.locator('button[type=submit]').click();
    await frame.waitForFunction(()=>document.querySelectorAll('.ir-ep')[0].querySelectorAll('.ir-tl li').length===3);
    a=await look(frame);assert.match(a.tl[0][2],/^9\/15조깅 10분 시작/);
    let n=await notes(frame);const added=Object.keys(n).filter(k=>k!=='n1'&&k!=='gone');assert.equal(added.length,1);assert.deepEqual([n[added[0]].ep,n[added[0]].d,n[added[0]].t],['2026-09-02','2026-09-15','조깅 10분 시작']);assert.ok(n[added[0]].at>0&&n[added[0]].by,'적은 사람 · 시각');
    await frame.locator('.ir-tl-b[data-ir-note="'+added[0]+'"]').click();
    const edit=frame.locator('form.ir-add[data-ir-edit="'+added[0]+'"]');await edit.waitFor();
    assert.equal(await edit.locator('.ir-add-t').inputValue(),'조깅 10분 시작');
    await edit.locator('.ir-add-t').fill('조깅 15분');await edit.locator('.ir-add-d').fill('2026-09-14');await edit.locator('button[type=submit]').click();
    await frame.waitForFunction(()=>/9\/14조깅15분/.test(document.querySelectorAll('.ir-ep')[0].querySelector('.ir-tl').textContent.replace(/\s+/g,'')));
    n=await notes(frame);assert.deepEqual([n[added[0]].d,n[added[0]].t,Object.keys(n).length],['2026-09-14','조깅 15분',3],'같은 메모를 고친다');
    await frame.locator('.ir-tl-b[data-ir-note="'+added[0]+'"]').click();await frame.locator('form.ir-add[data-ir-edit] [data-ir-del]').click();
    await frame.waitForFunction(()=>document.querySelectorAll('.ir-ep')[0].querySelectorAll('.ir-tl li').length===2);
    n=await notes(frame);assert.equal(n[added[0]].del,true);assert.equal(n[added[0]].t,undefined,'지운 메모는 글을 비운 지움 표시');assert.equal(n.n1.t,'자전거 20분','다른 메모 그대로');
    // 지난 부상의 메모
    const past=frame.locator('details.ir-md[data-ir-md="2026-08-21"]');await past.locator('summary').click();
    await past.locator('.ir-add-t').fill('재검 · 이상 없음');await past.locator('.ir-add-d').fill('2026-09-01');await past.locator('button[type=submit]').click();
    await frame.waitForFunction(()=>{const d=document.querySelector('details.ir-md[data-ir-md="2026-08-21"]');return d&&d.open&&d.querySelectorAll('.ir-tl li').length===1;});
    a=await look(frame);assert.equal(a.sum[0],'메모 1개 보기 · 더하기');assert.match(a.tl[1][0],/^9\/1재검 · 이상 없음/);
    if(width!==1280)await page.screenshot({path:path.join(out,engine+'-'+width+'-memo.png')});
    else{await frame.locator('.ir-ep').first().scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,engine+'-'+width+'-memo.png')});}
    // ④ 그림의 부위 → 부상 기록 창이 그 부위 확대로(닫으면 그대로)
    await frame.locator('.ir-figs svg[data-inj-view="front"] [data-part="발목"][data-side="R"]').click();await frame.locator('#stInjOv').waitFor();
    let s=await frame.evaluate(()=>{const ov=document.getElementById('stInjOv'),z=ov.querySelector('.ib-zoom');return {part:[...ov.querySelectorAll('.inj-c[data-f=part] [aria-pressed=true]')].map(b=>b.dataset.v),side:[...ov.querySelectorAll('.inj-c[data-f=side] [aria-pressed=true]')].map(b=>b.dataset.v),hidden:ov.querySelector('[data-inj-zg]').hidden,zoom:z&&z.getAttribute('data-ib-zoom'),view:z&&z.getAttribute('data-ib-view'),chips:[...ov.querySelectorAll('.inj-c[data-f=z] [data-z]')].map(b=>b.dataset.z+(b.getAttribute('aria-pressed')==='true'?'*':''))};});
    assert.deepEqual([s.part.join(),s.side.join(),s.hidden,s.zoom,s.view],['발목','R',false,'발목','front']);assert.deepEqual(s.chips,['바깥쪽','안쪽','앞','아킬레스건 (뒤)','*'],'자리 넷 + «자리 모름»(고른 것 없음)');
    await frame.locator('#stInjOv .ib-zoom [data-zone="바깥쪽"]').click();
    assert.equal(await frame.locator('#stInjOv .inj-c[data-f=z] [data-z="바깥쪽"][aria-pressed=true]').count(),1,'확대 그림을 누르면 칩이 따라온다');
    await frame.locator('#stInjOv .inj-c[data-f=z] [data-z="아킬레스건 (뒤)"]').click();
    assert.equal(await frame.locator('#stInjOv .ib-zoom').getAttribute('data-ib-view'),'back','뒤에만 있는 자리는 그림이 뒤로');
    const zc=await frame.evaluate(()=>{const ov=document.getElementById('stInjOv'),card=ov.querySelector('.inj-card'),z=ov.querySelector('.ib-zoom').getBoundingClientRect(),c=card.getBoundingClientRect();return {in:z.left>=c.left&&z.right<=c.right+1,over:card.scrollWidth-card.clientWidth,chip:Math.min(...[...ov.querySelectorAll('.inj-c[data-f=z] button')].map(b=>b.getBoundingClientRect().height)),part:Math.min(...[...ov.querySelectorAll('.inj-c[data-f=part] button')].map(b=>b.getBoundingClientRect().height))};});
    assert.ok(zc.in&&zc.over<=0&&zc.chip>=zc.part,'창 안 · 넘침 0 · 자리 칩은 부위 칩과 같은 높이 '+JSON.stringify(zc));
    await page.screenshot({path:path.join(out,engine+'-'+width+'-sheet.png')});
    await frame.locator('#stInjOv .ts-x').click();await frame.locator('#stInjOv').waitFor({state:'detached'});
    assert.deepEqual(await info(frame),{at:1,part:'무릎',side:'L',z:'안쪽',when:'match',n:'태클 받을 때 꺾임 <b>굵게</b>'},'닫으면 기록 그대로');
    // ⑤ «고치기» → 자리 바꿔 저장 · 부위를 바꾸면 자리 비움 · «자리 모름»
    await frame.locator('.ir-ep').first().locator('[data-inj-edit]').click();await frame.locator('#stInjOv').waitFor();
    assert.equal(await frame.locator('#stInjOv .inj-c[data-f=z] [data-z="안쪽"][aria-pressed=true]').count(),1,'적어 둔 자리가 고른 채');
    assert.equal(await frame.locator('#stInjOv .ib-zoom .ib-zr.on').count(),1);
    await frame.locator('#stInjOv .inj-c[data-f=z] [data-z="바깥쪽"]').click();await frame.locator('#stInjOv [data-inj-ok]').click();await frame.locator('#stInjOv').waitFor({state:'detached'});
    let i=await info(frame);assert.deepEqual([i.part,i.side,i.z,i.when,i.n],['무릎','L','바깥쪽','match','태클 받을 때 꺾임 <b>굵게</b>']);
    a=await look(frame);assert.equal(a.zh,'1무릎 · 왼쪽 · 바깥쪽');assert.deepEqual(a.zoom.on,['바깥쪽']);
    await frame.locator('.ir-ep').first().locator('[data-inj-edit]').click();await frame.locator('#stInjOv').waitFor();
    await frame.locator('#stInjOv .inj-c[data-f=part] [data-v="정강이"]').click();
    assert.equal(await frame.locator('#stInjOv .inj-c[data-f=z] [data-z=""][aria-pressed=true]').count(),1,'부위를 바꾸면 자리는 비운다');
    assert.equal(await frame.locator('#stInjOv .ib-zoom').getAttribute('data-ib-zoom'),'정강이');
    await frame.locator('#stInjOv .inj-c[data-f=part] [data-v="기타"]').click();
    assert.equal(await frame.locator('#stInjOv [data-inj-zg]').isHidden(),true,'자리 없는 부위는 묶음을 접는다');
    await frame.locator('#stInjOv .inj-c[data-f=part] [data-v="무릎"]').click();await frame.locator('#stInjOv [data-inj-ok]').click();await frame.locator('#stInjOv').waitFor({state:'detached'});
    i=await info(frame);assert.deepEqual([i.part,i.side,'z' in i],['무릎','L',false],'«자리 모름» — 부위만');
    a=await look(frame);assert.equal(a.zh,'1무릎 · 왼쪽');assert.equal(a.zoom.n,0,'자리 없는 기록은 부위만 칠한 확대');assert.ok(a.over<=0,'넘침 @'+width);
    // ⑥ A4 그림 — 그림 · 메모가 실린다
    const sh=await sheets(frame);assert.ok(sh.list.length>=1);assert.deepEqual([sh.list[0].w,sh.list[0].h],[2480,3508]);assert.ok(sh.list[0].ink>400&&sh.list[0].red>0&&sh.list[0].gray>0,'ink '+sh.list[0].ink+' red '+sh.list[0].red+' gray '+sh.list[0].gray);assert.match(sh.name,/^가상 부상/);
    if(width===1280)sh.list.forEach((c,k)=>fs.writeFileSync(path.join(out,engine+'-a4-player-'+(k+1)+'.png'),Buffer.from(c.url.split(',')[1],'base64')));
    // ⑦ 편집 권한이 없는 사람 — 그림은 보이고 누르는 것 · 메모 칸은 없다
    const ro=await frame.evaluate(()=>{const p=data.players.find(x=>x.id==='p2'),h=irPlayerHTML(p,false),d=document.createElement('div');d.innerHTML=h;return {figs:d.querySelectorAll('.ib-fig').length,btn:d.querySelectorAll('.ib-fig [role=button]').length,form:d.querySelectorAll('.ir-add,.ir-tl-b,[data-inj-edit]').length,tl:d.querySelectorAll('.ir-tl li').length};});
    assert.deepEqual([ro.figs,ro.btn,ro.form],[2,0,0]);assert.ok(ro.tl>=2);
    assert.deepEqual(errors,[],'page errors');
    results.push({engine,width,passed:true});console.log(JSON.stringify(results[results.length-1]));
    await context.close();
  }
}catch(e){console.error(e);process.exitCode=1;}finally{if(browser)await browser.close();server.close();}
