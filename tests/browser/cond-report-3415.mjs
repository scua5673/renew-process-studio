import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

/* 3.415 — 선수 «내 몸» 카드(키 · 몸무게는 고칠 때까지 유지 · 목표) + 코치 «컨디션 리포트»(표 · 요약 · A4 이미지).
   합성 계정만 · 바깥 요청은 막는다. PS_TEST_SIZES=desktop,tablet,phone */
const require=createRequire(import.meta.url);
const playwright=require(process.env.PS_PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.PS_BROWSER_ENGINE||'chromium';
assert.ok(['chromium','webkit'].includes(engine),'supported browser engine');
const root=process.env.PS_TEST_REPO||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const out=process.env.PS_TEST_OUTPUT||path.join(root,'test-results/cond-report-3415');
fs.mkdirSync(out,{recursive:true});
const COACH='fixture-cond-coach',WID='fixture-cond-team',U=i=>'fixture-cond-'+i;
const TODAY='2026-12-04',WEEK='2026-11-30';
const POS=[['gk','GK'],['lcb','LCB'],['rb','RB'],['cm','CM'],['lw','LW'],['st','ST']];
const positions=POS.map(p=>({id:p[0],name:p[1],req:{},role:{}}));
/* [이름, 번호, 포지션, 그날 기록, 키·몸무게 기록, 목표, 선수단 상태] */
const SEED=[
  ['가상 선수 1','1','gk',{t:'match',sleepq:4,body:4,rpe:6},{[WEEK]:{h:186,w:80.1,at:Date.parse('2026-12-01T09:00:00+09:00')}},{h:188,w:82}],
  ['가상 선수 4','4','lcb',{t:'match',sleepq:2,body:3,rpe:8,pain:['종아리'],memo:'후반 70분쯤 종아리 당김'},{'2026-10-19':{h:183,w:76.4,at:Date.parse('2026-10-21T09:00:00+09:00')}},null],
  ['가상 선수 2','2','rb',{t:'match',sleepq:5,body:5,rpe:9,memo:'몸 가벼웠음'},{'2026-11-23':{h:177.1,w:68.8,at:Date.parse('2026-11-25T09:00:00+09:00')}},{h:180}],
  ['가상 선수 8','8','cm',{t:'match',sleepq:1,body:2,rpe:10,memo:'시험 기간이라 잠 부족'},{},null],
  ['가상 선수 6','6','cm',{},{'2026-11-23':{h:179,w:70,at:Date.parse('2026-11-24T09:00:00+09:00')}},null],
  ['가상 선수 11','11','lw',{sleepq:3,body:2},{[WEEK]:{w:65.3,at:Date.parse('2026-12-02T09:00:00+09:00')}},null,'injury'],
  ['가상 선수 9','9','st',{solo:1,sleepq:4,body:4,rpe:4},{},null]
];
const players=SEED.map((s,i)=>({id:'p-'+i,name:s[0],num:s[1],posId:s[2],grp:i%2?'g2':'A팀',status:s[6]||'ok',levels:{},profile:{},meetings:[]}));
players.push({id:'p-x',name:'가상 선수 20',num:'20',posId:'st',status:'ok',levels:{},profile:{},meetings:[]});   /* 계정 연결 전 */
const documents={scout_tool_v1:{players,positions,meta:{teamName:'가상FC',grpBase:['A팀','g2'],grpLabels:{g2:'저학년'}}},
  cs_perms_v1:{v:1,defaultRole:'player',members:{[COACH]:{role:'executive'}}}};
SEED.forEach((s,i)=>{documents['cs_idp_v1_'+U(i)]={v:1,profile:{name:s[0]},selfEval:{levels:{}},trainings:[],log:Object.keys(s[3]).length?{[TODAY]:s[3]}:{},growth:s[4],...(s[5]?{bodyGoal:s[5]}:{})};
  documents.cs_perms_v1.members[U(i)]={role:'player',playerId:'p-'+i};});
const HOST='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,iframe{margin:0;width:100%;height:100%;border:0}iframe{display:block}</style><script>window.addEventListener("message",function(e){var f=document.getElementById("fixtureIDP"),d=e.data||{};if(!f||e.source!==f.contentWindow||e.origin!==location.origin)return;if(d.source==="idp"&&d.type==="teamEvalList")f.contentWindow.postMessage(Object.assign({source:"app",type:"teamEvalListAck",requestId:d.requestId,ok:true,editable:true,groups:[],ex:{}},JSON.parse(localStorage.getItem("scout_tool_v1"))),location.origin);});</script><iframe id="fixtureIDP" src="/studio/idp.html?fixture=cond-report"></iframe>';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const server=http.createServer((request,response)=>{
  let file;
  try{
    const pathname=decodeURIComponent(new URL(request.url,'http://127.0.0.1').pathname);
    if(pathname==='/fixture-idp-team.html'){response.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});response.end(HOST);return;}
    file=path.resolve(root,'.'+pathname);
  }catch{response.writeHead(400).end();return;}
  if(!file.startsWith(root+path.sep)){response.writeHead(403).end();return;}
  try{response.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});response.end(fs.readFileSync(file));}
  catch{response.writeHead(404).end();}
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
const base=`http://127.0.0.1:${server.address().port}`;
const SIZES={desktop:{width:1280,height:1000},tablet:{width:768,height:1024},phone:{width:390,height:844}};
const result={engine,cases:[],errors:[],measure:{}};let browser;
async function open(size,uid,seed){
  const context=await browser.newContext({viewport:SIZES[size],deviceScaleFactor:process.env.PS_SHOT_SCALE?+process.env.PS_SHOT_SCALE:1,serviceWorkers:'block',timezoneId:'Asia/Seoul'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort('blockedbyclient'));
  await context.addInitScript(({uid,wid,documents})=>{
    if(!localStorage.getItem('fixture-cond-seeded')){
      localStorage.setItem('fixture-cond-seeded','1');
      localStorage.setItem('ps_sync_session',JSON.stringify({uid,at:'fixture-not-a-real-token'}));
      localStorage.setItem('ps_active_ws',wid);
      localStorage.setItem('ps_cache_owner_v1',JSON.stringify({v:1,uid,wid,nonce:'fixture'}));
      localStorage.setItem('ps_ws_list',JSON.stringify([{id:wid,kind:'team',role:'owner',name:'가상FC'}]));
      localStorage.setItem('cs_lang','ko');
      if(!documents['cs_idp_v1_'+uid])localStorage.setItem('cs_idp_v1_'+uid,JSON.stringify({v:1,profile:{name:'가상 코치'},selfEval:{levels:{}},trainings:[],log:{}}));
      for(const [key,doc] of Object.entries(documents))localStorage.setItem(key,JSON.stringify(doc));
    }
    window.PSSync={session:()=>JSON.parse(localStorage.getItem('ps_sync_session')||'null'),dataUnlocked:()=>true,keyReady:k=>['process_coach_v1','scout_tool_v1'].includes(k),syncNow:()=>Promise.resolve({fixture:true}),act(){},ping(){},displayName:()=>'가상 코치'};
    /* 헤드리스는 iframe 안 내려받기 이름을 «download»로만 알린다 — 누른 링크의 이름을 적는다 */
    window.fixtureSaved=[];const click=HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click=function(){if(this.download){(window.top.fixtureSaved||window.fixtureSaved).push(this.download);return;}return click.call(this);};
  },{uid,wid:WID,documents:seed});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>{if(!/ResizeObserver loop/.test(e.message))result.errors.push(size+': '+e.message);});
  await page.clock.setFixedTime(new Date(TODAY+'T14:00:00+09:00'));
  await page.goto(base+'/fixture-idp-team.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.getElementById('fixtureIDP')?.contentWindow.document.getElementById('wrap')?.children.length>0);
  const frame=page.frame({url:/\/studio\/idp\.html\?fixture=cond-report$/});assert.ok(frame,'IDP iframe mounted');
  await page.evaluate(coach=>document.getElementById('fixtureIDP').contentWindow.postMessage(coach?{type:'openSquad'}:{type:'openPersonal',layer:'home'},location.origin),uid===COACH);
  return {context,page,frame};
}
/* 저장은 조금 늦게 적힌다 — 화면이 바뀐 뒤 잠깐 기다렸다 읽는다 */
const raw=async(page,key)=>{await page.waitForTimeout(450);return page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key);};
const wide=frame=>frame.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
try{
  browser=await playwright[engine].launch({headless:true,...(engine==='chromium'&&process.env.PS_CHROME_PATH?{executablePath:process.env.PS_CHROME_PATH}:{})});
  for(const size of (process.env.PS_TEST_SIZES||'desktop,tablet,phone').split(',')){
    let after;
    { /* ── 선수: 한 달 넘은 기록 → 알림 한 줄 → 고치기 → 목표 ── */
      const key='cs_idp_v1_'+U(1);const {context,page,frame}=await open(size,U(1),documents);
      await frame.locator('[data-wg-go="cal"]').click();
      const card=frame.locator('.bdy-card');await card.waitFor();
      assert.equal(await card.getAttribute('data-bdy-mode'),'view');
      let text=await card.innerText();
      for(const x of ['내 몸','183','76.4','10/21(수)에 적음','목표 없음','적은 지 44일','목표 적기','키 · 몸무게 고치기'])assert.ok(text.includes(x),size+': card shows «'+x+'» — '+text);
      assert.ok(await wide(frame)<=1,size+': no horizontal overflow');
      const hs=await card.locator('button').evaluateAll(bs=>bs.map(b=>Math.round(b.getBoundingClientRect().height)));assert.ok(hs.every(h=>h>=44),size+': buttons are 44px ('+hs+')');
      if(size!=='tablet')await card.screenshot({path:path.join(out,engine+'-'+size+'-body-stale.png')});
      await card.locator('[data-bdy="edit"]').click();
      assert.equal(await frame.locator('#msH').inputValue(),'183','edit starts from the kept value');
      await frame.locator('#msW').fill('500');await card.locator('[data-bdy="save"]').click();
      assert.equal((await raw(page,key)).growth[WEEK],undefined,'an out-of-range weight is not saved');
      await frame.locator('#msH').fill('183.4');await frame.locator('#msW').fill('77');await card.locator('[data-bdy="save"]').click();
      await frame.locator('.bdy-card[data-bdy-mode="view"]').waitFor();
      let doc=await raw(page,key);
      assert.equal(doc.growth[WEEK].h,183.4);assert.equal(doc.growth[WEEK].w,77);assert.equal(doc.log[TODAY].w,77,'weight mirrors into the day log');
      assert.equal(doc.growth['2026-10-19'].h,183,'the earlier record stays');
      text=await frame.locator('.bdy-card').innerText();assert.ok(text.includes('12/4(금)에 적음')&&!text.includes('적은 지'),size+': fresh record, no nudge — '+text);
      await frame.locator('.bdy-card [data-bdy="goal"]').click();
      await frame.locator('#bdyGH').fill('186');await frame.locator('#bdyGW').fill('79.5');await frame.locator('.bdy-card [data-bdy="goalsave"]').click();
      await frame.locator('.bdy-card[data-bdy-mode="view"]').waitFor();
      doc=await raw(page,key);assert.equal(doc.bodyGoal.h,186);assert.equal(doc.bodyGoal.w,79.5);
      text=await frame.locator('.bdy-card').innerText();
      for(const x of ['목표 186','2.6 남음','목표 79.5','2.5 남음','목표 고치기'])assert.ok(text.includes(x),size+': goal shows «'+x+'» — '+text);
      if(size!=='tablet')await frame.locator('.bdy-card').screenshot({path:path.join(out,engine+'-'+size+'-body-goal.png')});
      /* 새로고침해도 그대로(고칠 때까지 유지) */
      await page.reload({waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.getElementById('fixtureIDP')?.contentWindow.document.getElementById('wrap')?.children.length>0);
      const f2=page.frame({url:/\/studio\/idp\.html\?fixture=cond-report$/});
      await page.evaluate(()=>document.getElementById('fixtureIDP').contentWindow.postMessage({type:'openPersonal',layer:'home'},location.origin));
      await f2.locator('[data-wg-go="cal"]').click();await f2.locator('.bdy-card[data-bdy-mode="view"]').waitFor();
      text=await f2.locator('.bdy-card').innerText();assert.ok(text.includes('183.4')&&text.includes('목표 186'),size+': kept after reload');
      /* 비워 저장하면 목표를 지운다 → 다시 적는다 */
      await f2.locator('.bdy-card [data-bdy="goal"]').click();await f2.locator('#bdyGH').fill('');await f2.locator('#bdyGW').fill('');await f2.locator('.bdy-card [data-bdy="goalsave"]').click();
      await f2.locator('.bdy-card[data-bdy-mode="view"]').waitFor();assert.equal((await raw(page,key)).bodyGoal,undefined,'empty goal clears it');
      await f2.locator('.bdy-card [data-bdy="goal"]').click();await f2.locator('#bdyGH').fill('186');await f2.locator('.bdy-card [data-bdy="goalsave"]').click();
      await f2.locator('.bdy-card[data-bdy-mode="view"]').waitFor();
      after=await raw(page,key);result.cases.push(size+':player-body-keep-goal');await context.close();
    }
    { /* ── 선수: 아직 적은 적 없음 → 입력 칸부터 ── */
      const {context,page,frame}=await open(size,U(3),documents);
      await frame.locator('[data-wg-go="cal"]').click();await frame.locator('.bdy-card[data-bdy-mode="edit"]').waitFor();
      await frame.locator('#msH').fill('175');await frame.locator('.bdy-card [data-bdy="save"]').click();
      await frame.locator('.bdy-card[data-bdy-mode="view"]').waitFor();
      const d=await raw(page,'cs_idp_v1_'+U(3));assert.deepEqual({h:d.growth[WEEK].h,w:d.growth[WEEK].w},{h:175,w:undefined},'height alone is enough');
      result.cases.push(size+':player-first-entry');await context.close();
    }
    { /* ── 코치: 컨디션 리포트 ── */
      const seed={...documents,['cs_idp_v1_'+U(1)]:after};const before=JSON.stringify(seed);
      const {context,page,frame}=await open(size,COACH,seed);
      const legacy=frame.locator('.wg-legacy>summary');await legacy.waitFor();
      /* 단추는 첫 화면 머리에 하나 + 접힌 «오늘 한 장» 날짜 줄에 하나 */
      const top=frame.locator('.wg-heading [data-sqd-report]');await top.waitFor();
      assert.ok((await top.evaluate(b=>b.getBoundingClientRect().height))>=40,size+': header button is a touch target');
      if(size==='desktop')await page.screenshot({path:path.join(out,engine+'-coach-before.png')});
      await legacy.click();await frame.locator('.sqd-nav [data-sqd-report]').click();
      await frame.locator('#psCondRep .cr-box').waitFor();await frame.locator('[data-cr="close"]').click();
      await top.click();
      const box=frame.locator('#psCondRep .cr-box');await box.waitFor();
      const st=await frame.evaluate(()=>{const q=s=>[...document.querySelectorAll('#psCondRep '+s)];
        return {rows:q('.cr-raw tbody tr').map(r=>[...r.children].map(c=>c.innerText.replace(/\s+/g,' ').trim())),foot:q('.cr-raw tfoot td').map(c=>c.innerText.trim()),
          sub:q('.cr-sub')[0].innerText,tag:q('.cr-tag')[0].innerText,fams:q('.cr-pos tbody tr').map(r=>r.children[0].innerText.trim()),
          watch:q('.cr-w').map(w=>w.innerText.replace(/\s+/g,' ').trim()),hi:q('.cr-raw .hi').map(c=>c.innerText.trim()),
          btn:q('.cr-btn,.cr-raw th button').map(b=>Math.round(b.getBoundingClientRect().height)),
          over:document.querySelector('#psCondRep .cr-box').scrollWidth-document.querySelector('#psCondRep .cr-box').clientWidth};});
      result.measure[size]={over:st.over,btn:Math.min(...st.btn)};
      assert.equal(st.tag,'컨디션 리포트 · 가상FC');assert.ok(st.sub.includes('12/4(금)')&&st.sub.includes('입력 6 / 8명')&&st.sub.includes('계정 연결 전 1명'),size+': '+st.sub);
      assert.equal(st.rows.length,8);assert.ok(st.over<=1,size+': report box does not overflow ('+st.over+')');assert.ok(st.btn.every(h=>h>=44),size+': targets are 44px ('+st.btn+')');
      const byName=n=>st.rows.find(r=>r[0].startsWith(n));
      assert.deepEqual(byName('4 가상 선수 4').slice(1),['경기','6~7시간','3 · 괜찮음','8','종아리','183.4 목표 186.0','77.0','후반 70분쯤 종아리 당김','PDF']);
      assert.deepEqual(byName('8 가상 선수 8').slice(1,5),['경기','6시간↓','2 · 안 좋음','10']);
      assert.deepEqual(byName('6 가상 선수 6').slice(1),['—','—','—','—','','179.0','70.0','아직 체크 전','PDF'],'no entry that day — height and weight are still the kept values');
      assert.deepEqual(byName('11 가상 선수 11').slice(1,3),['부상','7~8시간'],'roster status fills the participation chip');
      assert.equal(byName('9 가상 선수 9')[1],'개인운동');assert.equal(byName('20 가상 선수 20')[8],'계정 연결 전');
      assert.deepEqual(st.foot.slice(0,6),['팀 평균','6 / 8명','7.7시간','3.3','7.4','1명']);
      assert.deepEqual(st.fams,['GK','센터백','풀백','미드필더','윙','공격수']);
      assert.deepEqual(st.hi.sort(),['5 · 최고','9시간↑'],'blue marks the highest sleep and condition of the day');
      assert.ok(st.watch[0].includes('4 가상 선수 4 · 6~7시간')&&st.watch[0].includes('8 가상 선수 8 · 6시간↓'));
      assert.ok(st.watch[1].includes('가상 선수 8')&&st.watch[1].includes('가상 선수 11'));assert.ok(st.watch[2].includes('종아리'));
      assert.ok(st.watch[3].includes('가상 선수 2 · 9')&&st.watch[3].includes('가상 선수 8 · 10'));assert.ok(st.watch[4].includes('가상 선수 6'));assert.ok(st.watch[5].includes('가상 선수 11 · 부상'));
      if(size!=='tablet')await box.screenshot({path:path.join(out,engine+'-'+size+'-report.png')});
      /* 정렬: 강도 큰 값부터 → 다시 누르면 거꾸로, 빈 값은 늘 아래 */
      await frame.locator('[data-cr-sort="rpe"]').click();
      let order=await frame.locator('#psCondRep .cr-raw tbody tr td:nth-child(5)').allInnerTexts();assert.deepEqual(order.map(s=>s.trim()),['10','9','8','6','4','—','—','—']);
      await frame.locator('[data-cr-sort="rpe"]').click();
      order=await frame.locator('#psCondRep .cr-raw tbody tr td:nth-child(5)').allInnerTexts();assert.deepEqual(order.map(s=>s.trim()),['4','6','8','9','10','—','—','—']);
      /* A4 그림 두 장 */
      assert.deepEqual(await frame.evaluate(()=>window.PSCondReport.PX),[2480,3508]);
      await frame.locator('[data-cr="image"]').click();
      await page.waitForFunction(()=>window.fixtureSaved.length===2);
      assert.deepEqual((await page.evaluate(()=>window.fixtureSaved)).map(s=>s.normalize('NFC')),['컨디션 리포트 · 가상FC 2026-12-04 1.png','컨디션 리포트 · 가상FC 2026-12-04 2.png']);
      if(size==='desktop'){
        const shots=await frame.evaluate(async()=>{const C=window.PSCondReport,P={};JSON.parse(localStorage.getItem('scout_tool_v1')).positions.forEach(x=>{P[x.id]=x.name;});
          const pm=JSON.parse(localStorage.getItem('cs_perms_v1')).members,by={};Object.keys(pm).forEach(u=>{if(pm[u].playerId)by[pm[u].playerId]=u;});
          const rows=JSON.parse(localStorage.getItem('scout_tool_v1')).players.map(p=>C.row(p,P[p.posId],by[p.id]?JSON.parse(localStorage.getItem('cs_idp_v1_'+by[p.id])):null,'2026-12-04'));
          await document.fonts.ready;const o=C.canvases(document,C.model(rows),{day:'2026-12-04',team:'가상FC'});
          return o.list.map(c=>{const s=document.createElement('canvas');s.width=1240;s.height=1754;s.getContext('2d').drawImage(c,0,0,1240,1754);return s.toDataURL('image/png');});});
        assert.equal(shots.length,2);shots.forEach((u,i)=>fs.writeFileSync(path.join(out,engine+'-a4-'+(i+1)+'.png'),Buffer.from(u.split(',')[1],'base64')));
      }
      /* PDF — 팀 · 한 명 · 개인별 한 번에 · 조(범위) */
      const saved=async n=>{await page.waitForFunction(k=>window.fixtureSaved.length===k,n);return (await page.evaluate(()=>window.fixtureSaved)).slice(-1)[0].normalize('NFC');};
      await frame.locator('[data-cr="pdf"]').click();assert.equal(await saved(3),'컨디션 리포트 · 가상FC 2026-12-04.pdf');
      await frame.locator('#psCondRep tr[data-cr-row="p-1"] [data-cr-one]').click();assert.equal(await saved(4),'컨디션 기록 · 4 가상 선수 4 2026-12-04.pdf');
      await frame.locator('[data-cr="pdf-each"]').click();assert.equal(await saved(5),'컨디션 개인별 · 가상FC 2026-12-04.pdf');
      const chips=await frame.locator('#psCondRep [data-cr-scope]').allInnerTexts();assert.deepEqual(chips.map(s=>s.trim()),['팀 전체','A팀','저학년','조 없음'],'group chips use the team labels');
      assert.ok((await frame.locator('#psCondRep [data-cr-scope]').evaluateAll(b=>b.map(x=>x.getBoundingClientRect().height))).every(h=>h>=40));
      await frame.locator('#psCondRep [data-cr-scope="g2"]').click();
      assert.equal(await frame.locator('#psCondRep .cr-raw tbody tr').count(),3);assert.ok((await frame.locator('#psCondRep .cr-sub').innerText()).includes('저학년'));
      assert.equal(await frame.locator('#psCondRep [data-cr-scope="g2"]').getAttribute('aria-pressed'),'true');
      await frame.locator('[data-cr="pdf"]').click();assert.equal(await saved(6),'컨디션 리포트 · 가상FC · 저학년 2026-12-04.pdf');
      await frame.locator('[data-cr="pdf-each"]').click();assert.equal(await saved(7),'컨디션 개인별 · 가상FC · 저학년 2026-12-04.pdf');
      if(size==='phone')await box.screenshot({path:path.join(out,engine+'-phone-scope.png')});
      await frame.locator('#psCondRep [data-cr-scope=""]').click();assert.equal(await frame.locator('#psCondRep .cr-raw tbody tr').count(),8);
      { /* 실제 PDF 바이트: 머리 · 쪽 수 */
        const info=await frame.evaluate(async()=>{const C=window.PSCondReport,P={};const S=JSON.parse(localStorage.getItem('scout_tool_v1'));S.positions.forEach(x=>{P[x.id]=x.name;});
          const pm=JSON.parse(localStorage.getItem('cs_perms_v1')).members,by={};Object.keys(pm).forEach(u=>{if(pm[u].playerId)by[pm[u].playerId]=u;});
          const rows=S.players.map(p=>C.row(p,P[p.posId],by[p.id]?JSON.parse(localStorage.getItem('cs_idp_v1_'+by[p.id])):null,'2026-12-04',p.grp));
          await document.fonts.ready;const m=C.model(rows),meta={day:'2026-12-04',team:'가상FC'},ms=C.measurer(document.createElement('canvas').getContext('2d'));
          const plan=C.pdfPlan(m,meta,'each','',ms),b=await C.pdfBlob(window,plan.pages),u=new Uint8Array(await b.arrayBuffer());
          const head=String.fromCharCode.apply(null,u.subarray(0,5)),txt=new TextDecoder('latin1').decode(u);
          const c=document.createElement('canvas');c.width=1240;c.height=1754;C.paint(c.getContext('2d'),C.pdfPlan(m,meta,'one','p-1',ms).pages[0],[1240,1754]);
          return {head,count:(txt.match(/\/Count (\d+)/)||[])[1],kb:Math.round(u.length/1024),type:b.type,shot:c.toDataURL('image/png')};});
        assert.equal(info.head,'%PDF-');assert.equal(info.count,'8');assert.equal(info.type,'application/pdf');assert.ok(info.kb>50&&info.kb<8000,'pdf size '+info.kb+'KB');
        result.measure[size].pdfKb=info.kb;if(size==='desktop')fs.writeFileSync(path.join(out,engine+'-a4-player.png'),Buffer.from(info.shot.split(',')[1],'base64'));
      }
      /* 닫기 · 읽기만 */
      await frame.locator('[data-cr="close"]').click();assert.equal(await frame.locator('#psCondRep').count(),0);
      const now=await page.evaluate(keys=>{const o={};keys.forEach(k=>{o[k]=JSON.parse(localStorage.getItem(k));});return JSON.stringify(o);},Object.keys(seed));
      assert.equal(now,before,size+': the report writes nothing');
      result.cases.push(size+':coach-report');await context.close();
    }
  }
  assert.deepEqual(result.errors,[]);result.passed=true;console.log(JSON.stringify(result));
}catch(e){console.error(e);process.exitCode=1;}
finally{await browser?.close();await new Promise(r=>server.close(r));}
