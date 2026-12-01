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
const out=process.env.PS_TEST_OUTPUT||path.join(root,'test-results/injury-body-unset-3392'),engine=process.env.PS_BROWSER_ENGINE||'chromium';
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
/* 3.392 — 부위를 적은 부상이 없는 선수의 개인 한 장(사용자 12/1 실사용 화면 사진 «여기에도 부위가 보이게 해줘야지»).
   3.386 은 부위 있는 부상이 하나도 없으면 몸 그림 카드를 통째로 뺐다 — «부위 미정» 선수는 그림을 볼 길도, 그림을 눌러 적을 길도 없었다.
   ① 부위 미정 하나뿐인 선수: 그림 둘 · 표식 없음 · «1 부위 미정» · 누르라는 한 줄 · «부위 미정 1건» ② 그림을 누르면 그 부상의 기록 창이 그 부위로 → 저장하면 그 부상에 적히고 그림에 번호
   ③ 지난 부상엔 부위가 있고 지금 부상이 부위 미정인 선수: 지금 부상이 먼저 잡히고 그림을 누르면 지금 부상에 적힌다(지난 기록 그대로)
   ④ 보기만 하는 사람: 그림은 보이고 누르는 표시 · 누르라는 글은 없다 · 섞인 선수는 예전처럼 부위 있는 부상의 확대 ⑤ A4 는 예전 그대로(부위 미정뿐이면 그림 줄 없음) ⑥ 세 폭 넘침 0.
   고치기 전 코드는 ①(.ir-body 없음)에서 떨어진다. */
async function seedOpen(frame){
  await frame.evaluate(async()=>{await PSStorage.sharedReady();await scPrepare();load();await scoutStore.ready(true);
    const T='2026-09-15',set=(id,o)=>Object.assign(data.players.find(p=>p.id===id),o);
    data.meta.teamName='프로세스FC';
    data.meta.statusRuns={p1:[{s:'ok',from:'2026-09-02',to:T}],
      p2:[{s:'ok',from:'2026-08-01',to:'2026-09-01'},{s:'injury',from:'2026-09-02',to:T}],
      p3:[{s:'ok',from:'2026-03-01',to:'2026-03-13'},{s:'injury',from:'2026-03-14',to:'2026-03-27'},{s:'ok',from:'2026-03-28',to:'2026-09-08'},{s:'rehab',from:'2026-09-09',to:T}],
      p4:[{s:'ok',from:'2026-09-02',to:T}],p5:[{s:'ok',from:'2026-09-02',to:T}]};
    data.meta.injuryInfo={p3:{'2026-03-14':{at:1,part:'햄스트링',side:'R',z:'가운데 바깥쪽',when:'train'}}};
    data.meta.injuryNotes={};
    set('p2',{status:'injury'});set('p3',{status:'rehab'});set('p4',{status:'ok'});set('p5',{status:'ok'});
    save();availRange=14;availDay=null;availMode='days';availInjPlayer=null;setView('avail');});
}
async function open(frame){
  for(let n=0;;n++){try{await seedOpen(frame);break;}catch(e){if(n>=2||!/garbage collected/.test(String(e&&e.message)))throw e;console.error('[injury-body-unset-3392] retry open',n+1,e.message);await new Promise(r=>setTimeout(r,500));}}
  await frame.locator('#avDailyCard [data-av-st="p4"]').waitFor();
}
const look=frame=>frame.evaluate(()=>{const q=s=>[...document.querySelectorAll(s)],t=e=>e?e.textContent.replace(/\s+/g,' ').trim():'',root=document.getElementById('avInjReport'),box=document.querySelector('.ir-body'),zoom=document.querySelector('.ir-zoomcol .ib-zoom'),ask=document.querySelector('.ir-zoomcol .ir-ask');
  const r=e=>{const b=e.getBoundingClientRect();return [Math.round(b.left),Math.round(b.top),Math.round(b.width),Math.round(b.height)];};
  return {body:box?r(box):null,from:box?box.dataset.from:null,figs:q('.ir-figs .ib-fig').map(s=>s.getAttribute('data-inj-view')+':'+Math.round(s.getBoundingClientRect().width)),
    badges:q('.ir-figs [data-ib-n]').map(g=>g.getAttribute('data-ib-n')),btns:q('.ir-figs .ib-fig [role=button]').length,
    sec:t(document.querySelector('.ir-bsec')),lg:q('.ir-bsec .ir-lg').length,zh:t(document.querySelector('.ir-zh')),ask:ask?{t:t(ask),box:r(ask),size:parseFloat(getComputedStyle(ask).fontSize)}:null,
    small:q('.ir-zoomcol small').map(t),zoom:zoom?zoom.getAttribute('data-ib-zoom'):null,counts:q('.ir-pc li').map(t),hint:q('.ir-binfo .ir-hint').length,heads:q('.ir-ep .ir-ep-h').map(t),
    over:document.documentElement.scrollWidth-document.documentElement.clientWidth,inRoot:root.scrollWidth-root.clientWidth};});
const info=(frame,pid)=>frame.evaluate(pid=>JSON.parse(JSON.stringify((data.meta.injuryInfo||{})[pid]||{})),pid);
const sheet=frame=>frame.evaluate(()=>{const ov=document.getElementById('stInjOv'),z=ov.querySelector('.ib-zoom');return {sub:ov.querySelector('.ts-hd small').textContent,part:[...ov.querySelectorAll('.inj-c[data-f=part] [aria-pressed=true]')].map(b=>b.dataset.v).join(),side:[...ov.querySelectorAll('.inj-c[data-f=side] [aria-pressed=true]')].map(b=>b.dataset.v).join(),zoom:z&&z.getAttribute('data-ib-zoom')};});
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
    // ① 부위 미정 하나뿐인 선수 — 그림이 나온다
    await frame.locator('.ir-now [data-ir-player="p2"]').click();await frame.locator('.ir-one .ir-ep').waitFor();
    assert.equal(await frame.locator('.ir-one .ir-body').count(),1,'부위 미정뿐인 선수에게도 몸 그림 카드 @'+width);
    let a=await look(frame);
    assert.deepEqual(a.figs.map(x=>x.split(':')[0]),['front','back']);assert.ok(a.figs.every(x=>+x.split(':')[1]>=120),'그림 폭 '+a.figs);
    assert.deepEqual(a.badges,[],'표식 없음');assert.ok(a.btns>20,'부위마다 누르는 자리 '+a.btns);
    assert.match(a.sec,/^몸 그림부상 1건 · 부위 미정$/);assert.equal(a.lg,0,'풀이 줄은 표식이 있을 때만');
    assert.equal(a.zh,'1부위 미정');assert.equal(a.from,'2026-09-02');assert.equal(a.zoom,null);
    assert.equal(a.ask.t,'그림에서 다친 곳을 누르면 부위를 적는 창이 열립니다.');assert.ok(a.ask.size>=14,'누르라는 글 크기 '+a.ask.size);
    assert.ok(a.ask.box[0]>=a.body[0]&&a.ask.box[0]+a.ask.box[2]<=a.body[0]+a.body[2]+1,'글이 카드 안 '+a.ask.box+' / '+a.body);
    assert.deepEqual(a.small,[],'같은 말을 두 번 하지 않는다');assert.equal(a.hint,0);
    assert.deepEqual(a.counts,[],'부위가 하나도 없으면 건수 칸은 두지 않는다(같은 말)');assert.match(a.heads[0],/^1부위 미정진행 중부위 적기$/);
    assert.ok(a.over<=0&&a.inRoot<=1,'가로 넘침 '+a.over+' / '+a.inRoot+' @'+width);
    const seen={figs:a.figs,card:a.body,ask:a.ask.box};
    if(width>600){const fr=await (await frame.frameElement()).boundingBox(),kn=await frame.locator('.ir-figs svg[data-inj-view="front"] [data-part="무릎"][data-side="L"]').boundingBox();
      await page.mouse.move(kn.x+kn.width/2,kn.y+kn.height/2);
      const hov=await frame.evaluate(()=>getComputedStyle(document.querySelector('.ir-figs svg[data-inj-view="front"] [data-part="무릎"][data-side="L"]')).fill);
      assert.equal(hov,'rgb(203, 217, 246)','마우스를 올린 부위는 옅은 파랑 '+hov+' '+JSON.stringify(fr));await page.mouse.move(2,2);}
    await page.screenshot({path:path.join(out,engine+'-'+width+'-unset.png')});
    // ② 그림을 누르면 그 부상의 기록 창이 그 부위로 → 저장
    await frame.locator('.ir-figs svg[data-inj-view="front"] [data-part="무릎"][data-side="L"]').click();await frame.locator('#stInjOv').waitFor();
    let s=await sheet(frame);assert.match(s.sub,/^부상 기록 · 9\/2부터/);assert.deepEqual([s.part,s.side,s.zoom],['무릎','L','무릎']);
    await frame.locator('#stInjOv .inj-c[data-f=z] [data-z="안쪽"]').click();await frame.locator('#stInjOv [data-inj-ok]').click();await frame.locator('#stInjOv').waitFor({state:'detached'});
    let i=(await info(frame,'p2'))['2026-09-02'];assert.deepEqual([i.part,i.side,i.z],['무릎','L','안쪽'],'그 부상에 적힌다');
    await frame.waitForFunction(()=>document.querySelector('.ir-zoomcol .ib-zoom'));
    a=await look(frame);assert.equal(a.zh,'1무릎 · 왼쪽 · 안쪽');assert.ok(a.badges.includes('1'));assert.equal(a.ask,null);assert.deepEqual(a.counts,['무릎 · 왼쪽1건']);assert.equal(a.hint,1);assert.equal(a.lg,1);assert.match(a.sec,/숫자는 아래 기록 번호/);
    // ③ 지난 부상엔 부위 · 지금 부상은 부위 미정 — 지금 부상이 먼저 잡힌다
    await frame.locator('[data-ir-player=""]').first().click();await frame.locator('.ir-now [data-ir-player="p3"]').click();await frame.locator('.ir-one .ir-body').waitFor();
    a=await look(frame);
    assert.equal(a.zh,'1부위 미정','지금 부상(부위 미정)이 먼저');assert.equal(a.from,'2026-09-09');assert.ok(a.ask&&!a.zoom);assert.deepEqual(a.badges,['2'],'지난 부상의 번호는 그림에');
    assert.deepEqual(a.counts,['햄스트링 · 오른쪽1건','부위 미정1건']);assert.match(a.sec,/부상 2건 · 숫자는 아래 기록 번호/);assert.equal(a.lg,1);assert.ok(!/지금/.test(a.sec),'그림에 지금 부상의 표식이 없으면 «지금» 풀이도 없다 '+a.sec);
    assert.ok(a.over<=0&&a.inRoot<=1,'가로 넘침 '+a.over+' / '+a.inRoot+' @'+width);
    if(width!==768)await page.screenshot({path:path.join(out,engine+'-'+width+'-mixed.png')});
    await frame.locator('.ir-figs svg[data-inj-view="front"] [data-part="발목"][data-side="R"]').click();await frame.locator('#stInjOv').waitFor();
    s=await sheet(frame);assert.match(s.sub,/^부상 기록 · 9\/9부터/,'지금 부상의 창 '+s.sub);assert.deepEqual([s.part,s.side],['발목','R']);
    await frame.locator('#stInjOv [data-inj-ok]').click();await frame.locator('#stInjOv').waitFor({state:'detached'});
    i=await info(frame,'p3');assert.deepEqual([i['2026-09-09'].part,i['2026-09-09'].side],['발목','R']);assert.deepEqual(i['2026-03-14'],{at:1,part:'햄스트링',side:'R',z:'가운데 바깥쪽',when:'train'},'지난 기록 그대로');
    await frame.waitForFunction(()=>document.querySelector('.ir-zoomcol .ib-zoom'));
    a=await look(frame);assert.equal(a.zh,'1발목 · 오른쪽');assert.deepEqual([...new Set(a.badges)].sort(),['1','2'],'발목은 앞 · 뒤 그림 둘 다에 번호');assert.match(a.sec,/지금/);
    // 지난 부상을 고르면 예전처럼 그 부상의 확대
    await frame.locator('.ir-ep [data-ir-focus="2026-03-14"]').click();await frame.waitForFunction(()=>{const z=document.querySelector('.ir-zoomcol .ib-zoom');return z&&z.getAttribute('data-ib-zoom')==='햄스트링';});
    // ④ 보기만 하는 사람
    const ro=await frame.evaluate(()=>{const mk=(id,strip)=>{const src=data.players.find(x=>x.id===id),keep=JSON.stringify(data.meta.injuryInfo),f=availInjFocus;availInjFocus='';if(strip)strip();const d=document.createElement('div');d.innerHTML=irPlayerHTML(src,false);data.meta.injuryInfo=JSON.parse(keep);availInjFocus=f;
        return {figs:d.querySelectorAll('.ib-fig').length,btn:d.querySelectorAll('.ib-fig [role=button]').length,ask:d.querySelectorAll('.ir-ask').length,small:[...d.querySelectorAll('.ir-zoomcol small')].map(e=>e.textContent),zh:(d.querySelector('.ir-zh')||{}).textContent||'',zoom:(d.querySelector('.ir-zoomcol .ib-zoom')||{getAttribute:()=>null}).getAttribute('data-ib-zoom'),edit:d.querySelectorAll('[data-inj-edit],.ir-add').length};};
      return {none:mk('p2',()=>{delete data.meta.injuryInfo.p2;}),mixed:mk('p3',()=>{delete data.meta.injuryInfo.p3['2026-09-09'];})};});
    assert.deepEqual([ro.none.figs,ro.none.btn,ro.none.ask,ro.none.edit],[2,0,0,0],'보기 전용 — 그림은 보이고 누르는 것은 없다');assert.deepEqual(ro.none.small,['부위를 적으면 확대 그림이 나옵니다.']);
    assert.deepEqual([ro.mixed.figs,ro.mixed.btn,ro.mixed.ask,ro.mixed.zoom],[2,0,0,'햄스트링'],'보기 전용 · 섞인 선수는 부위 있는 부상의 확대');assert.match(ro.mixed.zh,/^2햄스트링/);
    // ⑤ A4 — 부위 미정뿐인 선수는 그림 줄 없이 예전 그대로 한 장
    const a4=await frame.evaluate(()=>{const keep=JSON.stringify(data.meta.injuryInfo),was=availInjPlayer;delete data.meta.injuryInfo.p2;availInjPlayer='p2';let o,err='';try{o=irCanvases(tmOurs(),stAddDays(stYmd(),-13),stYmd());}catch(e){err=String(e&&e.message||e);}data.meta.injuryInfo=JSON.parse(keep);availInjPlayer=was;
      const figs=PSInjuryReport.playerPages(irPlayerModel(data.players.find(x=>x.id==='p4')),()=>10).length;return {err,n:o?o.list.length:0,w:o?o.list[0].width:0,figs};});
    assert.deepEqual([a4.err,a4.n,a4.w],['',1,2480]);
    assert.deepEqual(errors,[],'page errors');
    results.push({engine,width,passed:true,...seen});console.log(JSON.stringify(results[results.length-1]));
    await context.close();
  }
}catch(e){console.error(e);process.exitCode=1;}finally{if(browser)await browser.close();server.close();}
