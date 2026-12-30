(()=>{
"use strict";
const wrapper=document.createElement('div');
wrapper.innerHTML="<div id=\"ps-drill-week\" lang=\"ko\" aria-label=\"주간 훈련 구성\">\n  <header class=\"pw-top\">\n    <div class=\"pw-brand\">\n      <button class=\"pw-home-link\" data-op=\"home\">‹ 일정으로</button><h1>일정</h1><span></span>\n    </div>\n    <nav class=\"pw-ranges\" aria-label=\"일정 보기\">\n      <button data-op=\"range\" data-view=\"year\">연간</button><button data-op=\"range\" data-view=\"month\">월간</button>\n      <button data-op=\"range\" data-view=\"week\">주간</button><button data-op=\"range\" data-view=\"day\">일간</button>\n      <button data-op=\"range\" data-view=\"plan\" aria-current=\"page\">훈련 구성</button>\n    </nav>\n    <div class=\"pw-ops\">\n      <button data-op=\"undo\" aria-label=\"실행 취소\" data-tooltip=\"실행 취소\" disabled></button>\n      <button data-op=\"redo\" aria-label=\"다시 실행\" data-tooltip=\"다시 실행\" disabled></button>\n      <button data-op=\"import\" class=\"pw-import\">훈련 가져오기</button>\n    </div>\n  </header>\n  <section class=\"pw-calendar\" aria-label=\"주간 일정\">\n    <div class=\"pw-period\"><button data-op=\"prev-week\" aria-label=\"이전 주\">‹</button><button data-op=\"next-week\" aria-label=\"다음 주\">›</button><h2>훈련 구성</h2><span id=\"pw-tip\"></span></div>\n    <div id=\"pw-days\"></div>\n  </section>\n  <section id=\"pw-sessions\" aria-label=\"선택한 날짜의 훈련 세션\"></section>\n  <div class=\"pw-tabs\"><button data-op=\"session\">훈련 구성</button><button data-op=\"browse\">드릴 보관함</button></div>\n  <div class=\"pw-work\">\n    <section id=\"pw-lib\" aria-label=\"드릴 보관함\">\n      <div class=\"pw-between pw-libhead\"><h2>드릴 보관함 <small id=\"pw-count\">75</small></h2><button data-op=\"fit\" aria-pressed=\"false\"></button></div>\n      <nav class=\"pw-scope\" aria-label=\"드릴 출처\">\n        <button data-op=\"shelf\" data-scope=\"basic\" aria-current=\"page\">기본 드릴</button>\n        <button data-op=\"shelf\" data-scope=\"personal\">개인 보관함</button>\n        <button data-op=\"shelf\" data-scope=\"team\">팀 보관함</button>\n      </nav>\n      <div class=\"pw-filter\">\n        <label><span id=\"pw-glass\"></span><input type=\"search\" placeholder=\"드릴 검색\" aria-label=\"드릴 이름과 목표 검색\" maxlength=\"60\"></label>\n        <button data-op=\"classify\" aria-haspopup=\"dialog\">분류 필터</button>\n      </div>\n      <div id=\"pw-applied\"></div>\n      <div id=\"pw-cards\"></div>\n      <div id=\"pw-pages\"></div>\n    </section>\n    <section id=\"pw-plan\" aria-label=\"하루 훈련 구성\"></section>\n  </div>\n  <div id=\"pw-toast\" role=\"status\" aria-live=\"polite\"></div>\n  <dialog id=\"pw-pop\" aria-labelledby=\"pw-pop-title\"></dialog>\n</div>\n";
document.body.append(wrapper.firstElementChild);
const root=document.getElementById('ps-drill-week');
root.hidden=true;
const $=q=>root.querySelector(q), $$=q=>[...root.querySelectorAll(q)];
const search=$('input[type=search]'),plan=$('#pw-plan'),pop=$('#pw-pop'),cards=$('#pw-cards');
const narrow=matchMedia('(max-width:680px)');
const html=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const attr=(name,value)=>` ${name}="${html(value)}"`;
const icons={
  light:'M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  dark:'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10Z',
  auto:'M4 4h16a2 2 0 0 1 2 2v10H2V6a2 2 0 0 1 2-2ZM12 16v4M8 20h8',
  filter:'M3 7h5m5 0h8M3 17h9m5 0h4M8 5h5v4H8zM12 15h5v4h-5z',
  training:'M10 3h4l5 17H5L10 3ZM8 10h8M6 16h12M3 21h18',
  calendar:'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h2m4 0h2M8 17h2',
  arrow:'M3 12h17M13 5l7 7-7 7',
  undo:'M3 10h11a7 7 0 0 1 7 7v2M9 4l-6 6 6 6', redo:'M21 10H10a7 7 0 0 0-7 7v2M15 4l6 6-6 6',
  left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',
  add:'M12 4v16M4 12h16', close:'M5 5l14 14M19 5 5 19',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  check:'M4 12l5 5L20 6',glass:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5 5',
  people:'M15 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1M12.5 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0M16 4q6 4 0 7M17 14q5 1 5 6',
  edit:'M4 16L16 4q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4',
  pointer:'M4 3l6 18 2.6-7.6L21 10 4 3M13 14l6 6',
  fit:'M4 8h15l-4-4m5 12H5l4 4M3 5v6m18 2v6',
  trash:'M3 6h18M6 7l1 14h10l1-14M9 6V3h6v3M10 10v7m4-7v7',
  copy:'M8 8h13v13H8zM4 16H3V3h13v1',cup:'M3 7h15v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM18 8h1a3 3 0 0 1 0 6h-1M6 3v1m5-1v1',
  pitch:'M2 5h20v14H2zM12 5v14M2 9h3v6H2m20 0h-3V9h3M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  moon:'M20 14a9 9 0 1 1-11-11 9 9 0 0 0 11 11Z',
  megaphone:'M3 9h5l12-5v15L8 15H3ZM8 9v6m-3 0 1 5h4l-1-4.6',
  sliders:'M3 6h4m4 0h10M3 18h10m4 0h4M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  drop:'M12 2v13m-5-5 5 5 5-5M4 15v5h16v-5'
};
function icon(k,s=16){
  const dots= k==='dots'?[[5,12],[12,12],[19,12]]:k==='grip'?[5,12,19].flatMap(y=>[[8,y],[16,y]]):[];
  return `<svg viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${dots.length?dots.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="1.8" stroke="none" fill="currentColor"/>`).join(''):`<path d="${icons[k]}"/>`}</svg>`;
}
// The catalogue is static content, fetched once on first use. Keep stable numeric
// identifiers in saved schedules even when a coach changes the title.
const book=[{title:'휴식 · 물 마시기',kind:'휴식',minutes:3,players:0}];
const possession=76;
let loaded;
async function catalogue(){
  if(!loaded)loaded=fetch('training-drills.json').then(r=>{
    if(!r.ok)throw Error('드릴 목록을 불러오지 못했어요.');
    return r.json();
  }).then(list=>{
    if(list.length!==possession-1)throw Error('드릴 목록을 다시 확인해 주세요.');
    list.forEach((item,index)=>{book[index+1]=item});
    ids.forEach(id=>exampleClasses.set(id,exampleClass(id)));
  }).catch(e=>{loaded=null;throw e});
  return loaded;
}
book[possession]={
  title:'4v4+3 점유',alias:'4v4+3 점유 게임',kind:'점유 게임',minutes:12,players:11,space:'30×24m',timing:'4분씩 3세트',
  purpose:'중립 선수 3명과 함께 압박을 벗어나 반대쪽까지 연결합니다.',
  setup:'4명씩 두 팀이 안에서 경기하고 중립 선수는 양쪽 끝과 중앙에 한 명씩 섭니다. 15명이면 나머지 4명은 다음 세트에 들어옵니다.',
  method:'공을 가진 팀은 중립 선수를 이용할 수 있습니다. 한쪽 끝에서 반대쪽 끝까지 연결하면 1점입니다. 공을 잃으면 즉시 압박합니다.',
  task:'공을 받기 전에 반대편을 확인하세요. 중앙이 막히면 중립 선수가 옆으로 움직여 패스 길을 여세요.',
  question:'가운데 길이 막히면 누가 움직여 다음 패스 길을 열 수 있을까요?',
  board:{red:[[15,20],[33,36],[13,64],[30,80]],blue:[[85,20],[67,36],[87,64],[70,80]],yellow:[[50,6],[50,50],[50,94]],passes:[[15,20],[50,6],[33,36],[50,50],[30,80],[50,94]],markers:[[0,0],[0,100],[100,0],[100,100]]},
  motion:[{to:9,cue:'첫 압박 끌어내기',moves:{5:[61,15]}},{to:2,cue:'반대 어깨로 받기',moves:{6:[48,30]}},{to:10,cue:'중앙 중립 선수 찾기',moves:{10:[41,55],7:[60,62]}},{to:4,cue:'세 번째 선수의 지원',moves:{4:[23,73]}},{to:11,cue:'반대쪽 끝까지 연결'}]
};
const names=['워밍업','메인 훈련','마무리'],week='월화수목금토일';
// Training bibs use the existing Studio swatches, independently of team kits.
const bibs=[['분홍','#f472b6'],['하늘','#38bdf8'],['노랑','#facc15'],['없음',''],['초록','#4ade80'],['주황','#fb923c']];
const bibShape='M-10 -17L-5 -18Q0 -8 5 -18L10 -17Q8 -8 14 -5L13 16Q0 19 -13 16L-14 -5Q-8 -8 -10 -17Z';
const order=[7,65,8,50,75,1,30,44,60,4,67,41,2,68,13,11];
const ids=[...new Set([...order,...Array.from({length:possession},(_,i)=>i+1)])];
const phaseOf=id=>({'워밍업':0,'미니게임':2,'마무리':2}[book[id].kind]??1);
const entry=(id,p=phaseOf(id),minutes=book[id].minutes)=>[id,minutes,p];
// A named block without a template keeps its own title and, when present, the source page.
const custom=-1;
book[custom]={title:'훈련 블록',kind:'훈련',minutes:0,players:0};
// Keep custom session labels and the names of imported files intact.
const rowTitle=r=>{
  const drill=book[r[0]],name=r[7]?.name;
  return !name||name===drill.alias?drill.title:name;
};
const isTextBlock=row=>row[0]===custom&&!row[7]?.source?.snap?.players?.some(p=>!p.coach)&&!row[4];
const momentKeys=['ao','do','dt','at','set'];
const gamePhases=['공격 조직','수비 조직','공격 → 수비 전환','수비 → 공격 전환','세트피스'];
const inferredPhases=d=>d.phases??({
  '패스와 이동':[0],'패스 후 지원 각도':[0],'패스와 지원':[0],'압박과 전환':[1,2],'공격 전개':[0],'마무리':[0]
}[d.title]||[]);
const phaseTags=d=>inferredPhases(d).map(i=>`<span>${gamePhases[i]}</span>`).join('')||'<span>＋ 국면 선택</span>';
const phaseText=d=>inferredPhases(d).map(i=>gamePhases[i]).join(' · ')||'국면 선택';
const defaultCount=id=>Number(book[id].timing?.match(/(\d+)(?:회|세트)/)?.[1])||1;
const rounds=row=>row[5]??(row[3]?3:row[1]%defaultCount(row[0])===0?defaultCount(row[0]):1);
const minutesEach=row=>row[1]/rounds(row);
const secOf=m=>Math.round(m*60);
const duration=m=>{const n=secOf(Math.abs(m));return (n<60&&n>0?'':Math.floor(n/60)+'분')+(n%60?n%60+'초':'')};
const timeText=row=>!row[1]?'시간 미정':row[0]?`${duration(minutesEach(row))} × ${rounds(row)}세트`:duration(row[1]);
const sum=items=>items.reduce((t,i)=>t+secOf(i[1]),0)/60;
const full=d=>sum(d.items);
const gap=d=>(secOf(d.goal)-secOf(full(d)))/60;
const label=d=>d.title||(d.items.length?'팀 훈련':'빈 일정');
const start=d=>{const [h,m]=d.start.split(':').map(Number);return h*60+m};
const hhmm=t=>{
  const s=secOf(t),m=Math.floor(s/60);
  return (m>=1440?'+'+Math.floor(m/1440)+'일 ':'')+[Math.floor(m/60)%24,m%60,...(s%60?[s%60]:[])].map(n=>String(n).padStart(2,'0')).join(':');
};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const clone=x=>JSON.parse(JSON.stringify(x));
let gesture=null,scene=0;
const sessionAt=(i,source=days)=>source[i].sessions?.[source[i].selected]??source[i];
const today=()=>sessionAt(active);
const dailyTotal=day=>day.sessions?.reduce((n,d)=>n+full(d),0)??0;
const dayFoot=day=>(day.sessions.length>1?day.sessions.length+'회 · ':'')+duration(dailyTotal(day));
const tabs=()=>{root.dataset.phone=ui;for(const b of $$('.pw-tabs button'))b.setAttribute('aria-pressed',String(b.dataset.op===(ui==='plan'?'session':'browse')))};
function state(){return {days,active}}
function announce(text,back=false){
  clearTimeout(toastTimer);
  const t=$('#pw-toast');t.textContent=text;
  if(back)t.insertAdjacentHTML('beforeend','<button data-op="undo">되돌리기</button>');
  toastTimer=setTimeout(()=>t.replaceChildren(),3300);
}
function resetView(){if(pop.open)pop.close();page=0;ui='plan';selectedPhase=null;filterFit=false;filters={};search.value='';$('#pw-toast').replaceChildren()}
// This view reads and writes only through process.html. Rows hold a private
// copy of a drill, referenced by player IDs, never by names or shirt numbers.
const nativeShell=()=>window;
const nativeBoard=()=>document.getElementById('fBoard')?.contentWindow;
const calendar=()=>document.getElementById('fProcess')?.contentWindow?.PSWeekLink;
const previousLineups=new Map();
let bridge,snapshot,persisted,pending=Promise.resolve(),version=0;
let days=[],active=0,filterFit=false,page=0,selectedPhase=null,ui='plan',undo=[],redo=[],toastTimer;
const dayText=i=>{const [,m,d]=days[i].date.split('-');return Number(m)+'월 '+Number(d)+'일 ('+week[i]+')'};
const shortDay=i=>dayText(i);
const rosterFor=d=>d.members.map(id=>{
  const p=d.roster.find(item=>item.id===id);
  if(!p||p.status!=='ok')throw Error('가용 선수를 다시 확인해 주세요.');
  return [p.no,p.name,p.id,p.gk];
});
function loadRows(s){
  s.members=s.roster.filter(p=>p.status==='ok').map(p=>p.id);s.players=s.members.length;
  s.phases=momentKeys.flatMap((k,i)=>s.topics.includes('m:'+k)?[i]:[]);
  s.items=s.rows.map(({name,theme,source:original,stage=1})=>{
    const source=original||{};
    const {trainingPlan:spec,...content}=source;
    const id=spec&&Number.isInteger(spec.id)&&book[spec.id]?spec.id:custom;
    const count=Math.max(1,Math.min(20,Math.trunc(+source.sets)||1));
    const seconds=(+source.minutes||0)*60+(+source.secs||0);
    const row=[id,seconds*count/60,[0,1,2].includes(spec?.stage)?spec.stage:stage,spec?.lineup||null,spec?.design||null,count,
      spec?.updated||null,{name,theme,source:content}];
    if(!spec)row[7].legacy={seconds,count,stage,empty:original===null};
    if(row[3]&&Array.isArray(spec?.members)){
      resizeRoster(row,spec.members,s.members);
      const l=decodeLineup(row[3],s.players);
      if(l&&l.sets.length!==count){resizeSets(l,count,s.players);row[3]=encodeLineup(l)}
    }
    return row;
  });
  delete s.rows;
}
function serialize(row,members){
  const sec=secOf(minutesEach(row)),source={...row[7]?.source,minutes:Math.floor(sec/60),secs:sec%60,sets:rounds(row)};
  const design=row[4],prior=row[7]?.legacy;
  // A sibling edit must not fill empty fields or relabel a native session row.
  if(prior&&prior.seconds===sec&&prior.count===rounds(row)&&row[2]===prior.stage&&!row[3]&&!design){
    return {name:row[7].name,theme:row[7].theme,source:prior.empty?null:row[7].source};
  }
  if(design){
    const snap=design.scenes?.[0]?.snap||design.frames?.[0]?.snap;
    if(snap)source.snap=snap;
    // The edited entry owns its scenes. Retain the reference to the library
    // for attribution without writing changes back to it.
    delete source.thumb;
    if(source.fromLib)delete source.page;
  }
  source.trainingPlan={id:row[0],stage:row[2],lineup:row[3]||null,design:design||null,
    members:row[3]?members:[],updated:row[6]||0};
  return {name:rowTitle(row),theme:row[7]?.theme||'',source};
}
function showWeek(at,slot){
  snapshot=bridge.read();readOverrides();days=clone(snapshot.week);active=at??snapshot.active;
  for(const d of days){
    if(d.type)continue;
    d.selected=0;
    d.sessions.forEach(s=>{s.key=s.slot??('S'+crypto.randomUUID().replaceAll('-','').slice(0,12));loadRows(s)});
  }
  if(slot!=null){
    const matches=(days[active]?.sessions||[]).filter(s=>s.slot===slot);
    if(matches.length!==1)throw Error('선택한 세션이 변경되었거나 현재 일정 필터에 없습니다. 일정을 확인해 주세요.');
    days[active].selected=days[active].sessions.indexOf(matches[0]);
  }
  persisted=clone(days);undo=[];redo=[];version++;resetView();
  $('.pw-period h2').textContent=days[0].date.slice(0,4)+'년 '+dayText(0)+' – '+dayText(6);
  $('.pw-brand span').textContent=window.PSSync.activeWsObj().name||'우리 팀';
  root.hidden=false;root.scrollTop=0;render();
}
function remember(){
  const proposed=clone(days),run=version;
  const apply=async()=>{
    if(run!==version)throw Error('일정을 다시 열어 주세요.');
    const changes=[];
    for(const [i,d] of proposed.entries())for(const [j,s] of (d.sessions||[]).entries()){
      if(equal(s.items,persisted[i].sessions[j].items))continue;
      const slot=snapshot.week[i].sessions[j].slot;
      changes.push({i,slot,newSlot:s.key,start:s.start,members:s.members,rows:s.items.map(r=>serialize(r,s.members))});
    }
    if(!changes.length)return;
    const next=await bridge.write(snapshot,changes);
    if(run!==version)return;
    snapshot=next;persisted=proposed;
    announce('일정에 저장했어요.',true);
  };
  pending=pending.then(apply);
  pending.catch(err=>{
    if(run!==version)return;
    version++;days=clone(persisted);undo=[];redo=[];pending=Promise.resolve();
    render();announce(err.message||'저장에 실패했어요. 일정을 다시 확인해 주세요.');
  });
  return pending;
}
function closeView(){
  if(pop.open)pop.close();
  root.hidden=true;endDrag();setShelf('basic');search.value='';
}
async function openCalendar(mode){
  try{
    await pending;bridge.current(snapshot);
    closeView();bridge.range(mode,active);
  }catch(e){announce(e.message)}
}
async function openStudio(mode){
  await pending;closeView();
  if(mode==='vault')document.getElementById('psTrainBtn')?.click();
}
async function fillSession(i,focus,create=false){
  try{
    await pending;bridge.current(snapshot);
    const d=sessionAt(i);
    if(d.type)return openCalendar('day');
    closeView();
    bridge.fill(snapshot,i,d.slot??snapshot.week[i].sessions[days[i].selected].slot,create,focus);
  }catch(e){root.hidden=false;announce(e.message)}
}
const edit=create=>fillSession(active,'',!!create);
async function calendarAt(date,team){
  await pending;
  if(!calendar()||document.body.dataset.psApp!=='process')window.__psShowApp('process');
  const link=await wait(()=>calendar());
  if(!link.owner()||(team&&window.PSSync.activeWsObj()?.id!==team))throw Error('팀 일정 편집 권한을 확인해 주세요.');
  bridge=link;
  let at;
  if(date){
    const first=link.read().week[0].date;
    const offset=Math.round((Date.parse(date)-Date.parse(first))/86400000);
    if(Number.isFinite(offset)){at=((offset%7)+7)%7;link.go(Math.floor(offset/7),at)}
  }
  return at;
}
async function enter(date,slot){
  await catalogue();
  const at=await calendarAt(date);
  showWeek(at,slot);
}
window.PSPlanner={open:(date,slot)=>enter(date,slot).catch(e=>window.alert(e.message)),
  async notes(id){
    if(!Number.isInteger(id)||id<=0)return {};
    if(!book[id])await catalogue();
    const {method,task}=book[id]||{};
    return {method,task};
  },
  async setSessionStatus(change){
    await pending;
    // Load the calendar owner without switching views or moving its date cursor.
    if(!window.psEnsureCalendarFrame())throw Error('팀 일정을 다시 확인해 주세요.');
    const link=await wait(calendar);
    return link.setSessionStatus(change);
  },
  async session(date,slot,focus,player,team){
    const i=await calendarAt(date,team);
    const snap=bridge.read(),day=snap.week[i];
    if(snap.team!==team||day?.date!==date||day.sessions?.filter(s=>s.slot===slot).length!==1)
      throw Error('선택한 세션이 변경되었거나 현재 일정 필터에 없습니다. 일정을 확인해 주세요.');
    bridge.fill(snap,i,slot,false,focus,player);
  },
  async roster(date,slot){
    await enter(date,slot);await fillSession(active,'roster');
  }};
window.addEventListener('ps-auth-state',()=>{
  if(snapshot&&bridge?.owner()!==snapshot.key){
    previousLineups.clear();version++;pending=Promise.resolve();root.hidden=true;undo=[];redo=[];days=[];snapshot=null;persisted=null;
    if(pop.open)pop.close();document.getElementById('pw-classify')?.close();
    plan.replaceChildren();cards.replaceChildren();shelfOwner='';vaultRequest++;
    for(const id of vaultIds)delete book[id];vaultIds=[];
    shelfScope='basic';nativeBoard()?.PSLinked?.cancel?.();
  }
});
function commit(change,msg){
  const prev=clone(state());change();
  if(equal(prev,state())){render();return}
  undo.push(prev);if(undo.length>20)undo.shift();redo=[];
  if(pop.open)pop.close();
  render();const result=remember();if(msg)announce(msg,true);return result;
}
function goHome(){return openCalendar('week')}
function history(from,to,msg){
  if(!from.length)return;
  to.push(clone(state()));
  ({active,days}=from.pop());resetView();render();remember();announce(msg);
}
function changeDay(i){
  active=i;selectedPhase=null;page=0;filterFit=false;ui='plan';
  $('#pw-toast').replaceChildren();render();
}

function targetPhase(id){return selectedPhase??phaseOf(id)}
function insert(d,row,pos){
  if(row[3]&&today()!==d){
    resizeRoster(row,today().members,d.members);
  }
  const idx=d.items.findIndex(r=>r[2]>row[2]);
  d.items.splice(pos??(idx<0?d.items.length:idx),0,row);
}
function put(id,day=active,p=targetPhase(id),before=null,from=null,session=days[day].selected){
  const d=days[day].sessions?.[session]??days[day],moving=from!==null;
  if(d.type){announce(d.type==='match'?'경기일에는 드릴을 배치할 수 없어요.':'휴식일에는 드릴을 배치할 수 없어요.');return}
  if(d.items.length>=24&&!(moving&&today()===d)){announce('한 세션에 24개까지 배치할 수 있어요.');return}
  const src=book[id];
  if(!moving&&src?.vault&&src.vault.owner!==vaultContext()){announce('보관함을 다시 열어 주세요.');return}
  const row=moving?[...today().items[from]]:src.vault?copyVaultRow(src,p):entry(id,p);
  const warning=book[id].players>d.players;
  const verb=moving?'이동':'추가';
  commit(()=>{
    if(moving){
      today().items.splice(from,1);
      if(today()===d&&before!==null&&before>from)before--;
    }
    row[2]=p;insert(d,row,before);
    if(today()!==d){page=0;filterFit=false}
    days[day].selected=session;
    active=day;ui='plan';selectedPhase=null;
  },`${shortDay(day)} ${names[p]}에 ${row[1]}분 ${verb}${warning?' · 인원 확인 필요':''}`);
  return row;
}
function scheduleButtons(){
  $('#pw-days').innerHTML=days.map((day,i)=>{
    const d=sessionAt(i);
    const phases=d.type?[]:inferredPhases(d);
    const empty=!d.type&&d.slot===null&&!d.title&&!d.items.length&&!phases.length&&day.sessions.length===1;
    const heading=phases.length?gamePhases[phases[0]]+(phases.length>1?' +'+(phases.length-1):''):label(d);
    const detail=dayText(i)+' · '+(phases.length?phaseText(d)+' · ':'')+label(d);
    const type=d.type||(empty?'free':'training');
    const foot=empty?'＋ 추가':type==='match'?(narrow.matches?'경기':d.start):type==='rest'?(narrow.matches?'휴식':'훈련 없음'):dayFoot(day);
    return `<button class="pw-day" data-op="day" data-day="${i}" data-type="${type}" aria-pressed="${active===i}"${attr('aria-label',detail+' '+foot)}${attr('data-tooltip',detail)}>
      <span class="pw-daynum">${week[i]} <b>${Number(day.date.slice(-2))}</b>${active===i?icon('check',15):empty?'':'<i></i>'}</span>
      <strong class="${empty?'pw-free':''}">${html(heading)}</strong><small>${foot}</small>
    </button>`;
  }).join('');
  $('#pw-tip').innerHTML=narrow.matches?'세션을 선택하고 드릴 추가':icon('pointer',14)+'드릴을 날짜, 세션, 훈련 단계에 놓으면 편집이 열려요';
  $('.pw-ops [data-op=undo]').disabled=!undo.length;
  $('.pw-ops [data-op=redo]').disabled=!redo.length;
}
function daily(){
  const d=today();
  renderSessions();
  if(d.type){
    const match=d.type==='match';
    plan.innerHTML=`<div class="pw-empty">${icon(match?'pitch':'moon',36)}<h3>${dayText(active)} · ${html(d.title)}</h3>
      ${html(dayDescription(d))}<button class="pw-ok" data-op="fill">일정 확인</button>
      <button data-op="backTraining">훈련일로 돌아가기</button></div>`;return;
  }
  const total=full(d),left=gap(d),end=hhmm(start(d)+total);
  const amounts=names.map((_,i)=>sum(d.items.filter(r=>r[2]===i)));
  const count=d.items.filter(r=>r[0]).length,rest=total-sum(d.items.filter(r=>r[0]));
  let stamp=start(d);
  const sections=names.map((name,p)=>{
    const items=d.items.map(([id,min,k],j)=>{
      if(k!==p)return '';
      const clock=hhmm(stamp);stamp+=min;
      const b={...book[id],title:rowTitle(d.items[j])};
      if(id===custom)b.players=bridge.needed(b.title);
      const warn=d.players<b.players;
      const row=d.items[j],special=id===possession,configured=decodeLineup(row[3],d.players);
      const status=configured?(configured.sets.every(s=>!s.includes(null))?'배치 저장됨':'배치 중'):'선수 배치';
      return `<div class="pw-item${special?' pw-possession':''}" data-row="${j}" data-src="${id}">
        <button class="pw-grab" data-op="modify"${attr('aria-label',b.title+' 순서 변경')}>${icon('grip',15)}</button>
        <time class="pw-tm">${clock}</time>
        <button class="pw-name" data-op="${id?'lineup':'modify'}">${!id?icon('cup',15):''}<span>${html(b.title)}${warn?` <small class="pw-warn">${b.players}명 필요</small>`:''}${id?`<small class="${special?'pw-direct':'pw-drill-edit'}">${special||configured?status+' · ':''}${isTextBlock(row)?'이름 · 구성 편집':'세부 편집'} ${icon('right',12)}</small>`:''}</span></button>
        <div class="pw-min">
          <label><input type="number" name="minutes" inputmode="numeric" min="0" max="240" value="${Math.floor(secOf(minutesEach(row))/60)}"${attr('aria-label',b.title+' 세트당 시간(분)')}>분</label>
          ${id&&secOf(minutesEach(row))%60?`<label class="pw-sec"><input type="number" name="secs" min="0" max="59" inputmode="numeric" value="${secOf(minutesEach(row))%60}" aria-label="세트당 초">초</label>`:''}
          ${id?`<span>×</span><label><input type="number" name="sets" inputmode="numeric" min="1" max="20" value="${rounds(row)}"${attr('aria-label',b.title+' 세트 수')}>세트</label><output>${min?'총 '+duration(min):'시간 미정'}</output>`:''}
        </div>
        <button data-op="modify" class="pw-more"${attr('aria-label',b.title+' 이동·복사·삭제')}>${icon('dots',16)}</button>
      </div>`;
    }).join('');
    const drop=!items||p===1;
    return `<section class="pw-group" data-p="${p}" aria-label="${name}">
      <div class="pw-grouphead"><h3>${name} <small>${duration(amounts[p])}</small></h3>
      ${items?`<button data-op="choose" aria-label="${name}에 드릴 추가">${icon('add',14)}추가</button>`:''}</div>
      ${items}${drop?`<button class="pw-drop" data-op="choose">${icon(narrow.matches?'add':'drop',16)}${narrow.matches?'보관함에서 추가':selectedPhase===p?'보관함에서 드릴 선택 중':'여기에 드릴 놓기'}</button>`:''}
    </section>`;
  }).join('');
  const remaining=left===0?'목표 달성':duration(left)+(left>0?' 남음':' 초과');
  plan.innerHTML=`<div class="pw-summary"><div>
    <button class="pw-phase-tags" data-op="phases" aria-label="경기 국면 수정">${phaseTags(d)}</button>
    <div class="pw-title"><h2>${html(d.title||'팀 훈련')}</h2><button data-op="edit" aria-label="훈련 주제, 시간, 인원 수정" data-tooltip="훈련 설정">${icon('edit',15)}</button></div>
    <div class="pw-info"><span>${shortDay(active)}</span><span>${icon('clock',14)} ${d.start} – ${end}</span><span>${icon('people',15)} 가용 ${d.players}명</span></div></div>
    <div class="pw-tally" aria-live="polite"><strong>${Number.isInteger(total)?total:duration(total)}</strong> / ${d.goal}분<b class="${left<0?'pw-over':''}">${remaining}</b></div></div>
    ${sessionDetails(d)}${positionalRoster(d)}
    <div class="pw-track" role="img" aria-label="${names.map((s,i)=>s+' '+duration(amounts[i])).join(', ')}">${amounts.map((n,i)=>n?`<i data-p="${i}" style="flex:${n}"></i>`:'').join('')}${left>0?`<i style="flex:${left}"></i>`:''}</div>
    ${sections}
    <div class="pw-footer"><span>드릴 <b>${count}개</b> · 휴식 <b>${duration(rest)}</b></span><button data-op="break">${icon('cup',15)} 휴식 추가</button></div>`;
}

// Training diagrams use the player numbers and coordinates from each practice.
function pitch(id,step=-1){
  if(book[id].vault)return vaultImage(book[id].vault.page);
  const b=book[id].board;
  const large=step>=0;
  const players=['red','blue','yellow'].flatMap(team=>(b[team]||[]).map(pt=>({team,pt})));
  const xy=([x,y])=>[29+2.62*x,24+1.5*y];
  const dots=a=>a.map(pt=>xy(pt).join(',')).join(' ');
  let route=b.passes||[],balls=b.balls||[1],owner=1;
  for(const frame of book[id].motion.slice(0,Math.max(0,step))){
    const source=players[owner-1]?.pt;
    for(const [k,pt] of Object.entries(frame.moves||{}))if(players[k-1])players[k-1].pt=pt;
    owner=frame.to;
    const target=frame.mark||players[owner-1]?.pt;
    route=source&&target&&!frame.restart?[source,target]:[];
    balls=(frame.balls||[owner]).map(x=>x??owner);
    if(frame.mark)balls=[frame.mark];
  }
  const kit=(b.equipment||[]).concat((b.markers||[]).map(([x,y])=>['cone',x,y]));
  const zone=(b.lines||[]).map(a=>a==='circle'
    ?'<ellipse cx="160" cy="99" rx="131" ry="75" stroke="var(--snow)" stroke-opacity=".85" stroke-width="1.7" fill="none"/>'
    :`<polyline points="${dots(a)}" stroke="var(--snow)" stroke-opacity=".76" stroke-width="1.6" fill="none"/>`).join('');
  const equipment=kit.map(([type,x,y,angle=0])=>{
    let form='';
    if(type==='minigoal'||type==='goalH'){
      const h=type==='goalH'?43:25;
      form=`<path d="M0 ${-h/2}h${x>=50?12:-12}v${h}H0Z" fill="var(--snow)" fill-opacity=".22" stroke="var(--snow)" stroke-width="2.2"/>`;
    }else if(type==='ladder')form='<path d="M-14-4H14V4H-14ZM-9-4V4M-3-4V4M3-4V4M9-4V4" fill="none" stroke="#ffd158" stroke-width="1.7"/>';
    else if(type==='pole'||type==='dummy')form='<rect x="-3" y="-9" width="6" height="18" rx="2" fill="#ffe065" stroke="#9b7321"/>';
    else if(type==='hurdle')form='<path d="M-8 4v-8H8v8" stroke="#ffd158" stroke-width="3" fill="none"/>';
    else form='<path d="M0-4.5 4 3H-4Z" fill="#ffc254" stroke="#fbefb9" stroke-width=".8"/>';
    return `<g transform="translate(${xy([x,y])}) rotate(${angle})">${form}</g>`;
  }).join('');
  const r=large?7.4:9;
  const marks=players.map(({pt,team},i)=>{
    const [x,y]=xy(pt);
    if(id===possession){
      const color=bibs[{red:0,blue:1,yellow:2}[team]][1];
      return `<g transform="translate(${x},${y})"><circle cy="1" r="11" fill="#fff"/><path d="${bibShape}" transform="scale(.53)" fill="${color}" stroke="#203741" stroke-width="1.4"/>${large?`<text y="4" text-anchor="middle" font-weight="750" font-size="9" fill="#081c22">${i+1}</text>`:''}</g>`;
    }
    const color=({red:'#ff6157',blue:'#39a2ff',yellow:'#ffda58'})[team];
    const gk=b.keepers?.includes(i+1);
    return `<g transform="translate(${x},${y})"><circle cy="2" r="${r+1.4}" fill="#0d291f" opacity=".35"/><circle r="${r}" fill="${color}" stroke="var(--snow)" stroke-width="${large?1.4:2.3}"/>${large?`<text y="3" text-anchor="middle" font-size="9" font-weight="750" fill="#081c22">${gk?'G':i+1}</text>`:''}</g>`;
  }).join('');
  const footballs=balls.map(k=>{
    const pt=Array.isArray(k)?k:players[k-1]?.pt;if(!pt)return '';
    const [x,y]=xy(pt);
    return `<g transform="translate(${x+(Array.isArray(k)?0:r+3)},${y-4})"><circle r="4.7" fill="#fff" stroke="#16352b" stroke-width="1.4"/><circle r="1.9" fill="#1b2622"/></g>`;
  }).join('');
  const arrows=route.slice(1).map((pt,i)=>{
    const [x,y]=xy(route[i]),[tx,ty]=xy(pt),l=Math.hypot(tx-x,ty-y);
    if(l<r*2+3)return '';
    return `<g transform="translate(${x} ${y}) rotate(${Math.atan2(ty-y,tx-x)*180/Math.PI})"><path d="M${r} 0H${l-r-1}" stroke="var(--snow)" stroke-width="2" stroke-dasharray="6 3"/><path d="M${l-r-1} 0l-7-4v8Z" fill="var(--snow)"/></g>`;
  }).join('');
  return `<svg class="pw-diagram" viewBox="0 0 320 198" aria-hidden="true">
    <rect width="320" height="198" fill="#227758"/>
    <path d="M20 0v198M100 0v198M180 0v198M260 0v198" stroke="#2c8965" stroke-width="40"/>
    <rect x="29" y="24" width="262" height="150" fill="none" stroke="var(--snow)" stroke-opacity=".62" stroke-width="1.7"/>
    ${zone}${equipment}${arrows}${marks}${footballs}</svg>`;
}
const query=s=>s.toLowerCase().replace(/\s/g,'').replace(/(\d)vs?\.?(?=\d)/g,'$1대');
// A drill may span multiple moments. Keep these labels independent of the
// persisted phase indices and warm-up/main/finish order of a scheduled session.
const facets={
  moment:['경기 국면',['공격 조직','수비 전환','수비 조직','공격 전환','세트피스']],
  form:['훈련 형태',['워밍업','론도','드릴','포지션 게임','포제션 게임','소규모 게임','전술 리허설','실전 게임']],
  goal:['훈련 목적',['팀 전술','피지컬','IDP','준비·회복']],
  target:['훈련 대상',['개인','포지션 그룹','라인','팀 전체']],
  space:['공간',['20m 이하','21~35m','36m 이상','하프 코트','페널티 구역']],
  keeper:['골키퍼',['없음','1명','2명 이상']],
  posts:['골대',['없음','미니 골대','정규 골대']],
  effort:['강도',['낮음','보통','높음']],
  age:['연령',['U6','U8','U10','U12','U15','U18','성인']]
};
const facetKeys=Object.keys(facets);
const noGoal='없음';
const classKey=()=>'ps_drill_facets_v1:'+vaultContext();
let filters={},overrides={};
function readOverrides(){
  overrides={};
  try{if(vaultContext())overrides=JSON.parse(localStorage.getItem(classKey())||'{}')||{}}catch{}
}
const normalizeClass=obj=>Object.fromEntries(facetKeys.map(key=>
  [key,facets[key][1].filter(v=>Array.isArray(obj?.[key])&&obj[key].includes(v))]));
const keeperLabel=n=>facets.keeper[1][Math.min(n,2)];
function spaceLabel(space){
  if(space.includes('하프 코트'))return '하프 코트';
  if(space.includes('페널티'))return '페널티 구역';
  const length=Math.max(...space.match(/\d+/g).map(Number));
  return facets.space[1][length<=20?0:length<=35?1:2];
}
// Demonstration tags for the supplied exercises. Use the diagram for equipment
// counts, and let coaches revise the suggested coaching and age tags.
function exampleClass(id){
  const b=book[id],is=(...list)=>list.includes(id);
  const moment=[];
  if(!is(1,2,4,7,8,13,16,21,23,30,31,37,41,44,48,50,51,58,60,62,65,67,68,75))moment.push('공격 조직');
  if(is(4,7,8,21,23,30,41,44,48,51,62,65,76))moment.push('수비 전환');
  if(is(1,4,7,31,37,48,58,65,70))moment.push('수비 조직');
  if(is(2,8,13,16,21,23,31,36,41,50,53,60,62,67,68,75))moment.push('공격 전환');
  const form=({'패스':'드릴','마무리':'드릴','점유 게임':'포제션 게임','전환 게임':'소규모 게임','미니게임':'소규모 게임','공격 전개':'전술 리허설'})[b.kind]||b.kind;
  const forms=[form];
  if(is(14,18,33,41,47,54,57,69,72))forms.push('포지션 게임');
  if(is(10,17,53))forms.push('포제션 게임');
  if(is(17,53,54))forms.push('실전 게임');
  const warm=form==='워밍업',personal=is(5,12,15,18,19,20,23,26,27,29,32,34,35,38,39,45,46,49,52,55,57,61,63,64);
  const goal=[warm?'준비·회복':personal?'IDP':'팀 전술'];
  if(is(4,16,21,23,37,42,44,50,51,52,55,62,68))goal.push('피지컬');
  if(is(6,15,20,26,27,29,38,39,52,59))goal.push('IDP');
  const target=[personal?'개인':is(8,10,11,13,17,28,43,44,48,50,53,54,66,67,69,72,73,75,76)?'팀 전체':'포지션 그룹'];
  if(is(1,9,14,24,25,31,33,40,43,54,58,59,68,69,71,72,74))target.push('라인');
  if(is(18,19,34,35,45,57,76))target.push('포지션 그룹');
  const equipment=b.board.equipment||[],posts=[];
  if(equipment.some(([k])=>k==='minigoal'))posts.push('미니 골대');
  if(equipment.some(([k])=>/^goal/.test(k)))posts.push('정규 골대');
  const effort=warm&&id!==44?'낮음':form==='소규모 게임'||is(4,7,8,16,21,30,41,44,48,53,65,67,68,75)?'높음':'보통';
  const start=is(39)?0:is(15,26,27,38,52)?1:warm||is(11,12,23,28,37,46,49,56,58,61,63)?2:
    is(14,24,25,33,41,43,50,54,57,59,68,69,72,74)?4:3;
  return normalizeClass({moment,form:forms,goal,target,effort:[effort],age:facets.age[1].slice(start),
    keeper:[keeperLabel((b.board.keepers||[]).filter(Boolean).length)],posts:posts.length?posts:[noGoal],space:[spaceLabel(b.space)]});
}
const exampleClasses=new Map();
function drillClass(id){
  if(book[id].vault)return book[id].vault.info;
  const b=book[id],base=exampleClasses.get(id),saved=overrides[id];
  const info=saved?normalizeClass({...base,...saved}):base;
  return {...info,players:b.players,minutes:b.minutes,space:base.space,keeper:base.keeper,posts:base.posts};
}
const classTags=info=>facetKeys.flatMap(key=>info[key].map(v=>
  ['space','keeper','posts','effort'].includes(key)?facets[key][0]+' '+v:v));
function matchesClass(info,f){
  return (!f.players||info.players>0&&info.players<=f.players)&&(!f.minutes||info.minutes>0&&info.minutes<=f.minutes)&&
    facetKeys.every(k=>!f[k]?.length||f[k].some(v=>info[k].includes(v)));
}
function filterLabels(f){
  const labels=[];
  for(const key of ['players','minutes',...facetKeys]){
    if(!f[key])continue;
    if(key==='players'||key==='minutes')labels.push([key,f[key],f[key]+(key==='players'?'명 이하':'분 이내')]);
    else for(const v of f[key])labels.push([key,v,['keeper','posts','effort'].includes(key)?facets[key][0]+' '+v:v]);
  }
  return labels;
}
function classificationSummary(id){
  const info=drillClass(id);
  return `<div class="pw-between"><h4>훈련 분류</h4><button data-op="class-edit">${icon('edit',14)}분류 수정</button></div>
    <dl>${['moment','form','goal','target','age'].map(k=>`<dt>${facets[k][0]}</dt><dd>${info[k].join(' · ')||'미지정'}</dd>`).join('')}
    <dt>훈련 조건</dt><dd>골키퍼 ${info.keeper[0]} · ${info.posts[0]===noGoal?'골대 없음':info.posts.join(' · ')} · 강도 ${info.effort[0]||'미지정'}</dd></dl>`;
}
const namesForMoment={ao:'공격 조직',do:'수비 조직',dt:'수비 전환',at:'공격 전환',set:'세트피스'};
const draftMoments=draft=>[...new Set((draft.gmPhases||[]).map(key=>namesForMoment[key.split('_')[1]]).filter(Boolean))];
const tagSet=new Set(classTags(Object.fromEntries(facetKeys.map(k=>[k,facets[k][1]]))));
function trainingInfo(draft,roster){
  const tags=new Set(draft.tags||[]);
  const info=Object.fromEntries(facetKeys.map(k=>[k,facets[k][1].filter(option=>
    tags.has(['space','keeper','posts','effort'].includes(k)?facets[k][0]+' '+option:option))]));
  info.moment.push(...draftMoments(draft));
  if(draft.rpe)info.effort=[draft.rpe<=3?'낮음':draft.rpe<7?'보통':'높음'];
  if(!info.keeper.length&&roster?.gk!=null)info.keeper=[keeperLabel(+roster.gk||0)];
  const players=(+roster?.gk||0)+(+roster?.field||0);
  return {...normalizeClass(info),players,minutes:(+draft.minutes||0)*(+draft.sets||1)};
}
window.PWTraining={
  vaultContext,vaultSource,folderScopes,vaultImage,
  async useFile(scope,title){
    await enter();
    ui='library';tabs();
    await setShelf(scope);
    if(shelfScope===scope){search.value=title;reloadList();$('#pw-lib').scrollIntoView({block:'nearest'})}
  },
  info:trainingInfo,
  search(text,criteria){
    const q=query(text);
    return [possession,...ids.filter(id=>id!==possession)].filter(id=>{
      const b=book[id],info=drillClass(id);
      return matchesClass(info,criteria)&&(!q||drillKeywords(b,info).includes(q));
    });
  },
  card(id){
    const {title,players,minutes}=book[id];
    return {id,title,players,minutes,info:drillClass(id),diagram:pitch(id)};
  },
  filter(initial,count,apply){openClasses({initial,count,apply})},
  labels:f=>filterLabels(f).map(row=>row[2]),
  view:id=>preview(id,true),
  async schedule(id){
    await enter();setShelf('basic');ui='library';search.value=book[id].title;tabs();reloadList();
    $('#pw-lib').scrollIntoView({block:'nearest'});
  },
  edit(draft,roster,done){
    const initial=trainingInfo(draft,roster),locked=draftMoments(draft);
    openClasses({title:draft.name||'현재 훈련',initial,locked,apply:values=>{
      const cleaned=normalizeClass(values);
      // More precise subphases and RPE are owned by the native editor.
      cleaned.moment=cleaned.moment.filter(v=>!locked.includes(v));
      const effort=cleaned.effort[0];
      if(effort&&effort!==initial.effort[0])draft.rpe=({'낮음':3,'보통':5,'높음':8})[effort];
      cleaned.effort=[];
      draft.tags=[...(draft.tags||[]).filter(t=>!tagSet.has(t)),...classTags(cleaned)];
      done();
    }});
  }
};
function filterDrills(){
  openClasses({initial:filters,count:f=>matchingDrills(f).length,apply:f=>{filters=f;reloadList()}});
}
function editClass(id){
  const b=book[id];
  openClasses({title:b.title,initial:drillClass(id),defaults:exampleClasses.get(id),fixedSpace:b.space,apply:value=>{
    const next={...overrides,[id]:normalizeClass(value)};
    if(!vaultContext())return;
    localStorage.setItem('ps_drill_facets_v1:'+vaultContext(),JSON.stringify(next));
    overrides=next;
    $('#pw-class-summary').innerHTML=classificationSummary(id);
    reloadList();
  }});
}
// The same form is used above the planner, the native editor and the session sheet.
function openClasses({initial={},count,apply,title,defaults,fixedSpace,locked=[]}){
  const filtering=!!count;
  const dialog=document.createElement('dialog');
  dialog.id='pw-classify';dialog.setAttribute('aria-labelledby','pw-class-heading');
  const group=(key,condition=false)=>{
    const [name,options]=facets[key];
    return `<fieldset data-class="${key}" class="${condition?'pc-condition':''}"><legend>${name}</legend><div>${options.map(v=>
      `<button type="button" data-option="${v}" aria-pressed="false"${locked.includes(v)?' disabled title="훈련 설계에서 고른 세부 국면"':''}>${v}</button>`).join('')}</div></fieldset>`;
  };
  const fixed=!!fixedSpace;
  dialog.innerHTML=`<form>
    <header><div><h2 id="pw-class-heading">${filtering?'훈련 분류 필터':'훈련 분류'}</h2>
      <p>${filtering?'같은 기준에서는 하나만 맞아도 돼요. 다른 기준은 모두 적용해요.':html(title)}</p></div>
      <button type="button" aria-label="닫기" data-close>${icon('close',19)}</button></header>
    <div class="pc-scroll">
      ${['moment','form','goal','target'].map(k=>group(k)).join('')}
      ${locked.length?'<small>훈련 설계에서 고른 세부 국면은 해당 화면에서 해제할 수 있어요.</small>':''}
      <section class="pc-limits"><h3>훈련 조건</h3>
        ${filtering?`<div class="pc-numbers">
          <label>인원 <input name="players" type="number" inputmode="numeric" min="1" max="100" placeholder="전체">명 이하</label>
          <label>시간 <input name="minutes" type="number" inputmode="numeric" min="1" max="720" placeholder="전체">분 이내</label></div>`:
          `<div class="pc-readout">${[initial.players&&'인원 '+initial.players+'명',initial.minutes&&'시간 '+duration(initial.minutes),fixedSpace&&'공간 '+html(fixedSpace),
          fixed&&'골키퍼 '+initial.keeper[0],fixed&&(initial.posts[0]===noGoal?'골대 없음':initial.posts.join(' · '))].filter(Boolean).join(' · ')}</div>`}
        ${fixed?'':group('space',true)+'<small>공간은 긴 변의 길이를 기준으로 나눠요.</small>'+group('keeper',true)+group('posts',true)}
        ${group('effort',true)}
      </section>
      ${group('age')}
    </div>
    <footer><button type="button" data-reset>${defaults?'예시로 복원':'초기화'}</button><small role="status"></small>
      <button type="submit" data-apply>${filtering?'결과 보기':fixed?'분류 저장':'적용'}</button></footer>
    </form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'),buttons=[...form.querySelectorAll('[data-option]')];
  const output=form.querySelector('[data-apply]'),status=form.querySelector('[role=status]');
  const read=()=>{
    const value={};
    for(const button of buttons)if(button.ariaPressed==='true'){
      const key=button.closest('fieldset').dataset.class;
      (value[key]??=[]).push(button.dataset.option);
    }
    if(filtering)for(const field of form.querySelectorAll('input'))if(field.value)value[field.name]=field.valueAsNumber;
    return value;
  };
  const refresh=()=>{
    if(!filtering)return;
    const f=read(),n=count(f),total=filterLabels(f).length;
    status.textContent=total?total+'개 선택':'';
    output.textContent=n+'개 결과 보기';
  };
  const showValues=v=>{
    for(const button of buttons)button.ariaPressed=String(button.disabled||!!v[button.closest('fieldset').dataset.class]?.includes(button.dataset.option));
    for(const input of form.querySelectorAll('input'))input.value=v[input.name]||'';
    refresh();
  };
  form.onclick=e=>{
    const btn=e.target.closest('button');if(!btn)return;
    if(btn.hasAttribute('data-close'))return dialog.close();
    if(btn.hasAttribute('data-reset'))return showValues(defaults||{});
    if(!btn.dataset.option)return;
    const field=btn.closest('fieldset'),key=field.dataset.class,select=btn.ariaPressed!=='true';
    if(select&&!filtering){
      for(const b of field.querySelectorAll('[data-option]')){
        if(['space','keeper','effort'].includes(key)||key==='posts'&&(btn.dataset.option===noGoal||b.dataset.option===noGoal))b.ariaPressed='false';
      }
    }
    btn.ariaPressed=String(select);refresh();
  };
  form.oninput=refresh;
  form.onsubmit=e=>{
    e.preventDefault();
    try{apply(read());dialog.close()}catch(error){
      status.textContent='저장 실패';console.error(error);
    }
  };
  dialog.onclose=()=>dialog.remove();
  showValues(initial);dialog.showModal();
}
// Drill sources are display filters. Only a cloned page is ever added to a session.
let shelfScope='basic',shelfOwner='',vaultIds=[],vaultRequest=0,vaultStatus='',nextVaultId=-2;
function vaultContext(){
  const api=nativeShell()?.PSSync,uid=api?.session?.()?.uid,w=api?.activeWsObj?.();
  return uid&&w&&api.dataUnlocked()?uid+'|'+w.id:'';
}
function vaultSource(card,meta){
  if(!card||card.deleted||card.tpl)return '';
  const api=nativeShell()?.PSSync,me=api?.session?.()?.uid;
  if(!me||!api?.dataUnlocked?.())return '';
  if(api.activeWsObj()?.kind==='team'){
    // Sharing follows Studio's folder hierarchy, including inherited sharing.
    let path=String(card.folder||'').trim();
    while(path){
      if(meta[path]?.shared)return 'team';
      path=path.includes('/')?path.slice(0,path.lastIndexOf('/')):'';
    }
    if(card._teamSource==='team'||(card._teamSharedAt&&card._teamSource!=='mine'))return 'team';
  }
  const owner=card._teamOwner||card.createdBy||card.creatorId;
  return !owner||owner===me?'personal':'';
}
function folderScopes(){
  try{return JSON.parse(localStorage.getItem('cs_vault_folder_meta_v1')||'{}')||{}}catch{return {}}
}
function vaultImage(page){
  let src=page.thumb||page.snap&&nativeBoard()?.__snapToThumb?.(clone(page.snap));
  if(typeof src==='string'&&src.trimStart().startsWith('<svg'))src='data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(src);
  return typeof src==='string'&&/^data:image\//.test(src)?
    `<img class="pw-diagram" alt="" draggable="false" src="${html(src)}">`:
    `<span class="pw-diagram" style="display:grid;place-items:center;background:var(--mint);color:var(--field)">${icon('pitch',36)}</span>`;
}
function vaultDrill(card,page,index,owner){
  const tags=[...new Set([...(card.tags||[]),...(page.tags||[])])];
  const info=trainingInfo({...page,tags},page.roster||card.roster);
  const tokens=page.snap?.players?.filter(p=>!p.coach).length;
  const count=Math.max(1,Math.min(20,Math.trunc(+page.sets)||1));
  const minutes=Math.max(0,Math.min(600,+page.minutes||0))*count;
  info.players=tokens||info.players;info.minutes=minutes;
  return {title:page.name||card.name,kind:card.type==='setpiece'?'세트피스':'훈련',players:info.players,minutes,
    purpose:[card.name,page.method,page.overview,card.folder,...tags].join(' '),
    vault:{owner,page,index,info,count,id:card.libId,filename:card.name}};
}
function copyVaultRow(drill,stage){
  const {page,index,count,id}=drill.vault;
  const {snap,thumb,frames,anim,...details}=page;
  const source=clone({fromLib:id,libIdx:index,snap:snap||frames?.[0]?.snap||anim?.frames?.[0]?.snap,
    page:{...details,frames:frames||anim?.frames||[]}});
  return [custom,drill.minutes,stage,null,null,count,null,{name:drill.title,source}];
}
function drillNotes(page){
  const method=page.method||page.func,point=page.coaching||page.task;
  const line=(label,value)=>value?'<section><h4>'+label+'</h4><p>'+html(value)+'</p></section>':'';
  return '<div class="pw-notes">'+line('훈련 방법',method)+line('코칭 포인트',point)+'</div>';
}
function previewVault(id){
  const drill=book[id],{page,filename,count}=drill.vault;
  show(drill.title,`<div data-src="${id}"><p>${html(filename)} · ${drill.players}명 · ${duration(drill.minutes/count)} × ${count}세트</p>
    ${vaultImage(page)}${drillNotes(page)}
    ${page.overview||page.setup?'<p>'+html([page.overview,page.setup].filter(Boolean).join(' · '))+'</p>':''}
    <p class="pw-vault-note">일정에 사본이 추가됩니다. 수정한 내용은 이 세션에만 저장됩니다.</p>
    <div class="pw-actions"><button data-op="close" class="pw-copy">닫기</button>
    ${today().type?'':'<button data-op="add" class="pw-ok">일정에 추가</button>'}</div></div>`);
}
async function setShelf(scope,refresh=false){
  const epoch=++vaultRequest;
  shelfScope=scope;shelfOwner=vaultContext();
  for(const id of vaultIds)delete book[id];
  vaultIds=[];
  if(!refresh){page=0;search.value='';filters={};filterFit=false}
  vaultStatus=scope==='basic'?'':'불러오는 중…';
  library();decorate();
  if(scope==='basic')return;
  try{
    if(!nativeBoard()?.__boardRestoreDone)window.__psShowApp('design');
    const board=await wait(()=>nativeBoard()?.__boardRestoreDone&&nativeBoard());
    if(!root.hidden)window.__psShowApp('process');
    const owner=vaultContext();shelfOwner=owner;
    if(!owner)throw Error('보관함을 열 수 없어요.');
    const files=await board.libGet();
    if(epoch!==vaultRequest||owner!==vaultContext())return;
    const meta=folderScopes();
    for(const card of files){
      if(vaultSource(card,meta)!==scope||!['train','setpiece'].includes(card.type||'train'))continue;
      const pages=card.trainings?.length?card.trainings:card.drills?.length?card.drills:[card];
      pages.forEach((part,i)=>{
        const id=nextVaultId--;
        book[id]=vaultDrill(card,part,i,owner);vaultIds.push(id);
      });
    }
    vaultStatus='';
  }catch{
    if(epoch!==vaultRequest)return;
    vaultStatus='보관함을 불러오지 못했어요.';
  }
  library();decorate();
}
function shelfEmpty(){
  if(shelfScope==='basic'||vaultIds.length)return '';
  if(vaultStatus)return `<div class="pw-empty" role="status">${vaultStatus}</div>`;
  const team=shelfScope==='team';
  return `<div class="pw-empty">${icon(team?'people':'pitch',27)}<h3>${team?'팀에 공유된 훈련이 없어요':'개인 훈련이 없어요'}</h3>
    <p>${team?'보관함에서 훈련의 ‘팀과 공유’를 켜면 이곳에서 사용할 수 있어요.':'훈련 설계에서 보관함에 저장한 내 훈련이 여기에 표시돼요.'}</p>
    <button class="pw-copy" data-op="vault-files">보관함 열기</button></div>`;
}
function drillKeywords(b,info){
  return query([b.title,b.alias,b.kind,b.purpose,b.task,b.space,...classTags(info)].join(' '));
}
function matchingDrills(criteria){
  const d=today(),remaining=gap(d),q=query(search.value);
  return (shelfScope==='basic'?ids:vaultIds).filter(id=>{
    const b=book[id],info=drillClass(id);
    return (!q||drillKeywords(b,info).includes(q))&&
      matchesClass(info,criteria)&&(!filterFit||b.minutes<=remaining&&b.players<=d.players);
  });
}
function library(){
  const d=today(),remaining=gap(d),p=selectedPhase;
  const fit=$('[data-op=fit]');
  fit.hidden=d.type||remaining<=0;
  if(fit.hidden)filterFit=false;
  fit.setAttribute('aria-pressed',String(filterFit));
  fit.innerHTML=(filterFit?icon('check',14):icon('clock',13))+`${duration(remaining)} 이내`;
  fit.setAttribute('aria-label','남은 시간과 참여 인원에 맞는 드릴만 보기');
  for(const btn of $$('.pw-scope [data-scope]')){
    if(btn.dataset.scope===shelfScope)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current');
  }
  const list=matchingDrills(filters);
  const activeFilters=filterLabels(filters);
  $('[data-op=classify]').innerHTML=icon('filter',16)+'분류 필터'+(activeFilters.length?' · '+activeFilters.length:'');
  $('#pw-applied').innerHTML=activeFilters.map(([key,value,label])=>
    `<button data-op="remove-filter" data-filter="${key}" data-value="${value}" aria-label="${label} 해제">${label}${icon('close',12)}</button>`).join('')+
    (activeFilters.length?'<button data-op="reset-filters">초기화</button>':'');
  const topics=label(d).split(/[\s·]+/).map(t=>t.replace(/[과와]$/,'')).filter(t=>t.length>=2);
  const score=id=>{
    const b=book[id],same=d.items.some(r=>r[0]===id);
    if(id===possession&&(p===null||p===1))return 50;
    const tag=topics.some(s=>[b.title,b.kind,b.purpose].join(' ').includes(s));
    return (p!==null&&phaseOf(id)===p?16:0)+(tag?4:0)+(same?-6:0)+(b.players>d.players?-8:0)+(remaining>0&&b.minutes===remaining?2:0);
  };
  list.sort((a,b)=>score(b)-score(a));
  $('#pw-count').textContent=list.length;
  const per=5,n=Math.ceil(list.length/per);page=Math.max(0,Math.min(page,n-1));
  const here=list.slice(page*per,page*per+per);
  cards.innerHTML=(p===null?'':`<div class="pw-between pw-dest"><b>${shortDay(active)} · ${names[p]}에 추가</b><button data-op="unchoose" aria-label="단계 선택 해제">${icon('close')}</button></div>`)+
    (here.map(id=>{
      const b=book[id],info=drillClass(id);
      return `<div class="pw-drill" data-src="${id}">
        <button class="pw-card" data-op="preview"${attr('aria-label',b.title+' 미리보기, '+b.players+'명, '+b.minutes+'분')}>${pitch(id)}
          <span class="pw-text">${info.moment.length?`<em>${info.moment.join(' · ')}</em>`:''}<b>${html(b.title)}</b><small><span>${info.form.join(' · ')||b.kind}</span><span class="${b.players>d.players?'pw-warn':''}">${icon('people',13)}${b.players}명</span><span>${icon('clock',12)}${b.minutes}분</span></small></span>
        </button>
        <button class="pw-add" data-op="add"${attr('aria-label',b.title+' 추가')}${attr('data-tooltip',d.type?'훈련일을 먼저 선택하세요':shortDay(active)+' '+names[targetPhase(id)]+'에 추가')}${d.type?' disabled':''}>${icon('add',17)}</button>
      </div>`;
    }).join('')||shelfEmpty()||`<div class="pw-empty">${icon('glass',26)}<h3>조건에 맞는 드릴이 없어요</h3><button class="pw-copy" data-op="clear">전체 드릴 보기</button></div>`);
  $('#pw-pages').innerHTML=n<=1?'':`<button data-op="prev" aria-label="이전 드릴" ${page===0?'disabled':''}>${icon('left')}</button><span><b>${page+1}</b> / ${n}</span><button data-op="next" aria-label="다음 드릴" ${page+1===n?'disabled':''}>${icon('right')}</button>`;
}
function decorate(){
  for(const b of $$('button,select,summary'))b.classList.add('cursor-interaction');
}
function render(){scheduleButtons();daily();library();tabs();decorate()}
  const wait=async fn=>{
    for(let i=0;i<125;i++){
      const value=fn();if(value)return value;
      await new Promise(r=>setTimeout(r,100));
    }
    throw Error('스튜디오가 아직 열리지 않았어요. 잠시 후 다시 시도하세요.');
  };
const scheduleModes=['year','month','week','day'];
function show(title,inside){
  pop.innerHTML=`<header class="pw-between"><h2 id="pw-pop-title">${html(title)}</h2><button data-op="close" aria-label="닫기">${icon('close',17)}</button></header>${inside}`;
  decorate();pop.showModal();pop.scrollTop=0;
}
function drawScene(id){
  const d=book[id],max=d.motion.length;
  $('#pw-diagram').innerHTML=pitch(id,scene);
  $('#pw-cue').textContent=scene?d.motion[scene-1].cue:'시작 배치';
  $('#pw-frame').textContent=(scene+1)+' / '+(max+1);
  $('[data-op=stepback]').disabled=scene===0;
  $('[data-op=stepnext]').disabled=scene===max;
}
function importTraining(){
  const d=today();
  if(d.type){announce('훈련할 날짜를 먼저 선택하세요.');return}
  const drill=book[possession];
  show('훈련 가져오기',`<div class="pw-template">
    <div class="pw-template-line">${dayText(active)} ${d.start} · ${html(label(d))} · 가용 ${d.players}명</div>
    <div class="pw-template-card">
      ${pitch(possession)}
      <div><h3>${drill.title}</h3><p>${drill.space} · 4분 × 3세트</p><b>필드 11명 · ${d.players<11?(11-d.players)+'명 부족':'대기 '+(d.players-11)+'명'}</b></div>
    </div>
    ${drillNotes(drill)}
    <p>기존 토큰과 동선을 가져옵니다. 가용 선수를 토큰에 놓으면 그 자리의 조끼를 입습니다.</p>
    <div class="pw-actions"><button class="pw-copy" data-op="close">취소</button>
    ${d.players>=11?'<button class="pw-ok" data-op="use-training">4v4+3 가져오기</button>':'<button class="pw-ok" data-op="edit">인원 수정</button>'}</div>
  </div>`);
}
function useTraining(){
  if(pop.open)pop.close();
  const d=today();
  const row=d.items.find(r=>r[0]===possession&&r[1]===12&&rounds(r)===3&&!r[3]&&!r[4])||put(possession,active,1);
  if(row)openLineup(d.items.indexOf(row));
}
function preview(id,inPlan){
  scene=0;
  const b=book[id],d=today();
  if(b.vault)return previewVault(id);
  show(b.title,`<div data-src="${id}">
    <p>${b.players}명 · ${html(b.space)} · 기본 ${b.minutes}분</p>
    <div class="pw-scene"><div id="pw-diagram"></div><div class="pw-between">
      <button data-op="stepback" aria-label="이전 장면">${icon('left')}</button><span id="pw-cue" aria-live="polite"></span><small id="pw-frame"></small>
      <button data-op="stepnext" aria-label="다음 장면">${icon('right')}</button></div></div>
    ${drillNotes(b)}
    <details><summary>준비와 코칭 질문 · ${html(b.timing)}</summary>
      <h4>목표</h4><p>${html(b.purpose)}</p><h4>준비</h4><p>${html(b.setup)}</p><h4>코칭 질문</h4><p>${html(b.question)}</p></details>
    <div id="pw-class-summary">${classificationSummary(id)}</div>
    ${b.players>d.players?`<p class="pw-warn" role="alert">훈련 인원 ${d.players}명보다 ${b.players-d.players}명이 더 필요해요.</p>`:''}
    <div class="pw-actions">${d.type||inPlan?'<button class="pw-ok" data-op="close">돌아가기</button>':`<button class="${id===possession?'pw-copy':'pw-ok'}" data-op="add">${icon('add')} ${shortDay(active)} ${names[targetPhase(id)]}에 추가</button>${id===possession?'<button class="pw-ok" data-op="use-training">훈련 가져오기</button>':''}`}</div>
  </div>`);
  drawScene(id);
}

// The sheet edits one preview session. Its native block data travels with each
// calendar row, including edits, duplicates and moves between training sessions.
const dayDescription=d=>d.type==='match'?[d.start,d.opp||''].filter(Boolean).join(' · ')||'상대팀 미정':d.vac?'팀 휴가':'팀 전체 휴식';
const fillPhases={
  ao:['빌드업','전진','마무리'],do:['하이 프레스','미드 블록','로우 블록'],
  dt:['즉시 압박','후퇴 · 재정비'],at:['빠른 역습','점유 안정화'],set:['공격 세트피스','수비 세트피스']
};
function positionalRoster(d){
  if(!d.roster?.length)return '';
  const rows=bridge.groups(d.roster);
  const tally=rows.map(({key,players})=>`<span><i>${key==='ETC'?'기타':key}</i> <b>${players.length}</b></span>`).join('');
  const names=rows.map(({label,players})=>{
    const chips=players.map(p=>`<span><em>${html(p.no)}</em> ${html(p.name)}</span>`).join('');
    return `<li><strong>${label}</strong><div>${chips||'–'}</div></li>`;
  }).join('');
  return `<details class="pos-plan"><summary>${tally}<b>명단</b></summary><ul>${names}</ul></details>`;
}
function sessionDetails(d){
  const f=d.fill;if(!f)return '';
  const meta=[...f.groups,...f.years.map(y=>+y?y+'학년':'신입생'),f.rpe?'RPE '+f.rpe:'',f.place].filter(Boolean);
  const tags=[...f.details.map(x=>x.name),...f.extra.map(x=>x.name)];
  const lines=[['',tags],['',meta],['미팅',f.meets],['보관함',f.libs],['메모',[f.note]]]
    .filter(([,list])=>list.some(Boolean)).map(([key,list])=>`<div>${key?'<b>'+key+'</b> ':''}${html(list.join(' · '))}</div>`);
  return lines.length?`<div class="pw-session-meta">${lines.join('')}</div>`:'';
}
function renderSessions(){
  const bar=$('#pw-sessions'), day=days[active], d=today();
  bar.hidden=!!d.type;
  if(d.type){bar.replaceChildren();return}
  bar.innerHTML=`<div class="pw-sh"><strong>${shortDay(active)} 훈련 세션</strong>
    <div class="pw-session-actions"><button data-op="session-add">${icon('add',15)}세션 추가</button><button data-op="fill">세션 채우기 ${icon('right',14)}</button></div></div>
    <div class="pw-slist">${day.sessions.map((s,i)=>`<button data-op="session-select" data-session="${i}" aria-pressed="${day.selected===i}">
      <strong>${s.start}</strong><span>${html(s.title||(s.slot===null?'새 훈련':'팀 훈련'))}</span><small>${s.players}명</small></button>`).join('')}
    <button data-op="availability">${icon('people',17)} 가용 선수 체크 <b>${d.players}</b>${icon('right',14)}</button></div>`;
}
function modify(j){
  const d=today(),[id,min,p]=d.items[j];
  show(rowTitle(d.items[j]),`<div data-row="${j}" data-src="${id}">
    ${id?`<button class="pw-ok pw-open-detail" data-op="lineup">${isTextBlock(d.items[j])?'이름 · 구성 편집':'선수 배치 · 교대 세부 편집'}</button>`:''}
    <div class="pw-movetools">
      <button data-op="up" ${j===0?'disabled':''}>${icon('up',13)}위로</button>
      <button data-op="down" ${j===d.items.length-1?'disabled':''}>${icon('down',13)}아래로</button>
      <button data-op="remove" class="pw-remove">${icon('trash',14)}삭제</button>
    </div>
    <div class="pw-fields">
      <label>날짜 · 세션<select id="pw-to">${days.flatMap((day,i)=>(day.sessions||[]).map((s,k)=>`<option value="${i},${k}" ${s===d?'selected':''}>${shortDay(i)} ${s.start} · ${html(label(s))}</option>`)).join('')}</select></label>
      <label>단계<select id="pw-phase">${names.map((s,i)=>`<option value="${i}" ${i===p?'selected':''}>${s}</option>`).join('')}</select></label>
    </div>
    <div class="pw-actions"><button class="pw-copy" data-op="duplicate">${icon('copy',15)}복사</button><button class="pw-ok" data-op="relocate" disabled>이동</button></div>
  </div>`);
  pop.querySelectorAll('select').forEach(s=>s.onchange=()=>{
    $('[data-op=relocate]').disabled=$('#pw-to').value===active+','+days[active].selected&&+$('#pw-phase').value===p;
  });
}

// Each set starts with one slot per field token, followed by the eligible bench.
function withBench(slots,n){
  return slots.concat(Array.from({length:n},(_,v)=>v).filter(v=>!slots.includes(v)));
}
function drillCodes(drill){
  return ['red','blue','yellow'].flatMap((team,k)=>(drill.board[team]||[]).map((_,i)=>'ABN'[k]+(i+1)));
}
function blankLineup(n,row){
  const counts={A:0,B:0,N:0,T:0};
  const codes=row[0]===custom?row[7].source.snap.players.filter(p=>!p.coach).map(p=>{
    const team=({red:'A',blue:'B',yellow:'N'})[p.team]||'T';return team+(++counts[team]);
  }):drillCodes(book[row[0]]);
  const size=codes.length;
  return {mode:0,manual:0,size,codes,sets:Array.from({length:rounds(row)},()=>withBench(Array(size).fill(null),n))};
}
// Both the calendar and the pitch use this rotation when a coach adds sets.
function rotation(lineup,n){
  const {sets,mode,codes,size}=lineup,first=sets[0],pool=Array.from({length:n},(_,i)=>i);
  const neutral=[],other=[];
  codes.forEach((code,i)=>(code[0]==='N'?neutral:other).push(i));
  const ready=!first.includes(null),rest=Math.max(0,n-size);
  const fixed=ready?neutral.map(i=>first[i]):pool.slice(other.length+rest);
  const group=ready?[...other.map(i=>first[i]),...first.slice(size)]:pool.slice(0,other.length+rest);
  return sets.map((_,r)=>{
    const slots=Array(size).fill(null);
    other.forEach((slot,i)=>slots[slot]=group[(i+r*rest)%group.length]??null);
    neutral.forEach((slot,i)=>slots[slot]=fixed[i]??null);
    if(mode&&r&&other.length){
      const offset=r%2?0:Math.ceil(other.length/2);
      neutral.slice(0,other.length).forEach((a,i)=>{
        const b=other[(offset+i)%other.length];
        [slots[a],slots[b]]=[slots[b],slots[a]];
      });
    }
    return withBench(slots,n);
  });
}
function resizeSets(lineup,count,n){
  const old=lineup.sets.length;
  if(old===count)return;
  lineup.sets.length=Math.min(old,count);
  lineup.manual=(lineup.manual??3)&((1<<(count-1))-1);
  lineup.codes??=Array.from({length:lineup.size},(_,i)=>i<4?'A'+(i+1):i<8?'B'+(i-3):'N'+(i-7));
  while(lineup.sets.length<count)lineup.sets.push(withBench(Array(lineup.size).fill(null),n));
  if(count>old&&!lineup.sets[0].includes(null)){
    const next=rotation(lineup,n);
    for(let i=old;i<count;i++)lineup.sets[i]=next[i];
  }
}
function resizeRoster(row,before,after){
  const saved=decodeLineup(row[3],before.length);
  if(!saved)return;
  // Match by stable player key, including changes with the same headcount.
  saved.sets=saved.sets.map(set=>withBench(set.slice(0,saved.size).map(i=>{
    const next=i==null?-1:after.indexOf(before[i]);
    return next<0?null:next;
  }),after.length));
  row[3]=encodeLineup(saved);
}
function decodeLineup(raw,n){
  if(raw&&typeof raw==='object'){
    const {mode,manual,sets,codes}=raw,size=codes?.length;
    if(![0,1].includes(mode)||!Number.isInteger(manual)||!Array.isArray(codes)||!size||
      !codes.every(c=>typeof c==='string'&&/^[ABNTSC][0-9]+$/.test(c))||
      !Array.isArray(sets)||!sets.length||sets.length>20||
      !sets.every(s=>Array.isArray(s)&&s.length===size&&s.every((v,i)=>v===null||Number.isInteger(v)&&v>=0&&v<n&&s.indexOf(v)===i)))return null;
    return {mode,manual,codes:[...codes],size,sets:sets.map(s=>withBench(s,n))};
  }
  return null;
}
function encodeLineup({mode,sets,codes,size,manual=0}){
  // Legacy rows store their native token codes in the saved design.
  codes??=Array.from({length:size},(_,i)=>i<4?'A'+(i+1):i<8?'B'+(i-3):'N'+(i-7));
  return {mode,manual,codes:[...codes],sets:sets.map(s=>s.slice(0,size))};
}
const luTime=seconds=>Math.floor(seconds/60)+'분'+(seconds%60?' '+(seconds%60)+'초':'');
// Only the selected calendar entry receives a new copy of the design.
// The phone board is a viewer. Keep the drawing intact and change only
// assignments, using the same sets and stable player IDs as on desktop.
function pocketLineup(j,row,lineup){
  const d=today(),n=d.players,{size,codes}=lineup;
  let round=0,selected=null;
  const title=rowTitle(row);
  const player=i=>i==null?'–':rosterFor(d)[i]?.slice(0,2).join(' ')||'–';
  const rebuild=()=>{
    const generated=rotation(lineup,n);
    for(let i=1;i<generated.length;i++)if(!(lineup.manual&(1<<(i-1))))lineup.sets[i]=generated[i];
  };
  function draw(){
    const s=lineup.sets[round],bench=s.slice(size);
    const sets=lineup.sets.map((_,i)=>'<button data-set="'+i+'" aria-pressed="'+(i===round)+'">'+(i+1)+'세트</button>').join('');
    const tokens=codes.map((code,i)=>'<button data-slot="'+i+'" data-color="'+code[0]+'"><b>'+html(code)+'</b> '+html(player(s[i]))+'</button>').join('');
    const subs=bench.map(i=>'<button data-player="'+i+'" aria-pressed="'+(selected===i)+'">'+html(player(i))+'</button>').join('');
    show(title,'<div class="pw-pocket"><div>'+sets+'</div><p>대기 선수를 선택하고 바꿀 자리를 누르세요.</p><div>'+subs+'</div><div class="pw-tokens">'+tokens+'</div><div><button data-auto>남은 자리 자동 배치</button><button data-apply class="pw-ok">일정에 저장</button></div></div>');
    const body=pop.querySelector('.pw-pocket');
    body.onclick=async e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-set')){round=+b.dataset.set;selected=null}
      if(b.hasAttribute('data-player'))selected=+b.dataset.player;
      if(b.hasAttribute('data-slot')){
        const i=+b.dataset.slot;
        if(selected==null){selected=s[i];if(selected==null)return}
        else{
          const cells=s.slice(0,size),old=cells.indexOf(selected);
          if(old>=0)cells[old]=cells[i];
          cells[i]=selected;selected=null;
          lineup.sets[round]=withBench(cells,n);
          if(round)lineup.manual|=1<<(round-1);
          else if(!cells.includes(null))rebuild();
        }
      }
      if(b.hasAttribute('data-auto')){
        const queue=bench.slice(),cells=s.slice(0,size).map(v=>v??queue.shift()??null);
        lineup.sets[round]=withBench(cells,n);
        if(round)lineup.manual|=1<<(round-1);else if(!cells.includes(null))rebuild();
      }
      if(b.hasAttribute('data-apply')){
        if(d.items[j]===row)commit(()=>{row[3]=encodeLineup(lineup);row[6]=Date.now()},'일정에 저장 중…');
        if(pop.open)pop.close();return;
      }
      draw();
    };
  }
  draw();
}

let starting=false;
async function launchDesign(j,d,row,lineup,resume=false,play=false){
  if(starting)return;
  starting=true;
  try{await pending;bridge.current(snapshot)}catch(e){starting=false;announce(e.message);return}
  const shell=window;
  const loading=document.createElement('div');
  loading.id='ps-busy';loading.setAttribute('role','status');
  loading.textContent='훈련 설계를 여는 중 · 가용 '+d.players+'명';
  document.body.append(loading);
  const oldScroll=window.scrollY, n=d.players, day=active;
  function back(){
    if(!snapshot)return;
    window.__psShowApp('process');root.hidden=false;
    requestAnimationFrame(()=>plan.querySelector('[data-row="'+j+'"] .pw-name')?.focus({preventScroll:true}));
  }
  try{
    if(!nativeBoard()?.__boardRestoreDone)window.__psShowApp('design');
    const b=await wait(()=>{
      const w=shell.document.getElementById('fBoard')?.contentWindow;
      const ready=!shell.document.body.classList.contains('ps-booting');
      return ready&&w?.__boardRestoreDone&&w?.__boardReadySent&&w?.PSLinked&&w;
    });
    const drill={...book[row[0]],title:rowTitle(row)},stamp=hhmm(start(d)+sum(d.items.slice(0,j)));
    if(row[0]>0){
      const info=drillClass(row[0]);
      drill.tags=classTags(info);
      drill.rpe=({'낮음':3,'보통':5,'높음':8})[info.effort[0]]||5;
    }
    const saved=row[4]||null;
    const previousKey=vaultContext()+'|'+(row[7]?.source?.fromLib||row[0]);
    let imported=null;
    if(!saved&&row[0]===custom){
      const source=row[7].source;
      imported=clone({...source.page,name:drill.title,snap:source.snap,frames:source.page?.frames||source.frames||[],animIdx:0});
    }
    if(b.document.querySelector('#editorModal.on'))throw Error('열린 훈련을 먼저 저장하거나 닫아 주세요.');
    bridge.current(snapshot);
    const restoreDraft=b.PSLinked.prepare();
    root.hidden=true;
    try{
      window.postMessage({source:'process',type:'openDrillEditor',edit:true,name:drill.title,minutes:minutesEach(row)},location.origin);
      await wait(()=>b.document.querySelector('#editorModal.on'));
    }finally{restoreDraft()}
    const roster=rosterFor(d),pool=d.roster;
    const gk=roster.filter(p=>p[3]).length,rehab=pool.filter(p=>p.status==='rehab').length;
    b.PSLinked.start({
      roster,counts:{field:roster.length-gk,gk,rehab,out:pool.length-roster.length-rehab},
      drill:clone(drill),imported,date:dayText(day),stamp,title:label(d),minutes:minutesEach(row),lineup,saved,resume,previous:previousLineups.get(previousKey),
      rotation:l=>rotation(l,n),resizeSets:(l,count)=>resizeSets(l,count,n),special:row[0]===possession,
      bibs,bibShape,withBench:slots=>withBench(slots,n),format:luTime,back,
      async save(edited,design,perSet){
        bridge.current(snapshot);
        const count=edited.sets.length,encoded=encodeLineup(edited);
        if(d.items[j]!==row||!decodeLineup(encoded,n))throw Error('선수 배치를 확인해 주세요.');
        const meta={...row[7],name:design.draft?.name||rowTitle(row)};
        const savedRow=[row[0],secOf(perSet)*count/60,row[2],encoded,design,count,Date.now(),meta];
        await commit(()=>{d.items[j]=savedRow},'일정에 저장 중…');
        if(!edited.sets[0].includes(null)){
          const numbers=edited.sets[0].slice(0,edited.size).map(i=>d.members[i]);
          previousLineups.set(previousKey,{codes:edited.codes,numbers});
        }
      }
    });
    b.dispatchEvent(new b.Event('resize'));b.focus();
    if(play)b.document.getElementById('animPlay')?.click();
  }catch(e){
    nativeBoard()?.PSLinked?.cancel?.();back();console.error(e);announce(e.message||'훈련을 열지 못했어요.');
  }finally{loading.remove();starting=false}
}
async function openLineup(j,resume=false,play=false){
  const d=today(),row=d.items[j];
  if(!row||!row[0])return;
  if(!d.players){announce('가용 선수 체크에서 훈련할 선수를 먼저 선택해 주세요.');return}
  if(isTextBlock(row)){
    if(pop.open)pop.close();return fillSession(active,j);
  }
  if(pop.open)pop.close();
  $('#pw-toast').replaceChildren();
  const lineup=decodeLineup(row[3],d.players)||blankLineup(d.players,row);
  const minimum=row[0]===possession?Math.min(11,lineup.size):0;
  if(d.players<minimum){
    show('4v4+3 · 인원 부족',`<p>현재 ${d.players}명으로는 필드에 필요한 ${lineup.size}명보다 ${lineup.size-d.players}명 부족해요. 가용 선수 중 참여할 인원을 다시 선택해 주세요.</p><div class="pw-actions"><button class="pw-copy" data-op="close">닫기</button><button class="pw-ok" data-op="edit">참여 인원 수정</button></div>`);
    return;
  }
  if(nativeBoard()?.psPhoneBoardReadOnly?.()||window.innerWidth<640)return pocketLineup(j,row,lineup);
  return launchDesign(j,d,row,lineup,resume,play);
}

// The shelf always copies. A row already on the schedule moves, preserving its edited minutes.
function endDrag(){
  if(!gesture)return;
  gesture.ghost?.remove();
  gesture.node.classList.remove('pw-movefrom');
  root.classList.remove('pw-grabbing');clearAim();
  gesture=null;
}
function clearAim(){
  for(const el of $$('[data-original]')){el.textContent=el.dataset.original;el.removeAttribute('data-original')}
  for(const el of $$('.pw-aim,.pw-before,.pw-after,.pw-blocked'))el.classList.remove('pw-aim','pw-before','pw-after','pw-blocked');
}
function destination(x,y,g){
  clearAim();
  const over=document.elementFromPoint(x,y);
  if(!over||!root.contains(over))return;
  const day=over.closest('[data-day]');
  const phase=g.from===null?targetPhase(g.id):today().items[g.from][2];
  const session=over.closest('[data-op=session-select]');
  if(session){
    const k=+session.dataset.session;
    session.classList.add('pw-aim');
    return {day:active,session:k,p:phase,offset:null,ignore:k===days[active].selected&&g.from!==null};
  }
  if(day){
    const i=+day.dataset.day;
    day.classList.add(days[i].type?'pw-blocked':'pw-aim');
    if(!days[i].type&&(i!==active||g.from===null)){
      const foot=day.querySelector('small'),total=dailyTotal(days[i]);
      foot.dataset.original=foot.textContent;
      foot.textContent=narrow.matches?duration(total+g.minutes):`${duration(total)} → ${duration(total+g.minutes)}`;
    }
    return {day:i,p:phase,offset:null,ignore:i===active&&g.from!==null};
  }
  const group=over.closest('.pw-group');
  if(!group){
    if(!over.closest('#pw-plan')||today().type)return;
    plan.classList.add('pw-aim');return {day:active,p:phase,offset:null};
  }
  group.classList.add('pw-aim');
  const p=+group.dataset.p;
  const items=[...group.querySelectorAll('.pw-item')];
  const ahead=items.find(n=>{const r=n.getBoundingClientRect();return y<r.top+r.height/2});
  if(ahead)ahead.classList.add('pw-before');
  else items.at(-1)?.classList.add('pw-after');
  return {day:active,p,offset:ahead?+ahead.dataset.row:null};
}
let blockClick=false;
root.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||pop.open)return;
  blockClick=false;
  const node=e.target.closest('.pw-drill,.pw-item');
  if(!node||e.target.closest('input,.pw-min,.pw-add,.pw-more'))return;
  if(e.pointerType==='touch'&&!e.target.closest('.pw-grab'))return;
  const id=+node.dataset.src,from=node.hasAttribute('data-row')?+node.dataset.row:null;
  gesture={node,from,id,x:e.clientX,y:e.clientY,pointer:e.pointerId};
});
window.addEventListener('pointermove',e=>{
  const g=gesture;
  if(!g||e.pointerId!==g.pointer)return;
  const x=e.clientX,y=e.clientY;
  if(!g.ghost){
    if(Math.hypot(x-g.x,y-g.y)<5)return;
    if(!g.node.isConnected){endDrag();return}
    root.setPointerCapture(e.pointerId);blockClick=true;
    g.ghost=document.createElement('div');g.ghost.className='pw-ghost';
    g.minutes=g.from===null?book[g.id].minutes:today().items[g.from][1];
    g.ghost.innerHTML=`<div>${html(g.from===null?book[g.id].title:rowTitle(today().items[g.from]))}<strong></strong></div><span>${duration(g.minutes)}</span>`;
    root.append(g.ghost);root.classList.add('pw-grabbing');g.node.classList.add('pw-movefrom');
  }
  const dest=destination(x,y,g);
  const to=dest?days[dest.day].sessions?.[dest.session]??sessionAt(dest.day):null;
  const status=g.ghost.querySelector('strong');
  g.ghost.classList.toggle('pw-reject',!!to?.type);
  if(!to||dest.ignore)status.textContent='';
  else if(to.type)status.textContent=to.title+' · 배치 불가';
  else{
    const total=full(to)+(to===today()&&g.from!==null?0:g.minutes),over=total-to.goal;
    status.textContent=`${week[dest.day]} ${to.start} · ${names[dest.p]} · ${duration(total)}${over>0?' ('+duration(over)+' 초과)':''}`;
  }
  const bounds=root.getBoundingClientRect();
  const top=y-bounds.top,left=x-bounds.left;
  g.ghost.style.top=root.scrollTop+(top+g.ghost.offsetHeight+16>bounds.height?top-g.ghost.offsetHeight-15:top+14)+'px';
  g.ghost.style.left=Math.max(2,Math.min(left+11,bounds.width-g.ghost.offsetWidth-4))+'px';
  e.preventDefault();
},{passive:false});
window.addEventListener('pointerup',e=>{
  const g=gesture;
  if(!g||g.pointer!==e.pointerId)return;
  const dest=g.ghost&&destination(e.clientX,e.clientY,g);
  endDrag();
  if(dest&&!dest.ignore){
    const row=put(g.id,dest.day,dest.p,dest.offset,g.from,dest.session);
    if(row&&g.from===null)openLineup(today().items.indexOf(row));
  }
});
window.addEventListener('pointercancel',endDrag);
window.addEventListener('blur',endDrag);
root.addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(gesture)endDrag();else if(!pop.open&&selectedPhase!==null){selectedPhase=null;render()}}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!pop.open&&!e.target.closest('input,select')){
    e.preventDefault();e.shiftKey?history(redo,undo,'다시 적용했어요.'):history(undo,redo,'이전 상태로 되돌렸어요.');
  }
});
plan.addEventListener('toggle',e=>{
  if(e.target.matches('.pos-plan[open]'))e.target.scrollIntoView({block:'nearest'});
},true);
plan.addEventListener('focusin',e=>{if(e.target.matches('.pw-min input'))e.target.select()});
plan.addEventListener('keydown',e=>{if(e.target.matches('.pw-min input')&&e.key==='Enter'){e.preventDefault();e.target.blur()}});
function recalculate(input){
  const d=today(),j=+input.closest('.pw-item').dataset.row;
  const box=input.closest('.pw-min'),count=box.querySelector('[name=sets]')?.valueAsNumber??1;
  const min=box.querySelector('[name=minutes]').valueAsNumber,seconds=box.querySelector('[name=secs]')?.valueAsNumber??0;
  const valid=Number.isInteger(min)&&min>=0&&min<=600&&Number.isInteger(seconds)&&seconds>=0&&seconds<=59&&Number.isInteger(count)&&count>=1&&count<=20;
  const draft=d.items.map((r,i)=>i===j&&valid?[r[0],(min*60+seconds)*count/60,r[2]]:r);
  if(box.querySelector('output'))box.querySelector('output').textContent=draft[j][1]?'총 '+duration(draft[j][1]):'시간 미정';
  let t=start(d);
  $$('.pw-tm').forEach((el,i)=>{el.textContent=hhmm(t);t+=draft[i][1]});
  const total=sum(draft),left=d.goal-total;
  const amounts=names.map((_,p)=>sum(draft.filter(r=>r[2]===p)));
  const end=$('.pw-info span:nth-child(2)');
  end.lastChild.nodeValue=` ${d.start} – ${hhmm(t)}`;
  $('.pw-tally strong').textContent=Number.isInteger(total)?total:duration(total);
  $('.pw-tally b').textContent=left===0?'목표 달성':duration(left)+(left>0?' 남음':' 초과');
  $('.pw-tally b').classList.toggle('pw-over',left<0);
  $('.pw-day[aria-pressed=true] small').textContent=(days[active].sessions.length>1?days[active].sessions.length+'회 · ':'')+duration(dailyTotal(days[active])-full(d)+total);
  $$('.pw-grouphead small').forEach((el,i)=>el.textContent=duration(amounts[i]));
  $('.pw-footer span b:last-child').textContent=duration(sum(draft.filter(r=>!r[0])));
  $('.pw-track').innerHTML=amounts.map((n,i)=>n?`<i data-p="${i}" style="flex:${n}"></i>`:'').join('')+(left>0?`<i style="flex:${left}"></i>`:'');
  $('.pw-track').setAttribute('aria-label',names.map((s,i)=>s+' '+duration(amounts[i])).join(', '));
}
plan.addEventListener('input',e=>{if(e.target.matches('.pw-min input'))recalculate(e.target)});
plan.addEventListener('change',e=>{
  const input=e.target;if(!input.matches('.pw-min input'))return;
  const j=+input.closest('.pw-item').dataset.row,row=today().items[j],m=input.valueAsNumber;
  const setEdit=input.name==='sets',secEdit=input.name==='secs',max=setEdit?20:secEdit?59:240;
  const old=secOf(minutesEach(row)),prev=setEdit?rounds(row):secEdit?old%60:Math.floor(old/60);
  if(!Number.isInteger(m)||m<(setEdit||!row[0]?1:0)||m>max){
    input.value=prev;recalculate(input);
    announce(setEdit?'세트 수는 1~20으로 입력하세요.':secEdit?'초는 0~59로 입력하세요.':'시간은 세트당 240분까지 입력하세요.');return;
  }
  if(m===prev)return;
  undo.push(clone(state()));if(undo.length>20)undo.shift();redo=[];
  const count=setEdit?m:rounds(row),seconds=setEdit?old:secEdit?old-old%60+m:m*60+old%60;
  const lineup=decodeLineup(row[3],today().players);
  if(lineup&&lineup.sets.length!==count){
    resizeSets(lineup,count,today().players);
    row[3]=encodeLineup(lineup);
  }
  row[5]=count;row[1]=seconds*count/60;row[6]=today().updated=Date.now();
  recalculate(input);
  $('.pw-ops [data-op=undo]').disabled=false;
  $('.pw-ops [data-op=redo]').disabled=true;
  const refresh=()=>{scheduleButtons();library();decorate()};
  if(gesture)window.addEventListener('pointerup',refresh,{once:true});else setTimeout(refresh,160);
  remember();
});
function reloadList(){page=0;library();decorate()}
search.oninput=reloadList;
function placeTarget(p){
  selectedPhase=p;ui='library';filterFit=false;search.value='';page=0;
  render();if(!narrow.matches)search.focus({preventScroll:true});
}
root.addEventListener('click',e=>{
  if(blockClick&&e.detail){blockClick=false;return}
  const b=e.target.closest('button[data-op]');if(!b||b.disabled)return;
  const op=b.dataset.op,d=today(),id=Number(b.closest('[data-src]')?.dataset.src),j=Number(b.closest('[data-row]')?.dataset.row);
  switch(op){
    case 'prev-week':case 'next-week':{
      const delta=op==='next-week'?1:-1;
      pending.then(()=>{bridge.current(snapshot);bridge.go(delta,active);showWeek(active)}).catch(e=>announce(e.message));break;
    }
    case 'home':openCalendar('week');break;
    case 'studio':openStudio(b.dataset.work);break;
    case 'range':if(b.dataset.view!=='plan')openCalendar(b.dataset.view);break;
    case 'day':changeDay(+b.dataset.day);break;
    case 'fill':fillSession(active);break;
    case 'session-add':edit(true);break;
    case 'availability':fillSession(active,'roster');break;
    case 'phases':edit();break;
    case 'session-select':days[active].selected=+b.dataset.session;changeDay(active);break;
    case 'browse':ui='library';tabs();break;
    case 'session':ui='plan';selectedPhase=null;render();break;
    case 'shelf':setShelf(b.dataset.scope);break;
    case 'vault-files':openStudio('vault');break;
    case 'fit':filterFit=!filterFit;reloadList();break;
    case 'classify':filterDrills();break;
    case 'class-edit':editClass(id);break;
    case 'remove-filter':{
      const {filter:key,value}=b.dataset;
      if(Array.isArray(filters[key]))filters[key]=filters[key].filter(x=>x!==value);
      else delete filters[key];
      reloadList();break;
    }
    case 'reset-filters':filters={};reloadList();break;
    case 'clear':filterFit=false;search.value='';filters={};reloadList();break;
    case 'prev':case 'next':page+=op==='next'?1:-1;library();decorate();break;
    case 'preview':preview(id,!!b.closest('#pw-plan'));break;
    case 'import':importTraining();break;
    case 'use-training':useTraining();break;
    case 'lineup':openLineup(j);break;
    case 'stepback':case 'stepnext':scene+=op==='stepnext'?1:-1;drawScene(id);break;
    case 'choose':placeTarget(+b.closest('.pw-group').dataset.p);break;
    case 'unchoose':selectedPhase=null;render();break;
    case 'add':{
      const row=put(id);
      if(row)openLineup(today().items.indexOf(row));
      break;
    }
    case 'break':put(0,active,1);break;
    case 'modify':modify(j);break;
    case 'remove':commit(()=>d.items.splice(j,1),'일정에서 뺐어요.');break;
    case 'duplicate':case 'relocate':{
      const [to,k]=$('#pw-to').value.split(',').map(Number),p=+$('#pw-phase').value;
      const dest=days[to].sessions[k],move=op==='relocate';
      if(dest.items.length>=24&&!(dest===d&&move)){pop.close();announce('세션에 드릴을 더 넣을 수 없어요.');break}
      commit(()=>{
        const r=[...d.items[j]];r[2]=p;
        if(move)d.items.splice(j,1);
        insert(dest,r,!move&&dest===d&&p===d.items[j][2]?j+1:null);
        days[to].selected=k;active=to;page=0;filterFit=false;
      },shortDay(to)+' '+dest.start+(move?' 세션으로 옮겼어요.':' 세션에 복사했어요.'));break;
    }
    case 'up':case 'down':{
      const delta=op==='up'?-1:1,to=j+delta;
      if(!d.items[to])return;
      const other=d.items[to][2],same=other===d.items[j][2];
      put(id,active,other,same?(delta<0?to:to+1):(delta<0?j:j+1),j);
      break;
    }
    case 'edit':edit();break;
    case 'undo':history(undo,redo,'이전 상태로 되돌렸어요.');break;
    case 'redo':history(redo,undo,'다시 적용했어요.');break;
    case 'close':pop.close();break;
    case 'backTraining':{
      const next=days.findIndex(day=>day.sessions);
      if(next<0)fillSession(active);else changeDay(next);
      break;
    }
  }
});
pop.addEventListener('click',e=>{
  if(e.target!==pop)return;
  const r=pop.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)pop.close();
});
for(const key of ['undo','redo'])$('.pw-ops [data-op='+key+']').innerHTML=icon(key,17);
$('#pw-glass').innerHTML=icon('glass');

})();
