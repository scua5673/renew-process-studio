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
const out=process.env.PS_TEST_OUTPUT||path.join(root,'test-results/availability'),engine=process.env.PS_BROWSER_ENGINE||'chromium';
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
async function makeContext(browser,width,uid=UID,wid=WID){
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
  },{UID:uid,WID:wid,readiness});
  return context;
}
async function ready(page){const frame=page.frame({url:/studio\/scout\.html/});await frame.waitForFunction(()=>typeof renderAvail==='function'&&window.PSParticipation&&window.PSPerms&&typeof scoutBootPending!=='undefined'&&!scoutBootPending);return frame;}
async function flush(frame){await frame.evaluate(async()=>{await scoutStore.ready();if(window.PSStorage)await PSStorage.sharedReady();});}
async function resolved(frame,pid,day){return frame.evaluate(({pid,day})=>{const p=data.players.find(x=>x.id===pid);return PSParticipation.resolve(data.meta,pid,day,avDayKind(new Date(day+'T00:00:00'),plGrpOf(p)),p.status,stYmd());},{pid,day});}
async function choose(frame,pid,state,note,screenshot){
  await frame.locator('[data-av-st="'+pid+'"]').click();await frame.locator('.av-pick [data-k="'+state+'"]').click();
  if(note!==undefined)await frame.locator('.av-pick [data-av-note]').fill(note);
  if(screenshot)await frame.page().screenshot({path:screenshot});
  await frame.locator('.av-pick [data-av-save]').click();await frame.locator('.av-pick').waitFor({state:'hidden'});await flush(frame);
}
async function metric(frame,pid,name){const row=frame.locator('[data-av-player-total="'+pid+'"]').locator('xpath=ancestor::tr');return Number((await row.locator('[data-av-stat="'+name+'"]').innerText()).replace(/[^\d.-]/g,''));}
let browser;const results=[];
try{
  browser=await pw[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PS_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}:{})});
  await (await import('./availability-team.mjs')).teamCheck({makeContext,browser,base,ready,fixture,choose,flush,WID,TODAY});
  for(const width of [1280,393]){
    const context=await makeContext(browser,width),page=await context.newPage(),errors=[];page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/fixture-attendance.html');let frame=await ready(page);
    await frame.evaluate(async({fixture,schedule,UID,WID})=>{
      await PSStorage.sharedReady();data=JSON.parse(JSON.stringify(fixture));scoutStore.set('scout_tool_v1',data);await scoutStore.ready();
      await psSaveSharedAsync('process_coach_v1',JSON.stringify(schedule));await PSStorage.sharedVerified('process_coach_v1',JSON.stringify(schedule));
      const seal=localStorage.getItem('ps_cache_owner_v1');localStorage.setItem('ps_sync_meta',JSON.stringify({h:{},c:{},r:{process_coach_v1:{w:WID,u:UID,o:seal,present:true},cs_scout_targets_v1:{w:WID,u:UID,o:seal,present:false}}}));
      await scPrepare();load();await scoutStore.ready(true);availRange=14;availDay=null;setView('avail');
    },{fixture,schedule,UID,WID});
    await frame.locator('[data-av-date="2026-09-11"]').waitFor();assert.equal(await frame.locator('.av-stale').count(),0);
    // 3.140 — «확인 중»일 때 그린 «조회만 가능»은 풀리면 저절로 다시 그린다(사용자 «가용인원 수정이 안돼»). 정리할 후보가 없는 정리 표시는 내린다
    const ro='#availRoot .av-readonly',editable='#avDailyCard [data-av-st]:not([disabled])';
    assert.equal(await frame.locator(ro).count(),0);
    await frame.evaluate(()=>{scMainMigrationPending=true;renderAvail();});
    assert.equal(await frame.locator(ro).getAttribute('data-why'),'migrate');assert.match(await frame.locator(ro).innerText(),/확인하는 중/);
    assert.equal(await frame.locator(editable).count(),0);
    await frame.locator(ro).waitFor({state:'detached'});
    assert.equal(await frame.evaluate(()=>scMainMigrationPending),false);assert.equal(await frame.locator(editable).count(),5);
    await frame.evaluate(()=>{window.fixtureUnlocked=parent.PSSync.dataUnlocked;parent.PSSync.dataUnlocked=()=>false;renderAvail();});
    assert.equal(await frame.locator(ro).getAttribute('data-why'),'locked');
    await page.waitForTimeout(1800);assert.equal(await frame.locator(ro).count(),1,'계정 확인이 닫혀 있는 동안은 그대로');
    await frame.evaluate(()=>{parent.PSSync.dataUnlocked=fixtureUnlocked;});
    await frame.locator(ro).waitFor({state:'detached'});assert.equal(await frame.locator(editable).count(),5);
    await frame.evaluate(()=>{window.fixtureCanEdit=PSPerms.canEdit;PSPerms.canEdit=()=>false;renderAvail();});
    assert.equal(await frame.locator(ro).getAttribute('data-why'),'perm');assert.match(await frame.locator(ro).innerText(),/권한/);
    await frame.evaluate(()=>{PSPerms.canEdit=fixtureCanEdit;renderAvail();});assert.equal(await frame.locator(ro).count(),0);
    const perf=await frame.evaluate(()=>{
      const api=PSSchedule,old=api.readFor;let reads=0;api.readFor=function(...args){reads++;return old.apply(this,args);};
      try{availRange=90;const start=performance.now();renderAvail();return {reads,duration:performance.now()-start};}
      finally{api.readFor=old;availRange=14;renderAvail();}
    });assert.ok(perf.reads<=3,'a render reads common/A/B schedules at most once: '+JSON.stringify(perf));
    const initialRuns=await frame.evaluate(()=>JSON.stringify(data.meta.statusRuns.p2));
    await page.screenshot({path:path.join(out,width+'-days.png')});
    // 2.939 — 폰은 «운동» / «참여 못 함» 두 덩어리(조별) · 3.308 — 표: 데스크톱은 표 하나에 쉼 줄(tr.av-pl.rest)이 제 학년 아래, 폰은 조마다 표
    const split=await frame.evaluate(()=>{const ok=document.querySelector('#avDailyCard .av-split-ok'),rest=document.querySelector('#avDailyCard .av-split-rest');
      const ids=el=>el?[...el.querySelectorAll('[data-av-st]')].map(b=>b.dataset.avSt).sort():null;
      return {ok:ids(ok),rest:ids(rest),okHead:ok&&ok.querySelector('.av-sec-h').textContent.replace(/\s+/g,' ').trim(),restHead:rest&&rest.querySelector('.rh').textContent.replace(/\s+/g,' ').trim(),
        restRows:document.querySelectorAll('#avDailyCard tr.av-pl.rest').length,tables:document.querySelectorAll('#avDailyCard table.av-day-table').length,chips:document.querySelectorAll('#avDailyCard [data-av-grp]').length,buttons:document.querySelectorAll('#avDailyCard [data-av-st]').length};});
    if(width<600)assert.deepEqual(split,{ok:['p1','p4','p5'],rest:['p2','p3'],okHead:'운동 3명',restHead:'참여 못 함 2명',restRows:2,tables:4,chips:5,buttons:5},'phone separates training and absent players — a table per group');
    else assert.deepEqual(split,{ok:null,rest:null,okHead:null,restHead:null,restRows:2,tables:1,chips:5,buttons:5},'desktop: one table, rest rows tinted in place');
    // 2.940 — «오늘» 가용인원 카드도 폰은 두 덩어리(색 타일 없음) · 2.979 — 데스크톱은 조 상자 + 막대 하나(색 타일 다섯은 걷었다)
    const ck=await frame.evaluate(()=>{setView('home');try{renderCkHome();}catch(_){}
      const card=document.querySelector('#ckHome .avail-pn'),t=el=>el?el.textContent.replace(/\s+/g,' ').trim():null;
      const ok=card&&card.querySelector('.ck-split-ok'),out=card&&card.querySelector('.ck-split-out');
      const r={ok:t(ok&&ok.querySelector('.ck-sec-h')),out:t(out&&out.querySelector('.ck-sec-h')),okGroups:ok?[...ok.querySelectorAll('.okg-h')].map(h=>[...h.children].map(t).join(' ')):null,outText:out?out.innerText.replace(/\s+/g,' '):null,tiles:card?card.querySelectorAll('.avail.g5').length:-1,bars:card?card.querySelectorAll('.ck-avbar').length:-1};
      setView('avail');return r;});
    if(width<600){assert.equal(ck.ok,'운동 3명','cockpit phone: training block');assert.equal(ck.out,'참여 못 함 2명','cockpit phone: absent block');
      assert.deepEqual(ck.okGroups,['A팀 필드 1 · GK 1','B팀 1명'],'cockpit phone: training groups keep the field/GK split');
      assert.match(ck.outText,/A팀 1명.*부상 1.*B팀 1명.*재활 1/,'cockpit phone: absent groups with status');assert.equal(ck.tiles,0,'cockpit phone: no colour tiles');assert.equal(ck.bars,0,'cockpit phone: no bar either — the two blocks already count');}
    else assert.deepEqual({ok:ck.ok,out:ck.out,tiles:ck.tiles,bars:ck.bars},{ok:null,out:null,tiles:0,bars:2},'cockpit desktop keeps the per-group boxes — one bar per group instead of five colour tiles (2.979)');
    await frame.locator('[data-av-date="2026-09-11"]').waitFor();
    // At noon the morning remains available, separately editable, and never
    // starts a continuous injury or changes the afternoon session.
    const slot=label=>frame.locator('[data-av-slot-pick="'+label+'"]').click();
    const playerState=()=>frame.locator('#avDailyCard [data-av-st=p1]').innerText();
    const preset=async()=>JSON.parse(await frame.locator('[data-av-new]').getAttribute('data-av-roster'));
    const tomorrow=()=>frame.locator('[data-av-date="2026-09-16"]').click();
    await tomorrow();await slot('오전');
    await choose(frame,'p1','out','planned');
    assert.match(await playerState(),/불참/);
    const head=await frame.locator('[data-plan-summary]').innerText();
    assert.match(head,/2026-09-16 · 오전 · 훈련 가능 예상 2 \/ 5명/);
    assert.doesNotMatch(head,/가상|planned/);
    await frame.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async s=>window.copiedSummary=s}});});
    await frame.locator('[data-plan-copy]').click();
    assert.equal(await frame.evaluate(()=>window.copiedSummary),head);
    // Model delivery of the persisted team document to isolated coach profiles.
    const savedTeam=await frame.evaluate(()=>JSON.parse(localStorage.getItem('scout_tool_v1')));
    for(const same of [true,false]){
      const other=await makeContext(browser,width,'fixture-second-coach',same?WID:'fixture-other-team');
      const tab=await other.newPage();await tab.goto(base+'/fixture-attendance.html');
      const peer=await ready(tab);
      await peer.evaluate(async doc=>{
        await PSStorage.sharedReady();data=doc;scoutStore.set('scout_tool_v1',doc);await scoutStore.ready(true);
        await scPrepare();load();setView('avail');
      },same?savedTeam:fixture);
      await peer.locator('[data-av-date="2026-09-16"]').click();
      await peer.locator('[data-av-slot-pick="오전"]').click();
      assert.match(await peer.locator('#avDailyCard [data-av-st=p1]').innerText(),same?/불참/:/가능/);
      await other.close();
    }
    await slot('오후');assert.match(await playerState(),/가능/);
    await frame.locator('[data-av-day="1"]').click();
    await slot('오전');assert.match(await playerState(),/가능/);
    await page.reload();frame=await ready(page);
    await frame.evaluate(()=>{availRange=14;setView('avail');});
    await tomorrow();await slot('오전');assert.match(await playerState(),/불참/);
    assert.equal(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    await frame.locator('[data-av-day="0"]').click();
    assert.match(await playerState(),/가능/);
    await slot('오전');await choose(frame,'p1','injury','오전 발목 통증');
    assert.match(await playerState(),/✓.*부상/);assert.equal(await frame.locator('#stInjOv').count(),0);
    assert.deepEqual(await preset(),{gk:0,field:2,rehab:1,out:2,availSlot:'오전'});
    assert.equal(await frame.locator('.av-gsum tfoot td.inj').innerText(),'2');
    await slot('오후');assert.match(await playerState(),/가능/);
    assert.deepEqual(await preset(),{gk:1,field:2,rehab:1,out:1,availSlot:'오후'});
    await choose(frame,'p1','ok','오후 정상 참여');
    await slot('오전');assert.match(await playerState(),/부상/);
    assert.equal(await frame.locator('tr[data-av-pid=p1] .av-player-note').innerText(),'오전 발목 통증');
    assert.equal((await resolved(frame,'p1',TODAY)).s,'ok');
    await page.screenshot({path:path.join(out,width+'-am-availability.png')});
    await frame.locator('[data-av-day="-1"]').click();
    assert.equal(await frame.locator('[data-av-slot-pick="오전"]').getAttribute('aria-pressed'),'true');
    await choose(frame,'p1','rest','전날 오전만 휴식');await slot('');
    const dateButton=frame.locator('[data-av-date="2026-09-11"]');await dateButton.focus();await dateButton.press('Enter');await frame.locator('#avDailyCard').waitFor();
    assert.match(await frame.locator('#avDailyCard').innerText(),/9월\s*11일|9\/11/);
    const untouched=await frame.evaluate(()=>localStorage.getItem('scout_tool_v1'));
    await frame.locator('[data-av-st=p2]').click();await frame.locator('.av-pick [data-k=rest]').click();await frame.locator('.av-pick [data-av-note]').fill('닫으면 저장되지 않는 초안');
    await frame.locator('.av-pick [data-av-cancel]').first().click();assert.equal(await frame.evaluate(()=>localStorage.getItem('scout_tool_v1')),untouched);
    const note='합성 과거 정정 메모 <img src=x onerror="window.fixtureXss=2">';await choose(frame,'p2','ok',note,path.join(out,width+'-past-date-editor.png'));
    assert.equal((await resolved(frame,'p2','2026-09-11')).s,'ok');assert.equal((await resolved(frame,'p2','2026-09-11')).note,note);
    for(const day of ['2026-09-10','2026-09-12',TODAY])assert.equal((await resolved(frame,'p2',day)).s,'injury');
    assert.equal(await frame.evaluate(()=>data.players.find(p=>p.id==='p2').status),'injury');assert.equal(await frame.evaluate(()=>JSON.stringify(data.meta.statusRuns.p2)),initialRuns,'A past correction does not rewrite the current injury run');
    await frame.locator('[data-av-mode=players]').click();await frame.locator('[data-av-player-total=p1]').waitFor();
    for(const [pid,name,expected] of /* 2.943 — 칸은 일정일만 센다(부상·재활도 빠진 일정일). 한 줄을 더하면 그 선수의 일정일 */[['p1','training',2],['p1','match',1],['p1','pct',100],['p2','training',1],['p2','injury',2],['p2','pct',33],['p3','rehab',2],['p4','training',2],['p4','match',0],['p5','training',2]])assert.equal(await metric(frame,pid,name),expected,pid+' '+name);
    assert.equal(await frame.locator('#availRoot img[onerror],#availRoot script').count(),0);assert.equal(await frame.evaluate(()=>fixtureXss),0);
    await page.screenshot({path:path.join(out,width+'-player-totals.png')});
    if(width<600){
      for(const metric of ['training','match','rest','out','rehab','injury','pct']){
        const bounds=await frame.locator('[data-av-player-total=p1]').locator('xpath=ancestor::tr').locator('[data-av-stat="'+metric+'"]').boundingBox();
        assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=width,metric+' must be visible without horizontal scrolling');
      }
    }
    await frame.locator('[data-av-player-total=p2]').click();await frame.locator('#avPlayerHistory').waitFor();assert.ok((await frame.locator('#avPlayerHistory').innerText()).includes(note));
    await frame.waitForFunction(()=>document.getElementById('avPlayerHistory').getBoundingClientRect().top<=100);
    await page.screenshot({path:path.join(out,width+'-player-history.png')});
    await page.reload();frame=await ready(page);await frame.evaluate(()=>{availRange=14;setView('avail');});
    assert.equal((await resolved(frame,'p2','2026-09-11')).s,'ok');assert.equal((await resolved(frame,'p2','2026-09-11')).note,note);
    await frame.locator('[data-av-mode=days]').click();await frame.locator('[data-av-day="0"]').count().then(async n=>{if(n)await frame.locator('[data-av-day="0"]').click();});
    await slot('오전');assert.match(await playerState(),/부상/);
    await frame.locator('[data-av-date="2026-09-14"]').click();assert.match(await playerState(),/휴식/);
    await choose(frame,'p1','rehab','전날 오전 정정');
    await slot('오후');assert.match(await playerState(),/가능/);
    await frame.locator('[data-av-day="0"]').click();
    assert.equal(await frame.locator('tr[data-av-pid=p1] .av-player-note').innerText(),'오후 정상 참여');
    await slot('오전');assert.match(await playerState(),/부상/);
    await slot('');assert.match(await playerState(),/가능/);
    await choose(frame,'p1','injury','오늘 부상 시작');assert.equal(await frame.evaluate(()=>data.players.find(p=>p.id==='p1').status),'injury');
    // 2.943 — 새 부상은 부상 기록 창: 부위를 고르기 전에는 «기록하기»가 잠겨 있고, 고르면 그 부상의 첫날에 붙는다
    await frame.locator('#stInjOv').waitFor();assert.equal(await frame.locator('#stInjOv [data-inj-ok]').isDisabled(),true);
    assert.equal(await frame.locator('#stInjOv .inj-c[data-f=ret]').count(),0,'복귀 예상은 기록 창에서 이미 물었다');
    // 3.035 — 사람 모형(앞 · 뒤): 앞 모형의 왼쪽 무릎을 누르면 부위 + 쪽이 함께 잡히고 칩도 따라온다. 그 뒤 칩으로 바꿔도 모형이 따라온다
    assert.equal(await frame.locator('#stInjOv .inj-body svg').count(),2,'앞 · 뒤 모형');
    await frame.locator('#stInjOv .inj-body svg[data-inj-view=front] [data-part="무릎"][data-side=L]').click();
    assert.equal(await frame.locator('#stInjOv [data-inj-pick]').innerText(),'고른 부위 · 무릎 · 왼쪽');
    assert.equal(await frame.locator('#stInjOv .inj-c[data-f=part] [data-v="무릎"][aria-pressed=true]').count(),1,'칩이 따라온다');
    assert.equal(await frame.locator('#stInjOv .inj-body [data-part="무릎"].on').count(),2,'앞 · 뒤 모형의 왼쪽 무릎만');
    await frame.locator('#stInjOv .inj-c[data-f=part] [data-v="햄스트링"]').click();   /* 쪽(왼쪽)은 모형에서 고른 그대로 — 칩을 다시 누르면 풀린다(2.943 토글) */
    assert.equal(await frame.locator('#stInjOv .inj-c[data-f=side] [data-v=L][aria-pressed=true]').count(),1,'왼쪽 그대로');
    assert.equal(await frame.locator('#stInjOv .inj-body [data-part="햄스트링"].on').count(),1,'뒤 모형의 왼쪽 햄스트링');
    await page.screenshot({path:path.join(out,width+'-injury-sheet.png')});
    await frame.locator('#stInjOv [data-inj-ok]').click();await frame.locator('#stInjOv').waitFor({state:'detached'});
    assert.deepEqual(await frame.evaluate(()=>{const e=PSParticipation.episodes(data.meta,'p1',plStatusOf(data.players.find(p=>p.id==='p1')),stYmd()).pop();return [e.from,e.part,e.side,e.open];}),['2026-09-15','햄스트링','L',true]);
    await frame.evaluate(()=>{availMode='players';availPlayer='p1';renderAvail();});
    assert.match(await frame.locator('#avPlayerHistory .av-eps').innerText(),/햄스트링 · 왼쪽[\s\S]*진행 중/);
    assert.match(await frame.locator('#availRoot .av-inj').innerText(),/햄스트링\s*1건/);
    await page.screenshot({path:path.join(out,width+'-player-card.png'),fullPage:true});
    await frame.evaluate(()=>{availMode='days';availPlayer=null;renderAvail();});
    await frame.evaluate(()=>{localStorage.setItem('fixture-attendance-now','2026-09-20T12:00:00+09:00');availDay=null;renderAvail();});await flush(frame);
    for(const day of ['2026-09-18','2026-09-19','2026-09-20'])assert.equal((await resolved(frame,'p1',day)).s,'injury');
    await frame.evaluate(()=>{localStorage.setItem('fixture-attendance-now','2026-09-21T12:00:00+09:00');availDay=null;renderAvail();});await choose(frame,'p1','ok','정상 복귀');
    assert.equal((await resolved(frame,'p1','2026-09-20')).s,'injury');assert.equal((await resolved(frame,'p1','2026-09-21')).s,'ok');assert.equal(await frame.evaluate(()=>data.players.find(p=>p.id==='p1').status),'ok');
    const episode=await frame.evaluate(()=>stEpisodes(tmOurs().find(p=>p.id==='p1')).at(-1));
    assert.deepEqual([episode.from,episode.to,episode.returnedOn],['2026-09-15','2026-09-20','2026-09-21']);
    const editMemo=()=>frame.locator('tr[data-av-pid=p1] .av-memo-edit').click();
    await editMemo();
    await frame.locator('.av-pick [data-av-note]').fill('훈련 가능 · 개별 보강');
    await frame.locator('.av-pick [data-av-save]').click();
    await frame.locator('.av-pick').waitFor({state:'hidden'});await flush(frame);
    await page.reload();frame=await ready(page);
    await frame.evaluate(()=>{availRange=14;availMode='days';availDay=null;setView('avail');});
    assert.equal(await frame.locator('tr[data-av-pid=p1] .av-player-note').innerText(),'훈련 가능 · 개별 보강');
    await editMemo();
    assert.equal(await frame.locator('.av-pick [data-av-note]').inputValue(),'훈련 가능 · 개별 보강');
    await frame.locator('.av-pick [data-av-cancel]').first().click();
    await frame.evaluate(()=>{availMode='players';availPlayer='p1';renderAvail();});
    const history=frame.locator('#avPlayerHistory .av-eps');
    assert.match(await history.innerText(),/9\/21 복귀/);
    await history.screenshot({path:path.join(out,width+'-return-history.png'),animations:'disabled'});
    await frame.evaluate(()=>{availMode='days';availPlayer=null;renderAvail();});
    const geometry=await frame.locator('#availRoot').evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth,viewport:innerWidth,body:document.documentElement.scrollWidth}));
    assert.ok(geometry.body<=width+1,JSON.stringify(geometry));assert.equal(await frame.locator('.av-stale').count(),0);
    await page.screenshot({path:path.join(out,width+'-date-editor.png')});assert.deepEqual(errors,[]);
    // A real save suspended at its first durable-store barrier must not continue
    // after an account/team owner seal changes, or revive the dismissed dialog.
    const beforeRace=await frame.evaluate(()=>({raw:localStorage.getItem('scout_tool_v1'),seal:localStorage.getItem('ps_cache_owner_v1')}));
    await frame.locator('[data-av-st=p1]').click();await frame.locator('.av-pick [data-k=rest]').click();
    await frame.locator('.av-pick [data-av-note]').fill('새 계정으로 넘어가면 저장하면 안 되는 합성 초안');
    await frame.evaluate(()=>{window.fixtureOriginalReady=scoutStore.ready;scoutStore.ready=function(...args){window.fixtureReadyEntered=true;return new Promise(resolve=>{window.fixtureReleaseReady=()=>resolve(fixtureOriginalReady.apply(scoutStore,args));});};});
    await frame.locator('.av-pick [data-av-save]').click();await frame.waitForFunction(()=>window.fixtureReadyEntered===true);
    await frame.evaluate(()=>{const seal=JSON.parse(localStorage.getItem('ps_cache_owner_v1'));seal.nonce='changed-during-await';localStorage.setItem('ps_cache_owner_v1',JSON.stringify(seal));});
    await frame.locator('.av-pick').waitFor({state:'hidden'});await frame.evaluate(()=>{scoutStore.ready=fixtureOriginalReady;fixtureReleaseReady();});
    await frame.waitForFunction(()=>!avSaving);assert.equal(await frame.evaluate(()=>localStorage.getItem('scout_tool_v1')),beforeRace.raw);assert.equal(await frame.locator('.av-pick').count(),0);
    assert.deepEqual(errors,[]);
    results.push({engine,width,passed:true,separateTrainingSlots:true,pastDayOnly:true,notePersisted:true,cancelDoesNotSave:true,dateKeyboardAccessible:true,groupScheduleTotals:true,injuryThroughWeekend:true,normalReturnClosesFuture:true,noStaleBanner:true,htmlEscaped:true,ownerChangeDuringSaveBlocked:true,geometry});
    console.log(JSON.stringify({engine,width,passed:true}));await context.close();
  }
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({scope:'Local actual scout.html with synthetic players, dates and storage. All external requests blocked.',results},null,2));
}catch(error){
  for(const context of browser?.contexts()||[])for(const page of context.pages()){
    await page.screenshot({path:path.join(out,'failure-'+page.viewportSize().width+'.png')}).catch(()=>{});
    for(const frame of page.frames().filter(f=>/studio\/scout\.html/.test(f.url())))console.error(JSON.stringify(await frame.evaluate(()=>({model:typeof window.PSParticipation,perms:typeof window.PSPerms,render:typeof renderAvail,boot:typeof scoutBootPending==='undefined'?'missing':scoutBootPending,ready:document.readyState,body:document.body.innerText.slice(0,1500)}))));
  }
  throw error;
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
