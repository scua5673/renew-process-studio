import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES} from '../fixtures/team-app.mjs';
// 3.409 일정 «회의 자료» PDF — 창의 «모양» 칸 · 주간 · 월간 · 연간 장 수 · 넘침 없음 · 가용인원 켜고 끄기 · 달력 모양으로 되돌아가기 · 일정 원문 그대로. PS_SIZE=desktop|ipad
const size=process.env.PS_SIZE||'desktop';
const engine=process.env.PS_BROWSER_ENGINE||'chromium';
if(engine==='chromium'){SIZES.ipad.engine='chromium';}
const fx=await startFixture(),browsers={};
try{
  const {page}=await openApp(fx,size,{browsers});
  const errs=[];page.on('pageerror',e=>{ if(!/ResizeObserver loop/.test(e.message))errs.push(e.message); });
  const hit=l=>size==='desktop'?l.click():l.tap();
  await hit(page.locator('#appSeg [data-team-hub]').first());
  await hit(page.locator('#teamNav [data-team-key="training"]').first());
  const f=await (await page.waitForSelector('#fProcess',{state:'attached'})).contentFrame();
  await f.waitForFunction(()=>typeof week!=='undefined'&&week&&week.length===7&&window.PSSchedMeeting&&PSSchedMeeting.build&&window.PSPdfExport,null,{timeout:30000});
  /* 화면이 가라앉은 뒤 넣는다 — 늦은 불러오기(loadState)가 메모리의 예시 주를 저장본으로 바꾼다(아이패드 폭에서 잡힘) */
  await page.waitForTimeout(2500);
  const before=await f.evaluate(()=>{
    const TH='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><rect width="120" height="80" fill="#1b8044"/></svg>';
    const mk=(i,time,rpe,chips,slot)=>{const d=week[i];d.off=false;d.rest=false;const b=dayBoard(d);b.sched='훈련';
      d.trainings.push({time,slot,blocks:[],load:rpe==='rec'?{rec:true}:(rpe?{rpe}:undefined)});
      ['trains','trainSlot','trainData','trainThemes'].forEach(k=>{b[k]=b[k]||[];});
      chips.forEach(c=>{const k=b.trains.length;b.trains[k]=c[0];b.trainSlot[k]=slot;b.trainData[k]={minutes:c[1],sets:c[2]||1,thumb:c[3]?TH:''};b.trainThemes[k]='';});};
    week.forEach(d=>{d.trainings=[];delete d.match;d.board={};d.off=false;});
    mk(0,'16:00','rec',[['회복 조깅',40]],'s0');
    mk(1,'16:00',7,[['론도 4v2',15,1,1],['후방 빌드업 7v5',3,6,1]],'s1');
    mk(2,'10:00',8,[['압박 유도 6v4',4,4,1]],'s2');mk(2,'16:00',0,[['웨이트 서킷',50]],'s2b');
    for(let k=0;k<9;k++)mk(3,'1'+k+':00',6,[['긴 날 훈련 '+k,10,1,1],['둘째 '+k,10,1,1],['셋째 '+k,10,1,1]],'s3'+k);   /* 세션 표가 둘째 장으로 넘어간다 */
    week[5].match={opp:'한빛고',time:'14:00',kind:'official'};week[5].board={sched:'경기',opp:'한빛고'};
    week[6].off=true;week[6].board={sched:'OFF'};
    try{recomputeMD();}catch(e){}
    __buildPrintDoc('weekboard');__buildPrintDoc('month');   /* 원래 PDF 가 채우는 기본 칸(dayBoard)까지 넣은 뒤의 모습이 기준 */
    return JSON.stringify(week);
  });
  const doc=()=>f.locator('#psPdfX iframe').elementHandle().then(h=>h.contentFrame());
  const pages=async min=>{ let d=null,r=null;
    for(let i=0;i<60;i++){ d=await doc(); r=d&&await d.evaluate(()=>document.readyState==='complete'&&document.getElementById('printDoc')?{cls:document.getElementById('printDoc').className,
      pg:[...document.querySelectorAll('#printDoc .ponepage')].map(p=>({over:p.scrollHeight-p.clientHeight,h:Math.round(p.getBoundingClientRect().height),t:(p.querySelector('.pmr-hd b')||{textContent:''}).textContent})),
      text:document.body.innerText,th:document.querySelectorAll('.pmr-th svg').length,wide:document.documentElement.scrollWidth}:null).catch(()=>null);
      if(r&&r.pg.length>=min&&(min>1)===/pl-meet/.test(r.cls))return r; await page.waitForTimeout(250); }
    throw new Error('문서가 서지 않았다 '+JSON.stringify(r&&{cls:r.cls,pg:r.pg,text:r.text.slice(0,1500)})); };
  const opts=()=>f.evaluate(()=>({o:[...document.querySelectorAll('#psPdfX [data-pxo]')].map(b=>b.getAttribute('data-pxo')+':'+b.getAttribute('data-v')+(b.classList.contains('on')?'*':'')),t:document.querySelector('#psPdfX .px-t').textContent}));
  // ① 주간 — 창은 달력으로 열리고 «회의 자료» 칸이 하나 더
  await f.evaluate(()=>{ localStorage.removeItem('ps_sched_meet_avail'); exportPDF('weekboard'); });
  await f.waitForSelector('#psPdfX.on');
  let o=await opts();
  assert.deepEqual(o.o.map(x=>x.replace('*','')),['style:poster','style:plain','style:meet']);assert.ok(!o.o.includes('style:meet*'));assert.equal(o.t,'주간 일정 — PDF');
  let a=await pages(1);assert.equal(a.pg.length,1);
  await hit(f.locator('#psPdfX [data-pxo="style"][data-v="meet"]'));
  a=await pages(5);o=await opts();
  assert.equal(o.t,'주간 회의 자료 — PDF');assert.deepEqual(o.o,['style:poster','style:plain','style:meet*','avail:off*','avail:on']);
  assert.deepEqual(a.pg.map(p=>p.t),['주간 회의 자료','','날짜별 세션 (1/2)','날짜별 세션 (2/2)','회의 메모']);
  assert.ok(a.pg.every(p=>p.over<=1),'장마다 넘침 없음 '+JSON.stringify(a.pg));assert.ok(a.pg.every(p=>p.h>=785&&p.h<=796),'A4 가로 한 쪽 '+JSON.stringify(a.pg.map(p=>p.h)));
  assert.ok(a.wide<=1124,'가로 넘침 없음 '+a.wide);
  for(const t of ['한빛고','론도 4v2','3분 × 6','RPE 7','회복','웨이트 서킷','RPE 비어 있음','논의 · 결정 사항 / 담당','주간 부하'])assert.ok(a.text.includes(t),t);
  assert.ok(a.th>=3,'훈련 그림 '+a.th);assert.ok(!a.text.includes('가용인원'),'가용인원은 꺼진 채');
  const pdf=await f.evaluate(async()=>{const b=await PSPdfExport.blob(),t=new TextDecoder('latin1').decode(await b.arrayBuffer());return {kb:Math.round(b.size/1024),n:(t.match(/\/Type\s*\/Page(?!s)/g)||[]).length};});
  assert.equal(pdf.n,5,'PDF 도 다섯 쪽 '+JSON.stringify(pdf));
  // ② 가용인원 넣기 — 기기에 기억
  await hit(f.locator('#psPdfX [data-pxo="avail"][data-v="on"]'));
  await f.waitForFunction(()=>{const d=document.querySelector('#psPdfX iframe').contentDocument;return d&&d.body&&d.body.innerText.includes('가용인원');},null,{timeout:15000});
  a=await pages(6);assert.ok(/훈련 가능\s*\d+ \/ \d+/.test(a.text),'가용인원 칸');assert.ok(a.pg.every(p=>p.over<=1),JSON.stringify(a.pg));
  assert.equal(a.pg[4].t,'날짜별 가용인원');assert.ok(a.text.includes('빠지는 선수')&&/전체 \d+명/.test(a.text),'날짜별 가용인원 장');
  assert.equal(await f.evaluate(()=>document.querySelector('#psPdfX iframe').contentDocument.querySelectorAll('.pmr-avd tbody tr').length),7,'날짜 일곱 줄');
  assert.equal(await f.evaluate(()=>localStorage.getItem('ps_sched_meet_avail')),'1');
  // ③ 달력 모양으로 되돌아가면 한 장 · 가용인원 칸 없음
  await hit(f.locator('#psPdfX [data-pxo="style"][data-v="poster"]'));
  a=await pages(1);o=await opts();assert.equal(a.pg.length,1);assert.deepEqual(o.o,['style:poster*','style:plain','style:meet']);assert.equal(o.t,'주간 일정 — PDF');
  await hit(f.locator('#psPdfX [data-px="close"]'));
  // ④ 월간 · 연간
  await f.evaluate(()=>exportPDF('month'));
  await hit(f.locator('#psPdfX [data-pxo="style"][data-v="meet"]'));
  a=await pages(5);assert.deepEqual(a.pg.map(p=>p.t),['월간 회의 자료','','주별 요약','날짜별 가용인원','회의 메모']);assert.ok(a.pg.every(p=>p.over<=1),JSON.stringify(a.pg));
  assert.ok(a.text.includes('주별 부하')&&a.text.includes('합계')&&a.text.includes('가용인원'),'월간 장 · 가용인원 기억');
  await hit(f.locator('#psPdfX [data-px="close"]'));
  await f.evaluate(()=>exportPDF('yearReview'));
  o=await opts();assert.deepEqual(o.o,['style:cal*','style:meet']);
  const n0=(await pages(1)).pg.length;
  await hit(f.locator('#psPdfX [data-pxo="style"][data-v="meet"]'));
  a=await pages(n0+1);assert.equal(a.pg.length,n0+1);assert.equal(a.pg[a.pg.length-1].t,'회의 메모');assert.equal((await opts()).t,'연간 회의 자료 — PDF');
  await hit(f.locator('#psPdfX [data-px="close"]'));
  // ⑤ 일간 · 부하 리포트엔 칸이 없다 · 일정은 그대로
  await f.evaluate(()=>exportPDF('day'));
  assert.ok(!(await opts()).o.some(x=>/meet/.test(x)));
  await hit(f.locator('#psPdfX [data-px="close"]'));
  assert.equal(await f.evaluate(()=>JSON.stringify(week)),before,'일정 원문 그대로');
  assert.deepEqual(await f.evaluate(()=>PSSchedMeeting.diag),[]);assert.deepEqual(errs,[]);
  console.log(JSON.stringify({passed:true,size,engine}));
}catch(e){console.error(e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close?.();process.exit(process.exitCode||0);}
