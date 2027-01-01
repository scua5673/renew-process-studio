/* The home page uses the shell's tab navigation. Documents stay in Studio's vault. */
(()=>{
 const byId=id=>document.getElementById(id);
 const menu=byId('appSeg'),home=byId('coachHome'),board=()=>byId('fBoard')?.contentWindow;
 if(!menu||!home)return;
 const scope=()=>window.PSSync?.dataUnlocked?.()&&window.PSSync.session()?.uid+'|'+window.PSSync.activeWs();
 const mobileStyle=document.createElement('style');
 mobileStyle.textContent=`@media(max-width:767px){
 html.ps-page-app body.ps-mobile-six #appSeg#appSeg:not(#_):has([data-app=home]){grid-template-columns:repeat(calc(var(--ps-mnav-n,5) + 1),minmax(0,1fr))!important}
 html.ps-page-app body.ps-mobile-six #appSeg#appSeg button[data-app=home].pc-link:not(#_):not(#__):not(#___){display:flex!important;order:-4!important}
 #coachHome .pc-content{padding:18px 15px 118px}
 #coachHome header label{display:none}
 #coachHome h1{font-size:23px!important;font-weight:800!important}
 #coachHome .pc-choices button,#coachHome .pc-tiles button{background:var(--c-surface,#fff)!important;border:1px solid var(--c-line,#dce2eb)!important;border-radius:14px!important;justify-content:flex-start!important}
 #coachHome .pc-choices span{font-weight:700!important}
 #coachHome .pc-tiles button{padding-left:13px!important}
 #coachHome .pc-choices button:active,#coachHome .pc-tiles button:active{transform:scale(.98)}
 #coachHome h2{font-size:17px}
 #coachHome .pc-choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:15px 0 24px}
 #coachHome .pc-choices button{min-width:0;padding:10px;gap:8px;font-size:15px}
 #coachHome .pc-choices span{font-size:15px}
 #coachHome .pc-tiles{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 #coachHome .pc-tiles button{min-height:56px;padding:9px;gap:7px}
 #coachHome .pc-tiles strong{font-size:14px}
 #coachHome .pc-create-utils button{font-size:12px;padding:4px}
 #coachHome .pc-start-page{padding:15px 15px 120px}
 }`;document.head.append(mobileStyle)
 const wide=matchMedia('(min-width:768px)');
 // Match the live breakpoint used by mobile-navigation.js, including after rotation.
 const eligible=()=>(wide.matches||window.PSMobileEditors?.enabled)&&!document.body.matches('.ps-player-idp-only');
 const goBoard=()=>menu.querySelector('[data-app=board]:not([data-train])')?.click();
 const goVault=()=>byId('psTrainBtn')?.click();
 const make=(tag,name,cls)=>{
   const e=document.createElement(tag);e.className=cls||'';e.textContent=name||'';
   if(tag==='button')e.type='button';return e;
 };
 const nav=(name,path,action)=>{
   const b=make('button','','pc-link');
   b.append(make('span',name));
   b.setAttribute('aria-label',name);
   b.insertAdjacentHTML('afterbegin','<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="'+path+'"/></svg>');
   b.onclick=e=>{
     if(!scope()){e.stopPropagation();byId('psAcctWrap')?.querySelector('.acct-btn')?.click();return}
     if(action){e.stopPropagation();action()}
     // Home bubbles to appSeg so the shell clears team navigation and marks the active page.
   };
   return b;
 };
 const content=make('div','','pc-content'),header=make('header'),remember=make('input');
 remember.type='checkbox';
 const option=make('label','시작 화면으로 설정');
 option.prepend(remember);
 header.append(make('h1','홈'),option);
 const choices=make('section','','pc-choices'),list=make('section','','pc-recent');
 const recent=make('div','','pc-recent-head'),all=make('button','보관함 전체 ›');
 recent.append(make('h2','보관함 최근 자료'),all);
 // Static examples use the editor's 105 × 68 m pitch at four units per metre.
 const lines=`<rect x="30" y="14" width="420" height="272"/>
   <path d="M240 14V286"/><circle cx="240" cy="150" r="36.6"/><circle cx="240" cy="150" r="1.65" fill="currentColor" stroke="none"/>
   ${['','translate(480 0) scale(-1 1)'].map(t=>`<g transform="${t}">
     <path d="M30 69.4H96V230.6H30M30 113.4H52V186.6H30M96 120.75a36.6 36.6 0 0 1 0 58.5M30 135.35H20v29.3h10M30 18a4 4 0 0 0 4-4M30 282a4 4 0 0 1 4 4"/>
     <circle cx="74" cy="150" r="1.6" fill="currentColor" stroke="none"/>
   </g>`).join('')}`;
 const formation=[[1,67,150],[3,144,52],[4,127,114],[5,127,186],[2,144,248],[6,205,150],
   [8,265,82],[10,265,218],[11,352,56],[9,377,150],[7,352,244]];
 const boardArt=`<defs>
   <pattern id="pcGrass" patternUnits="userSpaceOnUse" x="30" width="70" height="70"><image width="70" height="70"/></pattern>
   <pattern id="pcMow" width="60" height="300" x="30" patternUnits="userSpaceOnUse"><path fill="#043c20" opacity=".16" d="M0 0h30v300H0Z"/></pattern>
   <radialGradient id="pcLight" r="70%"><stop stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#002b19" stop-opacity=".34"/></radialGradient>
   </defs>
   <rect width="480" height="300" fill="url(#pcGrass)"/>
   <rect width="480" height="300" fill="url(#pcMow)"/><rect width="480" height="300" fill="url(#pcLight)"/>
   <g color="white" stroke="currentColor" stroke-width="1.6" opacity=".91" fill="none">${lines}</g>
   <g font-size="13" font-weight="800" text-anchor="middle">
     ${formation.map(([n,x,y])=>`<g transform="translate(${x} ${y})">
       <circle cy="2" r="14.5" fill="#08261e" opacity=".42"/>
       <circle r="13.5" fill="${n===1?'#ffce44':'#152747'}" stroke="white" stroke-width="2"/>
       <text y="4.6" fill="${n===1?'#152747':'white'}">${n}</text>
     </g>`).join('')}
   </g>`;
 // 4v4+3. The two end players and central player are neutral.
 const trainingArt=`<defs>
   <pattern id="pcGrid" width="8.4" height="8" x="30" y="14" patternUnits="userSpaceOnUse"><path d="M0 8V0H8" fill="none" stroke="#dce3ec" stroke-width="1.2"/></pattern>
   <marker id="pcArrow" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto"><path fill="#1d3552" d="M0 0L10 5 0 10 2 5Z"/></marker>
   <g id="pcCone"><ellipse cy="6" rx="9" ry="2.6" fill="#263545" opacity=".17"/><path fill="#ff8429" stroke="#c8550e" d="M-8 6h16v-2H6L1-7h-2L-6 4h-2Z"/><path stroke="white" stroke-width="2" d="M-4 1h8"/></g>
   <path id="pcBib" d="M-10 -17L-5 -18Q0 -8 5 -18L10 -17Q8 -8 14 -5L13 16Q0 19 -13 16L-14 -5Q-8 -8 -10 -17Z" transform="scale(.76)" stroke="#203741" stroke-width="1.6"/>
   </defs>
   <rect width="480" height="300" fill="url(#pcGrid)"/>
   <g color="#8b95a3" stroke="currentColor" stroke-width="1.4" opacity=".66" fill="none">${lines}</g>
   <rect x="105" y="42" width="270" height="216" fill="#6b9fd8" fill-opacity=".1" stroke="#6486ad" stroke-width="1.7"/>
   ${[[105,42],[375,42],[375,258],[105,258]].map(([x,y])=>`<use href="#pcCone" x="${x}" y="${y}"/>`).join('')}
   <g fill="none" stroke="#1d3552" stroke-width="2.4" stroke-linecap="round" marker-end="url(#pcArrow)">
     <path d="M120 138L164 95"/><path d="M192 94L227 136"/><path d="M253 136L290 95"/>
     <path d="M195 212Q248 228 270 185" stroke-dasharray="5 6"/>
   </g>
   ${[['#38bdf8',[[178,82],[303,82],[178,214],[307,216]]],['#ff718a',[[159,146],[218,177],[275,148],[332,165]]],['#facc15',[[105,150],[240,150],[375,150]]]].map(([color,players])=>players.map(([x,y])=>`<use href="#pcBib" fill="${color}" x="${x}" y="${y}"/>`).join('')).join('')}`;
 function choose(name,train){
   const b=make('button');
   b.append(make('span',name));
   b.insertAdjacentHTML('beforeend',`<svg class="${train?'pc-training':'pc-board'}" viewBox="0 0 480 300" aria-hidden="true">
     ${train?trainingArt:boardArt}
     <g transform="translate(${train?'124 159':'223 141'})"><circle r="6.6" fill="white" stroke="#203040"/><path fill="#152130" d="M0-3 3-1 2 2.5H-2L-3-1ZM-3-5H3L0-6ZM4-3 6 1 6-3ZM-4-3-6 1-6-3ZM-4 3-4 5-1 6ZM4 3 4 5 1 6Z"/></g>
   </svg>`);
   b.dataset.kind=train?'train':'board';
   b.onclick=()=>!wide.matches&&!train?goBoard():launch(b.dataset.kind);
   choices.append(b);
 }
 choose('작전판',false);choose('훈련 설계',true);
 const community=make('button','','pc-community');
 community.dataset.kind='community';
 community.append(make('span','커뮤니티'));
 community.onclick=()=>menu.querySelector('button[data-app="community"]')?.click();
 community.insertAdjacentHTML('beforeend',`<svg viewBox="0 0 480 300" aria-hidden="true" class="pc-conversation">
   <defs>
     <linearGradient id="pcSky" x2="1" y2="1"><stop stop-color="#eff5fc"/><stop offset="1" stop-color="#dce9f8"/></linearGradient>
     <linearGradient id="pcInk" x2="0" y2="1"><stop stop-color="#304d78"/><stop offset="1" stop-color="#172d50"/></linearGradient>
   </defs>
   <rect width="480" height="300" fill="url(#pcSky)"/>
   <g fill="none" stroke="white" stroke-width="2.4" opacity=".85">
     <rect x="30" y="15" width="420" height="270"/>
     <path d="M240 15V285M30 70h66v160H30m420 0h-66V70h66M30 114h20v72H30m420 0h-20v-72h20"/>
     <circle cx="240" cy="150" r="37"/>
   </g>
   <path fill="url(#pcInk)" d="M237 118h110a29 29 0 0 1 29 29v51a29 29 0 0 1-29 29h-2v29l-37-29h-71a29 29 0 0 1-29-29v-51a29 29 0 0 1 29-29Z"/>
   <g fill="white"><circle cx="277" cy="178" r="7"/><circle cx="303" cy="178" r="7"/><circle cx="329" cy="178" r="7"/></g>
   <path fill="white" stroke="#203858" stroke-width="4" stroke-linejoin="round" d="M136 48h114a32 32 0 0 1 32 32v54a32 32 0 0 1-32 32h-72l-43 33v-33a32 32 0 0 1-31-32V80a32 32 0 0 1 32-32Z"/>
   <g transform="translate(193 107)" stroke="#203858" stroke-width="3" stroke-linejoin="round" fill="#203858">
     <circle r="37" fill="white"/>
     <path d="M0-15 15-5 9 12H-9L-15-5Z"/>
     ${[0,72,144,216,288].map(a=>`<path transform="rotate(${a})" d="M0-15V-28L-9-35Q0-38 9-35L0-28Z"/>`).join('')}
   </g>
 </svg>`);
 choices.append(community);
 // Reuse the bundled grass tile already loaded by the board. Never read the user's pitch or photos.
 const grass=choices.querySelector('#pcGrass image');
 function loadGrass(){
   if(home.hidden||grass.hasAttribute('href'))return;
   const turf=board()?.PITCH_IMG?.real;
   if(turf)grass.setAttribute('href',turf);
 }
 byId('fBoard')?.addEventListener('load',loadGrass);
 const shortcuts=make('section','','pc-create'),quickHead=make('div','','pc-recent-head'),actions=make('div','','pc-create-utils')
 const tiles=make('div','','pc-tiles')
 quickHead.append(make('h2','바로 만들기'),actions)
 const quickTypes=[
   ['book','패턴북','북','#7a5cff','여러 장면을 단계별로 구성합니다.'],
   ['setpiece','세트피스','SP','#40a5a4','코너킥과 프리킥을 설계합니다.'],
   ['meeting','미팅 자료','M','#db9d32','장면과 핵심 포인트를 슬라이드로 만듭니다.'],
   ['opp','상대 분석','상','#d22e39','상대의 주요 선수와 경기 국면을 정리합니다.'],
   ['analysis','팀 등록','팀','#396bf5','팀과 선수 명단을 등록합니다.']
 ]
 for(const [kind,title,mark,color,help] of quickTypes){
    const b=make('button'),badge=make('span',mark)
    b.dataset.kind=kind;b.title=help
    badge.style.background=color;badge.setAttribute('aria-hidden',true)
    b.append(badge,make('strong',title))
    b.onclick=()=>launch(kind)
    tiles.append(b)
 }
 for(const [kind,title,icon] of [
   ['examples','예시 담기','M3 5h6l2 2h10v13H3z M12 10v7 M8.5 13.5h7'],
   ['import','파일에서 가져오기','M5 15v5h14v-5 M12 3v12 M7 10l5 5 5-5']
 ]){
    const b=make('button',title);b.dataset.kind=kind
    b.insertAdjacentHTML('afterbegin','<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icon+'"/></svg>')
    b.onclick=()=>launch(kind);actions.append(b)
 }
 shortcuts.append(quickHead,tiles)
 content.append(header,choices,shortcuts,recent,list);home.append(content)
 let opening=false
 async function launch(kind){
   if(opening||home.hidden||!eligible())return;
   const team=scope(),visit=generation;
   if(!team)return;
   opening=true;
   try{
     // On a cold phone launch, board restoration can finish before training-lineup.js.
     const w=await ready(!wide.matches&&kind==='train');
     if(home.hidden||team!==scope()||visit!==generation||content.hidden)return;
     if(!w){list.textContent='자료를 열 수 없습니다. 다시 시도해 주세요.';return}
     if(w.psPhoneBoardReadOnly()||w.document.body.classList.contains('ps-viewonly')){
       goVault();return;
     }
     if(kind==='analysis'){
       window.__psShowApp('analysis');
       const frame=byId('fAnalysis');
       for(let i=0;i<120&&team===scope()&&document.body.dataset.psApp==='analysis';i++){
         const doc=frame.contentDocument;
         const add=doc?.querySelector('main:not([inert]) #addTeam');
         if(add&&typeof add.onclick==='function'){
           if(doc.getElementById('teamForm')?.hidden)add.click();
           doc.getElementById('teamName')?.focus();
           return;
         }
         await new Promise(r=>setTimeout(r,40));
       }
       return;
     }
     const editing=w.document.querySelector('#editorModal.on,#vCreateBar.on,#nbSetup[open]')||w.__vaultEdit;
     window.__psShowApp('design');
     if(team!==scope()||document.body.dataset.psApp!=='design')return;
     if(window.psOpenCreationTab?.(kind))return;
     // On single-editor devices keep any open work intact.
     if(editing){w.toast?.('먼저 현재 작업을 저장하고 닫아 주세요.');return}
     w.setView('session');
     w.psStartCreation(kind);
   }finally{opening=false}
 }
 const open=nav('홈','M3 11 12 3l9 8v10h-6v-7H9v7H3Z');
 open.dataset.app='home';
 const train=nav('훈련 설계','M3 4h18v16H3zM12 4v16M3 9h4v6H3m18-6h-4v6h4',()=>startChoice(true));
 train.dataset.trainingHome='1';
 // Let the native phone bar capture its destinations before adding desktop actions.
 function syncRail(){
   if(!eligible()){
     open.remove();train.remove();
     if(!home.hidden&&!document.body.classList.contains('ps-player-idp-only'))goBoard();
     return;
   }
   const pitch=menu.querySelector('[data-app=board]:not([data-train])');
   if(!pitch)return;
   if(open.nextElementSibling!==pitch)pitch.before(open);
   if(wide.matches){if(pitch.nextElementSibling!==train)pitch.after(train)}else train.remove();
 }
 function mountRail(){
   wide.addEventListener('change',syncRail);
   new MutationObserver(syncRail).observe(document.body,{attributes:true,attributeFilter:['class']});
   syncRail();
 }
 if(document.readyState==='loading'||document.readyState==='interactive')document.addEventListener('DOMContentLoaded',mountRail,{once:true});
 else mountRail();
 async function ready(needTraining=false){
   for(let i=0;i<80;i++){
     const w=board();
     if(w?.__boardRestoreDone&&(!needTraining||typeof w.psStartCreation==='function')&&w.psVaultUnlocked?.())return w;
     await new Promise(resolve=>setTimeout(resolve,75));
   }
 }
 // The shell receives no storage event for its own sync writes. Read the new
 // revision on sync completion too, without replacing an open search form.
 let refreshFiles;
 function watchFiles(active,paint,failed){
   let revision,request=0,waiting=false;
   function message(){
     const state=window.PSSync?.state?.();
     if(state?.kind==='ok')return '';
     if(state?.kind==='bad'||state?.reason)return '이 기기에 받은 자료가 없습니다. 연결과 동기화 상태를 확인해 주세요.';
     return '보관함 자료를 확인하는 중입니다.';
   }
   async function read(){
     if(refreshFiles!==read||!active())return;
     let next;
     try{next=localStorage.getItem('cs_lib_rev')}catch{failed();return}
     if(next===revision&&(!waiting||waiting===message()))return;
     revision=next;
     const id=++request;
     const current=()=>refreshFiles===read&&id===request&&active();
     try{
       const w=await ready();
       if(!current())return;
       if(!w)throw Error();
       const files=(await w.libGet()).filter(f=>f&&!f.deleted&&!f.tpl&&f.libId);
       if(!current())return;
       if(revision!==localStorage.getItem('cs_lib_rev'))return read();
       waiting=!files.length&&message();
       paint(files,waiting,w);
     }catch{
       if(current()){revision=undefined;failed()}
     }
   }
   refreshFiles=read;
   return read();
 }
 window.addEventListener('ps-sync-state',()=>refreshFiles?.());
 window.addEventListener('storage',e=>{if(e.key==='cs_lib_rev')refreshFiles?.()});
 const landing=make('section','','pc-content pc-start-page');
 landing.hidden=true;
 home.append(landing);
 let generation=0;
 function showHome(){
   generation++;
   refreshFiles=null;
   landing.hidden=true;
   content.hidden=false;
 }
 open.addEventListener('click',showHome);
 new MutationObserver(()=>{if(home.hidden)showHome()}).observe(home,{attributes:true,attributeFilter:['hidden']});
 function button(name,fn){
   const b=make('button',name);b.onclick=fn;return b;
 }
 window.psBoardHome=()=>{
   open.click();
   requestAnimationFrame(()=>{if(!home.hidden)startChoice(false)});
 };
 function startChoice(training){
   const workspace=scope();
   if(!workspace)return;
   if(home.hidden)open.click();
   const visit=++generation;
   content.hidden=true;
   landing.hidden=false;
   home.scrollTop=0;
   let busy=false;
   const title=make('h1',training?'훈련 설계':'작전판');
   const options=make('div','','pc-start-options'),status=make('p');
   status.setAttribute('role','status');
   const active=()=>visit===generation&&!home.hidden&&workspace===scope();
   async function run(fn){
     if(busy)return;
     busy=true;
     try{
       const w=await ready();
       if(!active())return;
       if(!w)throw Error();
       await fn(w);
     }catch{if(active())status.textContent='자료를 열 수 없습니다. 다시 시도해 주세요.'}
     finally{busy=false}
   }
   function enter(w,record,template){
     if(!active())return;
     if(w.document.querySelector('#editorModal.on')){
       showHome();goVault();return;
     }
     if(record){
       showHome();goVault();w.__psVaultOpenItem(record,w.psPhoneBoardReadOnly()||!w.canEditItem(record,1));return;
     }
     if(w.psPhoneBoardReadOnly()){status.textContent='이 기기에서는 저장된 자료를 볼 수 있습니다.';return}
     showHome();
     if(training){
       goVault();
       if(!template&&w.__editorDraft){w.document.getElementById('dfNew')?.click();return}
       w.openEditor(null,'train',template);
     }else{
       goBoard();w.__psPages.newBoard();
     }
   }
   async function explorer(){
     if(!active())return;
     recentSection.hidden=true;
     title.textContent='자료 탐색기';
     const search=make('input');search.type='search';search.placeholder='자료명 검색';search.setAttribute('aria-label','자료명 검색');
     const list=make('div','','pc-start-list'),detail=make('section');
     const cols=make('div','','pc-start-columns');cols.append(list,detail);
     const pager=make('div');
     const people=make('input');
     people.type='number';people.min='1';people.step='1';people.placeholder='전체 인원';
     const peopleLabel=make('label','참가 인원 (명) ');
     peopleLabel.append(people);
     const time=make('input');
     time.type='number';time.min='1';time.step='1';time.placeholder='제한 없음';
     const timeLabel=make('label','사용 가능한 시간 (분) ');
     timeLabel.append(time);
     options.replaceChildren(search,...(training?[peopleLabel,timeLabel]:[]),cols,pager);
     const example={name:'6대2 이동 론도',overview:'패스한 뒤 수비수의 등 뒤에서 벗어나 다시 받을 각도를 만듭니다.'};
     const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/(\d)\s*(?:vs\.?|v|대)\s*(?=\d)/g,'$1대');
     let items=[];
     function searchable(row){
       const stages=Array.isArray(row.trainings)?row.trainings:[];
       return normalize([row,...stages].flatMap(stage=>[stage.name,stage.overview,stage.method,stage.coaching,stage.prog]).filter(Boolean).join(' '));
     }
     const index=new Map();
     let exampleDetail=example,selected;
     function matchingNote(row){
       const words=normalize(search.value).trim().split(/\s+/).filter(word=>word&&!normalize(row.name).includes(word));
       if(!words.length)return '';
       let best='',score=0;
       for(const stage of [row,...(Array.isArray(row.trainings)?row.trainings:[])].filter(Boolean)){
         for(const [field,label] of [['coaching','코칭 포인트'],['method','진행 방법'],['overview','훈련 목표'],['prog','발전 방법']]){
           for(const line of String(stage[field]||'').split(/\r?\n/)){
             const text=normalize(line);
             const hits=words.filter(word=>text.includes(word)).length;
             if(hits>score){score=hits;best=label+' · '+line.trim()}
           }
         }
       }
       return best;
     }
     function participants(stage){
       const roster=stage?.roster;
       const valid=value=>['string','number'].includes(typeof value)&&String(value).trim()!==''&&Number.isSafeInteger(Number(value))&&Number(value)>=0;
       return roster&&valid(roster.field)&&valid(roster.gk)?Number(roster.field)+Number(roster.gk):null;
     }
     function stagesOf(row){
       return Array.isArray(row.trainings)&&row.trainings.length?row.trainings:[row];
     }
     function totalMinutes(stages){
       const durations=stages.map(stage=>Number(stage?.minutes));
       if(!durations.every(n=>Number.isFinite(n)&&n>0))return null;
       return Number(durations.reduce((sum,n)=>sum+n,0).toFixed(6));
     }
     function setupSummary(row){
       const stages=stagesOf(row),parts=[];
       const counts=stages.map(participants),total=totalMinutes(stages);
       if(stages.length>1)parts.push(stages.length+'단계');
       if(counts.every(n=>n!==null)){
         const low=Math.min(...counts),high=Math.max(...counts);
         parts.push('참가 '+low+(low===high?'':'~'+high)+'명');
       }
       if(total!==null)parts.push((stages.length>1?'총 ':'')+total+'분');
       else if(stages.length>1)parts.push('총시간 미확인');
       const spaces=[...new Set(stages.map(stage=>stage?.space).filter(value=>typeof value==='string'&&value.trim()).map(value=>value.trim()))];
       if(spaces.length)parts.push(spaces.join(' / '));
       return parts.join(' · ');
     }
     function select(r){
       selected=r;
       const note=training&&matchingNote(r===example?exampleDetail:r);
       detail.replaceChildren(make('h3',r.name),make('p',note||r.overview||r.method||r.folder||''));
       const setup=training&&setupSummary(r===example?exampleDetail:r);
       if(setup)detail.append(make('p',setup));
       detail.append(button(training?'훈련 설계 열기':'보드 열기',()=>run(async win=>{
         if(r===example){
           const res=await fetch('rondo-angle.json');
           if(!res.ok)throw Error();
           const template=await res.json();enter(win,null,template);
         }else{
           const saved=(await win.libGet()).find(item=>item.libId===r.libId&&!item.deleted);
           if(!saved)throw Error();
           enter(win,saved);
         }
       })));
     }
     function filter(){
       const words=normalize(search.value).trim().split(/\s+/);
       const matches=items.filter(r=>{
         if(!words.every(word=>index.get(r).includes(word)))return false;
         if(!training)return true;
         if(!people.validity.valid||!time.validity.valid)return false;
         const row=r===example?exampleDetail:r;
         const stages=stagesOf(row);
         if(people.value&&!stages.every(stage=>participants(stage)===people.valueAsNumber))return false;
         if(!time.value)return true;
         const total=totalMinutes(stages);
         return total!==null&&total<=time.valueAsNumber;
       });
       const pageSize=40;
       function renderPage(start,preferred){
         const page=matches.slice(start,start+pageSize);
         list.replaceChildren();detail.replaceChildren();pager.replaceChildren();
         for(const r of page)list.append(button((r===example?'예시 · ':'')+r.name,()=>select(r)));
         list.scrollTop=0;
         if(page.length)select(page.includes(preferred)?preferred:page[0]);
         else list.textContent='조건에 맞는 자료가 없습니다.';
         pager.hidden=matches.length<=pageSize;
         if(!pager.hidden){
           const prev=button('이전 결과',()=>renderPage(start-pageSize));
           const next=button('다음 결과',()=>renderPage(start+pageSize));
           prev.disabled=start===0;next.disabled=start+pageSize>=matches.length;
           pager.append(prev,make('span',' '+(start+1)+'–'+(start+page.length)+' / '+matches.length+' '),next);
         }
       }
       const position=Math.max(0,matches.indexOf(selected));
       renderPage(Math.floor(position/pageSize)*pageSize,selected);
     }
     time.oninput=people.oninput=search.oninput=filter;search.focus();
     status.textContent='자료를 불러오는 중입니다.';
     await watchFiles(active,(files,waiting)=>{
       items=files.filter(matchesType);
       if(training)items.push(example);
       selected=items.find(r=>r===selected||r.libId&&r.libId===selected?.libId);
       index.clear();
       for(const r of items)index.set(r,searchable(r===example?exampleDetail:r));
       status.textContent=waiting||'';
       filter();
     },()=>{status.textContent='자료를 불러오지 못했습니다.'});
     async function indexExample(){
       search.placeholder='자료명, 진행 방법, 코칭 포인트 검색';
       try{
         const response=await fetch('rondo-angle.json');
         if(response.ok){
           exampleDetail=await response.json();
           index.set(example,searchable(exampleDetail));
           if(active()&&search.isConnected){
             if(search.value.trim()||people.value||time.value)filter();else if(selected===example)select(example);
           }
         }
       }catch{/* Saved files remain searchable offline. */}
     }
     if(training&&active())void indexExample();
   }
   options.append(button(training?'새 훈련 만들기':'새 보드 만들기',()=>run(w=>enter(w))),
     button(training?'저장된 훈련 불러오기':'저장된 보드 불러오기',()=>run(explorer)));
   const recentSection=make('section'),rows=make('div','','pc-recent');
   const listHead=make('div','','pc-recent-head');
   listHead.append(make('h2',training?'최근 훈련 자료':'최근 보드 자료'),button('보관함 전체 ›',goVault));
   recentSection.append(listHead,rows);
   rows.textContent='자료를 불러오는 중입니다.';
   landing.replaceChildren(title,options,status,recentSection);
   const matchesType=f=>(f.type||'train')===(training?'train':'board');
   watchFiles(active,(library,waiting)=>{
     const files=library.filter(matchesType);
     const date=f=>Number(f.editedAt||f.savedAt)||0;
     rows.replaceChildren();
     for(const f of files.sort((a,b)=>date(b)-date(a)).slice(0,6)){
       const row=button('',()=>run(async win=>{
         const current=(await win.libGet()).find(r=>r.libId===f.libId&&!r.deleted);
         if(!current)throw Error();
         enter(win,current);
       }));
       const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
       icon.setAttribute('class','pc-file-icon');
       icon.setAttribute('viewBox','0 0 36 24');
       icon.setAttribute('aria-hidden','true');
       const shape=document.createElementNS(icon.namespaceURI,'path');
       shape.setAttribute('d',training
         ? 'M9 20 16.5 3h3L27 20M6 20h24M14 9h8M12 14h12'
         : 'M3 2h30q1 0 1 1v18q0 1-1 1H3q-1 0-1-1V3q0-1 1-1ZM18 2v20M2 8h5v8H2M34 8h-5v8h5M22 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0');
       icon.append(shape);
       const info=make('span');info.append(make('b',f.name),make('small',(training?'훈련':'작전판')+' · '+((training?f.trainings:f.pages)?.length||1)+'페이지'));
       row.append(icon,info,make('span','›'));rows.append(row);
     }
     if(!rows.childElementCount)rows.textContent=waiting||'보관함에 저장된 자료가 없습니다.';
   },()=>{rows.textContent='자료를 불러오지 못했습니다.'});
   title.tabIndex=-1;title.focus();
 }
 menu.addEventListener('click',event=>{
   if(!wide.matches||!event.isTrusted||!eligible()||!scope()||!event.target.closest('[data-app=board]:not([data-train])'))return;
   if(home.hidden&&!startsAtHome(scope()))return;
   event.preventDefault();event.stopImmediatePropagation();startChoice(false);
 },true);
 const startsAtHome=key=>localStorage.getItem('ps_coach_start_v1:'+key)==='1';
 let ticket=0,owner=null;
 remember.onchange=()=>{if(owner&&scope()===owner)localStorage.setItem('ps_coach_start_v1:'+owner,remember.checked?'1':'0')};
 all.onclick=goVault;
 function update(){
   const current=++ticket;
   list.replaceChildren();
   owner=home.hidden?null:scope();
   if(!owner||content.hidden)return;
   const active=()=>current===ticket&&!home.hidden&&!content.hidden&&owner===scope();
   loadGrass();
   home.scrollTop=0;
   remember.checked=startsAtHome(owner);
   list.textContent='최근 자료를 불러오는 중입니다.';
   watchFiles(active,(files,waiting,w)=>{
     const rows=files.filter(f=>f.name);
     list.replaceChildren();
     const date=f=>Number(f.editedAt||f.savedAt)||0;
     for(const file of rows.sort((a,b)=>date(b)-date(a)).slice(0,6)){
       const row=make('button'),time=date(file);
       row.append(make('small',file.book?'패턴북':({board:'작전판',train:'훈련 설계',setpiece:'세트피스',meeting:'미팅'})[file.type]||'보관함'),
         make('b',file.name),make('small',time?new Date(time).toLocaleDateString():''));
       row.onclick=async()=>{
         if(!active())return;
         const record=(await w.libGet()).find(f=>!f.deleted&&f.libId===file.libId);
         if(!record||!active())return;
         goVault();w.__vaultOpenView(record);
       };
       list.append(row);
     }
     if(!list.childElementCount)list.textContent=waiting||'보관함에 저장된 자료가 없습니다.';
   },()=>{list.textContent='보관함을 불러오지 못했어요.'});
 }
 new MutationObserver(update).observe(home,{attributes:true,attributeFilter:['hidden']});
 window.addEventListener('ps-auth-state',()=>{
   if(!home.hidden&&scope()!==owner){
     showHome();
     if(!scope()){list.replaceChildren();goBoard()}
     else update();
   }
 });
 let startPending=!location.search&&!location.hash;
 // A delayed account response must never replace a screen the coach already chose.
 menu.addEventListener('click',()=>{startPending=false},{capture:true});
 function openStart(){
   if(document.body.classList.contains('ps-booting')||!startPending||!eligible()||!open.isConnected)return;
   const key=scope();
   if(!key)return;
   startPending=false;
   const w=board();
   if((wide.matches&&!startsAtHome(key))||document.body.dataset.psApp!=='board'||window.__psSafeBoot||
      document.querySelector('dialog[open]')||w?.__editorDraft||w?.document.querySelector('#editorModal.on'))return;
   open.click();
 }
 window.addEventListener('ps-shell-ready',openStart);
 window.addEventListener('load',openStart);
 window.addEventListener('ps-auth-state',()=>{if(document.readyState==='complete')openStart()});
})();
