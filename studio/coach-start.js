/* The home page uses the shell's tab navigation. Documents stay in Studio's vault. */
(()=>{
 const byId=id=>document.getElementById(id);
 const menu=byId('appSeg'),home=byId('coachHome'),board=()=>byId('fBoard')?.contentWindow;
 if(!menu||!home)return;
 const scope=()=>window.PSSync?.dataUnlocked?.()&&window.PSSync.session()?.uid+'|'+window.PSSync.activeWs();
 const wide=matchMedia('(min-width:768px)');
 // Match the live breakpoint used by mobile-navigation.js, including after rotation.
 const eligible=()=>wide.matches&&!document.body.matches('.ps-player-idp-only,.ps-mobile-six');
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
 recent.append(make('h2','최근 작업'),all);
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
   b.onclick=()=>startChoice(train);
   choices.append(b);
 }
 choose('작전판',false);choose('훈련 설계',true);
 // Reuse the bundled grass tile already loaded by the board. Never read the user's pitch or photos.
 const grass=choices.querySelector('#pcGrass image');
 function loadGrass(){
   if(home.hidden||grass.hasAttribute('href'))return;
   const turf=board()?.PITCH_IMG?.real;
   if(turf)grass.setAttribute('href',turf);
 }
 byId('fBoard')?.addEventListener('load',loadGrass);
 content.append(header,choices,recent,list);home.append(content);
 const open=nav('홈','M3 11 12 3l9 8v10h-6v-7H9v7H3Z');
 open.dataset.app='home';
 const train=nav('훈련 설계','M3 4h18v16H3zM12 4v16M3 9h4v6H3m18-6h-4v6h4',()=>startChoice(true));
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
   if(pitch.nextElementSibling!==train)pitch.after(train);
 }
 function mountRail(){
   wide.addEventListener('change',syncRail);
   new MutationObserver(syncRail).observe(document.body,{attributes:true,attributeFilter:['class']});
   syncRail();
 }
 if(document.readyState==='loading'||document.readyState==='interactive')document.addEventListener('DOMContentLoaded',mountRail,{once:true});
 else mountRail();
 async function ready(){
   for(let i=0;i<80;i++){
     const w=board();if(w?.__boardRestoreDone&&w.psVaultUnlocked?.())return w;
     await new Promise(resolve=>setTimeout(resolve,75));
   }
 }
 const dialog=make('dialog','','pc-start-dialog');
 document.body.append(dialog);
 function button(name,fn){
   const b=make('button',name);b.onclick=fn;return b;
 }
 function startChoice(training){
   const workspace=scope();
   if(!workspace||dialog.open)return;
   const title=make('h2',training?'훈련 설계 시작':'작전판 시작');
   const options=make('div','','pc-start-options'),status=make('p');
   status.setAttribute('role','status');
   const active=()=>dialog.open&&workspace===scope();
   async function run(fn){
     if(dialog.dataset.busy)return;
     dialog.dataset.busy='1';
     try{
       const w=await ready();
       if(!active())return;
       if(!w)throw Error();
       await fn(w);
     }catch{if(active())status.textContent='자료를 열 수 없습니다. 다시 시도해 주세요.'}
     finally{delete dialog.dataset.busy}
   }
   function enter(w,record,template){
     if(!active())return;
     if(w.document.querySelector('#editorModal.on')){
       dialog.close();goVault();return;
     }
     if(record){
       dialog.close();goVault();w.__psVaultOpenItem(record,w.psPhoneBoardReadOnly()||!w.canEditItem(record,1));return;
     }
     if(w.psPhoneBoardReadOnly()){status.textContent='이 기기에서는 저장된 자료를 볼 수 있습니다.';return}
     dialog.close();
     if(training){
       goVault();
       if(!template&&w.__editorDraft){w.document.getElementById('dfNew')?.click();return}
       w.openEditor(null,'train',template);
     }else{
       goBoard();w.PSOpenChooser?.leave(w);w.__psPages.newBoard();
     }
   }
   async function explorer(w){
     const rows=(await w.libGet()).filter(r=>!r.deleted&&!r.tpl&&r.libId&&(r.type||'train')===(training?'train':'board'));
     if(!active())return;
     title.textContent='자료 탐색기';
     const search=make('input');search.type='search';search.placeholder='자료명 검색';search.setAttribute('aria-label','자료명 검색');
     const list=make('div','','pc-start-list'),detail=make('section');
     const cols=make('div','','pc-start-columns');cols.append(list,detail);
     options.replaceChildren(search,cols);
     const example={name:'6대2 이동 론도',overview:'패스한 뒤 수비수의 등 뒤에서 벗어나 다시 받을 각도를 만듭니다.'};
     function select(r){
       detail.replaceChildren(make('h3',r.name),make('p',r.overview||r.method||r.folder||''));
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
       const matches=(training?[...rows,example]:rows).filter(r=>r.name?.toLowerCase().includes(search.value.trim().toLowerCase()));
       list.replaceChildren();detail.replaceChildren();
       for(const r of matches)list.append(button((r===example?'예시 · ':'')+r.name,()=>select(r)));
       if(matches.length)select(matches[0]);else list.textContent='조건에 맞는 자료가 없습니다.';
     }
     search.oninput=filter;filter();search.focus();
   }
   options.append(button(training?'새 훈련 만들기':'새 보드 만들기',()=>run(w=>enter(w))),
     button(training?'저장된 훈련 불러오기':'저장된 보드 불러오기',()=>run(explorer)));
   dialog.replaceChildren(title,options,status,button('닫기',()=>dialog.close()));
   dialog.showModal();
 }
 menu.addEventListener('click',event=>{
   if(!event.isTrusted||home.hidden||!scope()||!event.target.closest('[data-app=board]:not([data-train])'))return;
   event.preventDefault();event.stopImmediatePropagation();startChoice(false);
 },true);
 const startsAtHome=key=>localStorage.getItem('ps_coach_start_v1:'+key)!=='0';
 let ticket=0,owner=null;
 remember.onchange=()=>{if(owner&&scope()===owner)localStorage.setItem('ps_coach_start_v1:'+owner,remember.checked?'1':'0')};
 all.onclick=goVault;
 async function update(){
   const current=++ticket;
   list.replaceChildren();
   owner=home.hidden?null:scope();
   if(!owner)return;
   const active=()=>current===ticket&&!home.hidden&&owner===scope();
   loadGrass();
   home.scrollTop=0;
   remember.checked=startsAtHome(owner);
   list.textContent='최근 작업을 불러오는 중입니다.';
   try{
     const w=await ready();
     if(!active())return;
     if(!w){list.textContent='보관함을 불러오지 못했어요.';return}
     const rows=(await w.libGet()).filter(f=>!f.deleted&&!f.tpl&&f.libId&&f.name);
     if(!active())return;
     list.replaceChildren();
     const date=f=>Number(f.editedAt||f.savedAt)||0;
     for(const file of rows.sort((a,b)=>date(b)-date(a)).slice(0,6)){
       const row=make('button'),time=date(file);
       row.append(make('small',({board:'작전판',train:'훈련 설계',setpiece:'세트피스',meeting:'미팅'})[file.type]||'보관함'),
         make('b',file.name),make('small',time?new Date(time).toLocaleDateString():''));
       row.onclick=async()=>{
         if(!active())return;
         const record=(await w.libGet()).find(f=>!f.deleted&&f.libId===file.libId);
         if(!record||!active())return;
         goVault();w.__vaultOpenView(record);
       };
       list.append(row);
     }
     if(!list.childElementCount)list.textContent='최근 작업이 없어요.';
   }catch{if(active())list.textContent='보관함을 불러오지 못했어요.'}
 }
 new MutationObserver(update).observe(home,{attributes:true,attributeFilter:['hidden']});
 window.addEventListener('ps-auth-state',()=>{
   if(!home.hidden&&scope()!==owner){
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
   if(!startsAtHome(key)||document.body.dataset.psApp!=='board'||window.__psSafeBoot||
      document.querySelector('dialog[open]')||w?.__editorDraft||w?.document.querySelector('#editorModal.on'))return;
   open.click();
 }
 window.addEventListener('ps-shell-ready',openStart);
 window.addEventListener('load',openStart);
 window.addEventListener('ps-auth-state',()=>{if(document.readyState==='complete')openStart()});
})();
