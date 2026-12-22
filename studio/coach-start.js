/* Optional start page. Explicit deep links, account selection and the native
   mobile start take precedence. All documents open through Studio's vault. */
(()=>{
 const byId=id=>document.getElementById(id);
 const menu=byId('appSeg'),board=()=>byId('fBoard')?.contentWindow;
 if(!menu)return;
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
     e.stopPropagation();
     if(!scope()){byId('psAcctWrap')?.querySelector('.acct-btn')?.click();return}
     action();
   };
   return b;
 };
 const home=make('dialog','','pc-home');
 home.setAttribute('aria-label','홈');
 const header=make('header'),dismiss=make('button','닫기'),remember=make('input');
 remember.type='checkbox';
 const option=make('label','시작 화면으로 설정');
 option.prepend(remember);
 header.append(make('h2','홈'),option,dismiss);
 const choices=make('section','','pc-choices'),list=make('section','','pc-recent');
 const recent=make('div','','pc-recent-head'),all=make('button','보관함 전체 ›');
 recent.append(make('h3','최근 작업'),all);
 const pitch='<svg viewBox="0 0 340 150" aria-hidden="true"><g fill="none" stroke="white" stroke-opacity=".55" stroke-width="1.4"><rect x="12" y="10" width="316" height="130" rx="2"/><path d="M170 10v130 M12 40h46v70H12 M328 40h-46v70h46"/><circle cx="170" cy="75" r="22"/></g>';
 function choose(name,train){
   const b=make('button',name),dots=train?[[88,46],[88,105],[138,74],[197,40],[197,108],[249,74]]:[[44,75],[89,30],[108,57],[108,95],[89,122],[159,75],[190,38],[190,110],[254,31],[266,76],[254,120]];
   const path='<path d="M90 46L197 40L138 74L197 108L88 105Z" stroke="white" stroke-width="2" stroke-dasharray="6 4" fill="none"/>';
   b.insertAdjacentHTML('beforeend',pitch+(train?path:'')+dots.map(([x,y],i)=>'<circle stroke="white" stroke-width="1.5" fill="'+(train&&i>=3?'var(--c-warn)':'var(--c-ink)')+'" cx="'+x+'" cy="'+y+'" r="7"/>').join('')+'</svg>');
   b.onclick=async()=>{
     home.close();
     if(!train){menu.querySelector('[data-app=board]:not([data-train])')?.click();return}
     window.__psShowApp('design');
     const w=await ready();
     if(!w||w.psPhoneBoardReadOnly?.()||w.document.querySelector('#editorModal.on'))return;
     if(w.__editorDraft){w.document.getElementById('dfNew')?.click();return}
     w.openEditor(null,'train');
   };
   choices.append(b);
 }
 choose('작전판',false);choose('훈련 설계',true);
 home.append(header,choices,recent,list);document.body.append(home);
 const open=nav('홈','M3 11 12 3l9 8v10h-6v-7H9v7H3Z',show);
 const train=nav('훈련 설계','M3 4h18v16H3zM12 4v16M3 9h4v6H3m18-6h-4v6h4',()=>choices.lastElementChild.click());
 // Let the native phone bar capture its destinations before adding desktop actions.
 // Its grid deliberately renders every button, so CSS alone would leave a second row.
 function mountRail(){
   const wide=matchMedia('(min-width:768px)');
   function sync(){
     if(!wide.matches||document.body.classList.contains('ps-player-idp-only')){
       open.remove();train.remove();
       if(home.open)home.close();
       return;
     }
     const pitch=menu.querySelector('[data-app=board]:not([data-train])');
     if(!pitch)return;
     if(open.nextElementSibling!==pitch)pitch.before(open);
     if(pitch.nextElementSibling!==train)pitch.after(train);
   }
   wide.addEventListener('change',sync);
   new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});
   sync();
 }
 if(document.readyState==='loading'||document.readyState==='interactive')document.addEventListener('DOMContentLoaded',mountRail,{once:true});
 else mountRail();
 const scope=()=>window.PSSync?.dataUnlocked?.()&&window.PSSync.session()?.uid+'|'+window.PSSync.activeWs();
 async function ready(){
   for(let i=0;i<80;i++){
     const w=board();if(w?.__boardRestoreDone&&w.psVaultUnlocked?.())return w;
     await new Promise(resolve=>setTimeout(resolve,75));
   }
 }
 let ticket=0;
 async function show(){
   const owner=scope(),current=++ticket;
   if(!owner||home.open)return;
   if(board()?.document.querySelector('#editorModal.on'))return;
   remember.checked=localStorage.getItem('ps_coach_start_v1:'+owner)==='1';
   remember.onchange=()=>{if(scope()===owner)localStorage.setItem('ps_coach_start_v1:'+owner,remember.checked?'1':'0')};
   home.dataset.scope=owner;home.showModal();list.textContent='최근 작업을 불러오는 중입니다.';
   const w=await ready();
   if(current!==ticket||!home.open||scope()!==owner)return;
   try{
     const rows=w?(await w.libGet()).filter(f=>!f.deleted&&!f.tpl&&f.libId&&f.name):[];
     if(current!==ticket||scope()!==owner||!home.open)return;
     list.replaceChildren();
     const date=f=>Number(f.editedAt||f.savedAt)||0;
     for(const file of rows.sort((a,b)=>date(b)-date(a)).slice(0,6)){
       const row=make('button'),time=date(file);
       row.append(make('small',({board:'작전판',train:'훈련 설계',setpiece:'세트피스',meeting:'미팅'})[file.type]||'보관함'),
         make('b',file.name),make('small',time?new Date(time).toLocaleDateString():''));
       row.onclick=async()=>{
         const record=(await w.libGet()).find(f=>!f.deleted&&f.libId===file.libId);
         if(!record||scope()!==owner||!home.open||ticket!==current)return;
         home.close();window.__psShowApp('design');w.__vaultOpenView(record);
       };
       list.append(row);
     }
     if(!list.childElementCount)list.textContent='최근 작업이 없어요.';
   }catch{list.textContent='보관함을 불러오지 못했어요.'}
 }
 all.onclick=()=>{home.close();byId('psTrainBtn')?.click()};
 dismiss.onclick=()=>home.close();
 home.onclose=()=>{ticket++;list.replaceChildren()};
 window.addEventListener('ps-auth-state',()=>{if(home.open&&scope()!==home.dataset.scope)home.close()});
 window.addEventListener('load',async()=>{
   if(location.search||location.hash||innerWidth<768)return;
   const w=await ready(),owner=scope();
   if(!w||!owner||localStorage.getItem('ps_coach_start_v1:'+owner)!=='1')return;
   if(document.body.dataset.psApp==='board'&&!document.querySelector('dialog[open]')&&!w.__editorDraft)show();
 });
})();
