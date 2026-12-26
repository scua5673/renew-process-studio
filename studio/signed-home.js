// Signed-in team home. No independent store or write path.
(()=>{
 'use strict';
 const $=id=>document.getElementById(id),home=$('coachHome'),frames=home.parentElement,menu=$('appSeg');
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const now=()=>{const d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
 const phone=matchMedia('(max-width:767px)');
 const host=document.createElement('div'),rail=document.createElement('div');
 host.id='signedHome';rail.id='signedMenu';
 function panel(el){
   const root=el.attachShadow({mode:'open'});
   const link=document.createElement('link');link.rel='stylesheet';link.href='signed-home.css';
   const view=document.createElement('div');root.append(link,view);return view;
 }
 const view=panel(host),nav=panel(rail);
 const row=(x,y)=>'<div class="row">'+x+y+'</div>';
 const t=v=>esc(window.PSI18n?.t(v)||v);
 const btn=(key,label,cls='')=>'<button type="button" class="'+cls+'" data-action="'+key+'">'+(label.startsWith('<svg')?label:t(label))+'</button>';
 const card=body=>'<section>'+body+'</section>';
 const head=(name,action='')=>row('<h3>'+t(name)+'</h3>',action);
 const col=x=>'<div class="stack">'+x+'</div>';
 const field=`<svg class=pitch width="146" height="144" viewBox="0 0 146 144"><g transform="rotate(-22 80 72)" fill="none" stroke="#42607a"><path d="M26 -30V119H180M26 33H170M56 119V83H133V119M78 119V104H113V119"/><circle cx="95" cy="33" r="24"/><path d="M54 78Q65 43 111 34" stroke="#67f2c7" stroke-width="2" stroke-dasharray="5 4"/><path d="M102 29L113 34L106 43" stroke="#67f2c7" stroke-width="2"/><circle cx="53" cy="82" r="16" fill="#61ffca33" stroke="none"/><circle cx="53" cy="82" r="7" fill="#69edc0"/><circle cx="60" cy="16" r="6" fill="white"/><circle cx="111" cy="72" r="6" fill="white"/></g></svg>`;
 function scope(){
   try{
     const api=window.PSSync,uid=api?.session()?.uid,w=api?.activeWsObj(),role=window.PSPerms?.role();
     const seal=JSON.parse(localStorage.getItem('ps_cache_owner_v1')||'null');
     if(!uid||w?.kind!=='team'||!api.dataUnlocked()||seal?.uid!==uid||seal.wid!==w.id||
        localStorage.getItem('ps_active_ws')!==w.id||localStorage.getItem('ps_ws_switch_guard_v1')||
        !['player','staff','executive','admin'].includes(role))return;
     return {key:JSON.stringify([uid,w.id,role]),team:w.id,name:w.name,player:role==='player'};
   }catch{return}
 }
 function player(m){
   const action=!m.action?btn('goal','행동 하나 정하기 →','primary'):m.editable?
     btn('record',m.attempts.some(a=>a.day===m.date&&a.value)?'오늘의 기록 수정하기 →':'오늘의 시도 기록하기 →','primary'):
     '<small>'+(m.rest?'오늘은 쉬는 날이에요.':'읽기 전용')+'</small>';
   const hero='<section class="hero">'+field+'<b>'+t('이번 주 나의 미션')+'</b><h2>'+esc(m.action||'훈련에서 해볼 행동 하나를 정해요.')+'</h2>'+action+
     (m.notice?'<p role="status">'+esc(m.notice)+'</p>':'')+'</section>';
   const days=m.attempts.map((a,i)=>'<div title="'+esc(a.label)+'"><small>'+'월화수목금토일'[i]+'</small><span class="'+(a.value==='1'?'yes ':'')+(a.day===m.date?'now':'')+'">'+
     ({'1':'✓','0':'–',none:'○'}[a.value]||Number(a.day.slice(-2)))+'</span></div>').join('');
   const n=m.attempts.filter(a=>a.value).length,k=m.attempts.filter(a=>a.value==='1').length;
   const week=card(head('이번 주 시도 기록',btn('cal','일지 보기 ›'))+'<div class="days">'+days+'</div><hr>'+row('<b>기록한 '+n+'일 중 '+k+'일 시도</b>','<small>○ 기회 없음</small>'));
   const training=card(head('오늘 훈련',btn('team','팀 일정 ›'))+(m.sessions.map(s=>'<p class="slot">'+esc(s.text)+'</p>').join('')||'<p class="muted">오늘 등록된 팀 일정이 없어요.</p>'));
   const message=card(head('코치님의 한마디')+'<p>'+esc(m.question||'코치님이 이번 주 장면에 질문을 남기면 여기에 보여요.')+'</p><hr>'+btn('story','이야기 열기 →'));
   return col(hero+week)+col(training+message);
 }
 let slot,selected;
 // Reuse the native home artwork without copying any board or library data.
 function createTools(){
   const tools=document.createElement('div');
   tools.className='create-tools';
   for(const [index,key] of ['board','design'].entries()){
     const source=home.querySelectorAll('.pc-choices button')[index];
     const button=document.createElement('button');
     button.type='button';button.dataset.action=key;
     const name=document.createElement('span');
     name.textContent=window.PSI18n?.t(index?'훈련디자인':'작전판')||source.textContent;
     button.setAttribute('aria-label',name.textContent);
     const art=source.querySelector('svg').cloneNode(true);
     art.setAttribute('aria-hidden','true');
     button.append(name,art);tools.append(button);
   }
   return tools;
 }
 function coach(m){
   const clock=new Date().toTimeString().slice(0,5);
   selected=m.items.find(i=>i.slot===slot)||m.items.find(i=>i.time>=clock)||m.items[0];
   const s=selected,all=s.people,ready=all.filter(p=>p.status==='ok'),other=all.filter(p=>p.status!=='ok'),gk=ready.filter(p=>p.gk).length;
   const chooser=m.items.length>1?'<select aria-label="훈련 선택">'+m.items.map((item,i)=>'<option value="'+i+'" '+(item===s?'selected':'')+'>'+esc([item.time,item.title].filter(Boolean).join(' '))+'</option>').join('')+'</select>':'';
   const summary='<section class="hero">'+row('<b>'+t('오늘 가용 인원')+'</b>',btn('roster','가용 인원 확인 ›'))+
     '<h2>'+ready.length+'명 가능 <small>/ '+all.length+'명</small></h2>'+row('필드 '+(ready.length-gk)+'명 · GK '+gk+'명','<small>제외 '+other.length+'명</small>')+
     '<div class="bar">'+all.map((p,i)=>'<i class="'+(i>=ready.length?'off':'')+'"></i>').join('')+'</div></section>';
   const squad=card(head('선수단',btn('players','명단 열기 ›'))+(all.length?'<div class="tokens">'+all.map(p=>'<span class="'+(p.status==='ok'?'':'out')+'" title="'+esc(p.name+' · '+p.label)+'">'+esc(p.no)+'</span>').join('')+'</div>':'<p>등록된 선수가 없습니다.</p>')+
     (other.length?'<hr><b>불참 사유</b><p class="muted">'+other.map(p=>esc(p.name+' · '+p.label)).join('　')+'</p>':''));
   let total=0;
   const rows=s.drills.map(d=>{
     const seconds=Math.max(0,Number(d.seconds)||0);total+=seconds;
     return '<div class="row drill"><b>'+esc(d.name)+'</b><small>'+(seconds?Math.round(seconds/60*10)/10+'분':'시간 미정')+'</small></div>';
   }).join('');
   const mismatch=s.drills.some(d=>d.required>ready.length);
   const plan=card(head('오늘의 훈련 구성',chooser||'<small>'+(total?'총 '+Math.round(total/60*10)/10+'분':'')+'</small>')+
     '<p>'+esc([s.time,chooser?'':s.title,s.place,m.group].filter(Boolean).join(' · '))+'</p>'+
     (mismatch?'<p class="warn">가용 인원보다 배치된 선수가 많습니다. 구성을 확인하세요.</p>':'')+rows+
     (s.editable?btn('plan',ready.length+'명 기준으로 구성 검토 →','primary dark'):btn('team','팀 일정 열기 →','primary dark')));
   const notes=card(head('오늘의 관찰 포인트',s.editable?btn('note','세션 메모 ›'):'')+'<p>'+esc(s.note||'훈련 목표와 메모를 일정에서 확인하세요.')+'</p>');
   return col(summary+squad)+col(plan+notes);
 }
 const paths={pitch:'M2 4h20v16H2zM12 4v16M2 9h4v6H2m20-6h-4v6h4M12 9a3 3 0 1 0 .01 0',today:'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4',plan:'M5 5h14v16H5zM9 3h6v4H9zM8 14l3 3 5-6',match:'M7 4h10v7a5 5 0 0 1-10 0zM7 6H3q0 7 5 7m9-7h4q0 7-5 7m-4 3v5m-5 0h10',players:'M3 21v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2M9 3a4 4 0 1 0 .01 0M16 4q6 4 0 7m1 4q4 0 4 6',vault:'M3 4q5-2 9 1 4-3 9-1v16q-5-2-9 1-4-3-9-1zM12 5v16',profile:'M12 3a4 4 0 1 0 .01 0M4 21v-1q0-6 8-6t8 6v1',more:'M4 12h2m5 0h2m5 0h2'};
 const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
 let current='',stamp='',kind='',dismissed=false,model,choice=false;
 const saved=new Map();
 function hide(el){if(el){saved.set(el,el.style.getPropertyValue('display'));el.style.setProperty('display','none','important')}}
 function restore(){
   rail.remove();for(const [el,display] of saved)el.style.display=display;saved.clear();
   if(host.isConnected)host.remove();
   view.replaceChildren();nav.replaceChildren();model=selected=null;slot=undefined;stamp=kind='';choice=false;
   document.body.removeAttribute('data-signed-home');
 }
 function layout(player,desktopHome){
   const key=String(player)+phone.matches+desktopHome;
   if(kind===key)return;
   restore();kind=key;
   if(desktopHome){
     host.style.cssText='min-height:100%;display:block';
     home.prepend(host);
   }else{
     host.style.cssText='position:absolute;inset:0;overflow:auto;overscroll-behavior:contain;z-index:4;display:block';
     frames.append(host);
   }
   document.body.dataset.signedHome=player?'player':'coach';
   if(phone.matches&&!player){hide($('teamBottom'));hide(menu)}
   const links=player?[['today','오늘'],['growth','내 성장','match'],['team','팀','players'],['profile','나']]:
     [['today','홈'],['board','작전판','pitch'],['design','훈련디자인','plan'],['players','선수'],['vault','자료실']];
   if(!phone.matches)links.push(['more','전체 메뉴']);
   nav.innerHTML='<nav>'+links.map(([key,label,p])=>btn(key,icon(p||key)+t(label))).join('')+'</nav>';
   if(phone.matches){
     frames.append(rail);rail.style.cssText='position:absolute;bottom:0;left:0;right:0;z-index:5';host.style.bottom='74px';
   }else{
     menu.before(rail);rail.style.cssText='display:block;overflow:auto;flex-shrink:1;background:var(--c-surface)';
     hide(menu);
   }
 }
 const playerRoot=()=>$('fIdp')?.contentDocument?.querySelector('[data-wg-root]');
 function active(s){
   const app=document.body.dataset.psApp;
   if(s.player)return app==='idp'&&!!playerRoot()?.signedToday;
   // Honour the existing per-team choice to start outside Home.
   const optOut=localStorage.getItem('ps_coach_start_v1:'+PSSync.session().uid+'|'+s.team)==='0';
   return app==='home'&&!home.hidden&&!home.querySelector('.pc-content').hidden||
      !optOut&&phone.matches&&app==='scout'&&!!document.querySelector('#teamBottom [data-tb=today].on');
 }
 function paint(){
   const s=scope();
   if(!s||document.body.classList.contains('ps-booting')||window.__psSafeBoot){
     if(current){restore();current=''}return;
   }
   if(current!==s.key){restore();current=s.key;dismissed=false}
   if(!active(s)){if(kind)restore();dismissed=false;return}
   if(dismissed)return;
   const date=now();
   let data;
   if(s.player)data=playerRoot().signedToday();
   else{
     const scout=$('fScout');
     if(!scout.getAttribute('src'))window.psHomeScout();
     data=scout.contentWindow?.PSCoachSessions?.todayHome(date);
   }
   // Until the scoped roster is ready, leave the native creation cards
   // and navigation in place. Never swap the rail for an empty dashboard.
   if(!data||data.date!==date){if(kind)restore();return}
   layout(s.player,!s.player&&document.body.dataset.psApp==='home');
   const next=JSON.stringify([data,s.name,slot,choice,document.documentElement.lang]);
   if(stamp===next)return;
   stamp=next;model=data;
   const d=new Date(),caption=d.toLocaleDateString(document.documentElement.lang||'ko',{month:'long',day:'numeric',weekday:'long'});
   const title='<h1>'+t('오늘')+'<small>'+caption+'</small></h1>';
   view.innerHTML=(phone.matches?'':'<header><b>'+esc(s.name)+'</b>'+btn('full',s.player?'IDP 전체 보기 ›':'팀 운영 전체 보기 ›')+'</header>')+
     '<main>'+row(title,phone.matches?btn('full',s.player?'IDP 전체 보기 ›':'팀 운영 전체 보기 ›'):btn('team','팀 일정','pill'))+'<div class="grid '+(s.player?'':'coach')+'">'+(s.player?player(data):coach(data))+'</div></main>';
   if(!s.player)view.querySelector('main').prepend(createTools());
   if(choice){
     const action=view.querySelector('[data-action=record]');
     if(action){action.insertAdjacentHTML('afterend','<div class="row choices">'+btn('try1','해봤어')+btn('try0','아직 못 해봤어')+btn('trynone','기회가 없었어')+'</div>')}
   }
 }
 function refresh(){
   try{paint()}catch(e){if(kind)restore()}
 }
 function go(key){
   const s=scope();
   if(!s||s.key!==current||!active(s)||!model||model.date!==now()){restore();return}
   const root=playerRoot(),session=selected;
   if(key==='today'){host.scrollTop=0;home.scrollTop=0;return}
   if(key==='record'){choice=!choice;refresh();return}
   if(key.startsWith('try')){
     choice=false;
     root?.querySelector('[data-wg-attempt="'+key.slice(3)+'"]')?.click();refresh();return
   }
   dismissed=true;restore();
   const team=k=>document.querySelector('#teamNav [data-team-key="'+k+'"]')?.click();
   if(key==='more')return;
   if(key==='full'){if(!s.player&&!phone.matches)team('today');dismissed=true;return}
   if(key==='team'){team('training');return}
   if(s.player){
     const layer=key==='growth'?'goal':key;
     const b=root?.querySelector('[data-wg-go="'+layer+'"]')||$('fIdp').contentDocument.querySelector('#layers [data-l="'+layer+'"]');
     b?.click();return;
   }
   if(key==='vault'){$('psTrainBtn').click();return}
   if(key==='board'||key==='design'){
     if(!phone.matches){
       home.querySelectorAll('.pc-choices button')[key==='design'?1:0].click();
     }else if(key==='board'){
       ($('psPhoneBoardBtn')||menu.querySelector('[data-app=board]:not([data-train])'))?.click();
     }else{
       window.PSPlanner.open(now(),session?.slot);
     }
     return;
   }
   if(key==='players'||key==='match'){team(key);return}
   if(key==='roster'&&!session?.editable){team('players');document.querySelector('#teamSub [data-team-key=avail]')?.click();return}
   if(session?.editable&&['roster','plan','note'].includes(key)){
     window.PSPlanner.session(now(),session.slot,key==='roster'?'roster':key==='note'?'memo':'train',null,s.team).catch(e=>window.alert(e.message));
   }
 }
 view.onchange=e=>{if(e.target.tagName==='SELECT'){slot=model.items[e.target.selectedIndex]?.slot;refresh()}};
 for(const pane of [view,nav])pane.onclick=e=>{const b=e.target.closest('button');if(b)go(b.dataset.action)};
 document.addEventListener('click',e=>{
   const b=e.target.closest?.('#appSeg button,#teamBottom button,#teamNav button,#teamSub button');
   if(!b)return;
   dismissed=false;
   if(kind&&b.dataset.tb!=='more')restore();
   queueMicrotask(refresh);
 },true);
 new MutationObserver(refresh).observe(document.body,{attributes:true,attributeFilter:['data-ps-app']});
 for(const event of ['storage','ps-auth-state','ps-sync-state','ps-shell-ready','pageshow','resize'])window.addEventListener(event,refresh);
 window.addEventListener('pagehide',restore);
 setInterval(()=>{if(document.visibilityState!=='hidden')refresh()},1000);
 refresh();
})();
