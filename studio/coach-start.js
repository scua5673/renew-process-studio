/* The home page uses the shell's tab navigation. Documents stay in Studio's vault. */
(()=>{
 const byId=id=>document.getElementById(id);
 const menu=byId('appSeg'),home=byId('coachHome'),board=()=>byId('fBoard')?.contentWindow;
 if(!menu||!home)return;
 const scope=()=>window.PSSync?.dataUnlocked?.()&&window.PSSync.session()?.uid+'|'+window.PSSync.activeWs();
 const wide=matchMedia('(min-width:768px)');
 // ps-real-phone is refreshed on tab changes only. Use the live width when resizing.
 const eligible=()=>wide.matches&&document.documentElement.dataset.psDevice!=='phone'&&!document.body.matches('.ps-player-idp-only,.ps-mobile-six');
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
 const pitch='<svg viewBox="0 0 340 150" aria-hidden="true"><g fill="none" stroke="white" stroke-opacity=".55" stroke-width="1.4"><rect x="12" y="10" width="316" height="130" rx="2"/><path d="M170 10v130 M12 40h46v70H12 M328 40h-46v70h46"/><circle cx="170" cy="75" r="22"/></g>';
 function choose(name,train){
   const b=make('button'),dots=train?[[88,46],[197,40],[138,74],[197,108],[88,105],[249,74]]:[[44,75],[89,30],[108,57],[108,95],[89,122],[159,75],[190,38],[190,110],[254,31],[266,76],[254,120]];
   const path='<path d="M88 46L197 40L138 74L197 108L88 105Z" stroke="white" stroke-width="2" stroke-dasharray="6 4" fill="none"/>';
   b.append(make('span',name));
   b.insertAdjacentHTML('beforeend',pitch+(train?path:'')+dots.map(([x,y],i)=>'<circle stroke="white" stroke-width="1.5" fill="'+(train&&i>=3?'var(--c-warn)':'var(--c-ink)')+'" cx="'+x+'" cy="'+y+'" r="7"/>').join('')+'</svg>');
   b.onclick=train?startTraining:goBoard;
   choices.append(b);
 }
 choose('작전판',false);choose('훈련 설계',true);
 content.append(header,choices,recent,list);home.append(content);
 const open=nav('홈','M3 11 12 3l9 8v10h-6v-7H9v7H3Z');
 open.dataset.app='home';
 const train=nav('훈련 설계','M3 4h18v16H3zM12 4v16M3 9h4v6H3m18-6h-4v6h4',startTraining);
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
 async function startTraining(){
   const owner=scope();
   if(!owner)return;
   goVault();
   const w=await ready();
   if(!w||scope()!==owner||document.body.dataset.psApp!=='design'||w.psPhoneBoardReadOnly?.()||w.document.querySelector('#editorModal.on'))return;
   if(w.__editorDraft){w.document.getElementById('dfNew')?.click();return}
   w.openEditor(null,'train');
 }
 let ticket=0,owner=null;
 remember.onchange=()=>{if(owner&&scope()===owner)localStorage.setItem('ps_coach_start_v1:'+owner,remember.checked?'1':'0')};
 all.onclick=goVault;
 async function update(){
   const current=++ticket;
   list.replaceChildren();
   owner=home.hidden?null:scope();
   if(!owner)return;
   const active=()=>current===ticket&&!home.hidden&&owner===scope();
   home.scrollTop=0;
   remember.checked=localStorage.getItem('ps_coach_start_v1:'+owner)==='1';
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
 window.addEventListener('load',async()=>{
   if(location.search||location.hash||!eligible())return;
   const w=await ready(),key=scope();
   if(!w||!key||!open.isConnected||localStorage.getItem('ps_coach_start_v1:'+key)!=='1')return;
   if(document.body.dataset.psApp==='board'&&!document.querySelector('dialog[open]')&&!w.__editorDraft&&!w.document.querySelector('#editorModal.on'))open.click();
 });
})();
