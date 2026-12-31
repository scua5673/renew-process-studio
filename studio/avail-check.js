(function(){
'use strict';
const states=['ok','rest','rehab','injury','out'];
const labels=['가능','조절','재활','부상','불참'],colors=['#14966c','#cf8616','#3675d6','#df5359','#798596'],ink=['#087451','#995b00','#2459ad','#bb333d','#4e5d70'],wash=['#e2f6ed','#fff2d8','#eaf1ff','#ffe9ea','#edf0f4'];
const svg=d=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+d+'</svg>',path=d=>svg('<path d="'+d+'"/>'),check=path('M5 12l4 4 10-10'),down=path('M6 9l6 6 6-6'),back=path('M15 5l-7 7 7 7'),right=path('M9 5l7 7-7 7'),arrow=path('M4 12h16m-6-6 6 6-6 6'),find=svg('<circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/>');
const boxes=svg('<rect x="3" y="3" width="17" height="17" rx="4"/><path d="m7 11 3 3 6-6"/>');
const tone=k=>'style="--tone:'+colors[k]+';--wash:'+wash[k]+';--ink:'+ink[k]+'"';
function actions(attr,on=-1,disabled=false){return '<div class="actions">'+labels.map((v,k)=>'<button '+tone(k)+' '+attr+'="'+k+'" class="'+(on===k?'active':'')+'" '+(disabled?'disabled':'')+'>'+v+'</button>').join('')+'</div>'}
const escapeText=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const choices=[['num','등번호'],['name','이름'],['group','조'],['pos','포지션'],['status','상태']];
const collator=new Intl.Collator('ko',{numeric:true});
function prefKey(){
 const sync=psSync();
 return JSON.stringify([sync?.session?.()?.uid,localStorage.getItem('ps_active_ws')]);
}
function order(){
 try{return localStorage.getItem('ps_status_order_v1:'+ prefKey())||''}catch(e){return ''}
}
function selector(){
 const menu=document.createElement('select');
 menu.className='av-order';menu.setAttribute('aria-label','선수 정렬');
 menu.add(new Option('선수 정렬 · 기본순',''));
 for(const [key,title] of choices){
   menu.add(new Option(title+' ↑ 오름차순',key));
   menu.add(new Option(title+' ↓ 내림차순','-'+key));
 }
 menu.value=order();
 return menu;
}
function bind(host,render){
 const menu=selector();host.append(menu);
 menu.onchange=()=>{
   try{localStorage.setItem('ps_status_order_v1:'+ prefKey(),menu.value)}catch(e){toast('정렬 설정을 저장할 수 없습니다.');return}
   render();
 };
}
function ordered(list,person,status){
 const sort=order(),key=sort.replace(/^-/,'');
 if(!choices.some(([k])=>k===key))return list;
 const value=i=>{
   const p=person(i);
   return String(({name:p.name,num:p.num,group:p.grp,pos:avPosition(p),status:status(i)})[key]??'').trim();
 };
 return list.slice().sort((a,b)=>{
   const x=value(a),y=value(b);
   return Number(!x)-Number(!y)||(sort.startsWith('-')?-1:1)*collator.compare(x,y)||collator.compare(person(a).name,person(b).name);
 });
}
window.PSStatusOrder={bind,order,ordered};
window.avCheckStart=function(target){
 if(!avTeamEnabled()||!avCanEdit()||avSending||avEditing)return;
 const day=target?.day||availDay||stYmd(),slot=target?target.slot:(availMode==='days'?availSlot:'');
 avEditing={owner:avOwnerContext(),day,slot,original:new Map(),pick:new Set(),filter:'전체',q:''};
 renderAvail();
};
window.avCheckRender=function(root){
 if(!avEditing)return false;
 if(!avEditCurrent(avEditing)||!avTeamEnabled()||!avCanEdit()){avEditReset();return false}
 const edit=avEditing,{day,slot,pick}=edit,players=tmOurs().filter(p=>p.manual===true||String(p.name||'').trim());
 const ids=players.map((_,i)=>i),pid=i=>String(players[i].id),names=players.map(p=>escapeText(p.name||'이름 없음'));
 const positions=players.map(p=>escapeText(avPosition(p)||'–')),no=i=>escapeText(players[i].num||'–');
 const groups=players.map(p=>String(plGrpOf(p)||'미분류')),group=i=>escapeText(groups[i]);
 const filters=['전체',...new Set(groups),'GK','변경'],filter=filters.indexOf(edit.filter);
 const pending=new Map(avBatch.map(x=>[x.ctx.pid,x])),submitted=avBatch.some(x=>x.submitted);
 const base={s:[]},draft={s:[],n:[]},editing=!submitted&&!avSending;
 let {multi,search,q}=edit;
 ids.forEach(i=>{
   const id=pid(i),x=pending.get(id),cur=avResolve(players[i],day,slot);
   const b=x?.before||{s:cur.s,note:slot&&cur.source!=='session'?'':cur.note||'',inherited:!!slot&&cur.source!=='session',
     until:!slot&&day===stYmd()&&ST_SPAN[cur.s]?players[i].statusUntil:undefined};
   edit.original.set(id,b);
   base.s[i]=states.indexOf(b.s);
   draft.s[i]=states.indexOf(x?x.st:b.s);
   draft.n[i]=x?x.note:b.note;
 });
 function diff(){return ids.filter(i=>pending.has(pid(i)))}
 function visible(){return ordered(ids,i=>players[i],i=>labels[draft.s[i]]).filter(i=>(filter<=0||(filter===filters.length-1?pending.has(pid(i)):filter===filters.length-2?avIsGk(players[i]):groups[i]===edit.filter))&&
   [players[i].name,players[i].num,positions[i]].join(' ').toLowerCase().includes(q.trim().toLowerCase()))}
 function set(i,k){
   const id=pid(i),x=pending.get(id),b=edit.original.get(id),st=states[k];
   if(!st||draft.s[i]===k&&!b.inherited)return;
   const ctx=x?x.ctx:avEditContext(id,day,slot);
   ctx.plan=day>stYmd();
   avTeamStage({ctx,st,note:draft.n[i],until:ST_SPAN[st]?(x?.until||b.until):undefined,newInjury:!ST_SPAN[plStatusOf(players[i])]});
 }
 const scrollTop=root.querySelector('.roster')?.scrollTop||0;
 root.innerHTML='<div class="avm" id="avDailyCard"></div>';
 const app=root.firstChild;
function reviews(){
 const d=diff();return d.length?d.map(i=>'<div class="review"><button data-detail="'+i+'" class="who">'+names[i]+'<small>'+no(i)+' · '+positions[i]+'</small></button>'+(base.s[i]===draft.s[i]?'<span class="note">메모 변경</span>':'<span class="old">'+(labels[base.s[i]]||'미기록')+'</span>'+arrow+'<span class="badge" '+tone(draft.s[i])+'>'+labels[draft.s[i]]+'</span>')+'<button class="undo" data-undo="'+i+'">되돌리기</button></div>').join(''):'<div class="empty">아직 변경한 선수가 없습니다.<br>원하는 상태를 누르면 여기에 표시됩니다.</div>';
}
function rows(){
 const d=diff();return visible().map(i=>{
 let state=draft.s[i],on=pick.has(pid(i)),note=draft.n[i];
 return '<div class="grid row '+(d.includes(i)?'dirty ':'')+(on?'picked':'')+'"><button class="name" data-av-st="'+escapeText(pid(i))+'" '+(multi?'data-pick':'data-detail')+'="'+i+'" aria-label="'+names[i]+(multi?' 선택':' 상세 및 메모')+'">'+(multi?'<span class="circle box">'+(on?check:'')+'</span>':'<span class="num">'+no(i)+'</span>')+'<div><b>'+names[i]+'</b>'+(note?'<span class="pen">✎</span>':'')+'<small>'+positions[i]+' · '+group(i)+'</small></div></button>'+labels.map((l,k)=>'<button class="tick '+(state===k?'current':'')+'" '+tone(k)+' '+(multi?'data-pick="'+i+'"':'data-av-status="'+escapeText(pid(i))+'" data-state="'+states[k]+'" data-set="'+i+'-'+k+'"')+' aria-label="'+names[i]+' '+l+'" aria-pressed="'+(state===k)+'" '+(!editing?'disabled':'')+'><span class="circle">'+(state===k?check:'')+'</span></button>').join('')+'<button class="memo '+(note?'written':'')+'" data-detail="'+i+'">'+(escapeText(note||'')||(editing?'＋ 메모':'—'))+'</button></div>'
 }).join('')||'<div class="empty">해당 선수가 없습니다.</div>'
}
function info(){
 let c=labels.map((_,k)=>draft.s.filter(x=>x===k).length),g=ids.filter(i=>!draft.s[i]&&avIsGk(players[i])).length,split='필드 '+(c[0]-g)+'　·　GK '+g;
 return '<section class="info"><div><h3>훈련 가능 <em>'+(editing?'미리보기':'확정')+'</em></h3><div class="stats" data-av-preview><b>'+c[0]+'</b><small>/ '+ids.length+'명</small><span class="split">'+split+'</span></div><div class="split largeonly">'+split+'</div></div><div class="charts"><div class="legend">'+c.map((n,k)=>'<div '+tone(k)+'><i class="dot"></i>'+labels[k]+'<b>'+n+'</b></div>').join('')+'</div><div class="bar">'+c.map((n,k)=>n?'<i style="flex:'+n+';background:'+colors[k]+'"></i>':'').join('')+'</div></div></section>'
}
function draw(reset=false){
 const scroll=scrollTop,changes=diff().length;
 app.innerHTML='<div class="frame"><div class="title"><div class="flex"><button class="back" data-back aria-label="나가기">'+back+'</button><strong>가용인원 '+(editing?'체크':'현황')+'</strong><span class="tag">팀운영　/　선수단</span></div><div class="date">'+escapeText(day+' '+slot)+'</div></div><div class="content"><div class="left">'+info()+
 '<div class="panel"><div class="tools"><div class="filter">'+filters.map((x,i)=>'<button class="'+(i===filter?'on':'')+'" data-filter="'+i+'">'+escapeText(x)+(i===filters.length-1?' '+changes:'')+'</button>').join('')+'</div><button class="searchbtn" data-search aria-label="선수 검색">'+find+'</button>'+(editing?'<button data-multi class="multi '+(multi?'on':'')+'">'+boxes+(multi?'선택 종료':'다중 선택')+'</button>':'')+'</div>'+
 (search?'<input class="searchbox" placeholder="이름, 등번호, 포지션 검색" value="'+escapeText(q)+'">':'')+
 '<div class="grid cols"><div>선수 · '+visible().length+'명</div>'+labels.map(l=>'<div>'+l+'</div>').join('')+'<div class="memoh">메모</div></div><div class="roster">'+rows()+'</div></div></div>'+
 '<aside class="right"><div class="rowhead"><strong>변경 내역　<span class="blue">'+changes+'명</span></strong>'+(changes?'<button data-review class="undo">전체 보기 '+right+'</button>':'')+'</div><div class="reviewlist">'+reviews()+'</div><div class="tip">선수 이름을 눌러 메모를 남길 수 있습니다.<br>상단 인원수는 선택 즉시 바뀌며, 완료를 눌러야 저장됩니다.</div></aside></div>'+
 (multi?'<div class="bulk"><div class="nline"><b>'+pick.size+'명 선택 중</b><button class="minor" data-all>목록 전체 선택</button><button data-clear>해제</button></div>'+actions('data-bulk',-1,!pick.size)+'</div>':'')+
 '<div class="footer">'+'<button class="summary" data-av-pending data-review>변경 <b>'+avBatch.length+'명</b>'+right+'</button><span class="fine">완료 전까지 확정 명단은 유지됩니다.</span><button class="ghost" data-cancel>'+(submitted?'확인 닫기':'취소')+'</button><button class="primary" data-av-team-save data-save>'+(submitted?'공유 재확인':'완료')+'</button>'+'</div></div>';
 bind(app.querySelector('.tools'),()=>{renderAvail();root.querySelector('.av-order')?.focus({preventScroll:true})});
 const el=app.querySelector('.roster');el.scrollTop=reset?0:scroll;
 let field=app.querySelector('input');if(field)field.oninput=()=>{edit.q=q=field.value;el.innerHTML=rows();el.scrollTop=0;app.querySelector('.cols div').textContent='선수 · '+visible().length+'명'};
}
function sheet(title,html){
 app.querySelector('.veil')?.remove();
 const v=document.createElement('div');v.className='veil';v.innerHTML='<div class="sheet" role="dialog" aria-modal="true"><h3>'+title+'</h3>'+html+'</div>';app.querySelector('.frame').append(v);v.onclick=e=>{if(e.target===v)v.remove()};return v
}
 draw();
 app.querySelector('.roster').scrollTop=scrollTop;
 if(avMessage){
   const hint=document.createElement('div');hint.className='hintline';hint.role='alert';hint.textContent=avMessage;
   app.querySelector('.footer').before(hint);
 }
 if(avSending)app.querySelectorAll('button').forEach(b=>b.disabled=true);
 app.onclick=e=>{
   const el=e.target.closest('button');
   if(!el||avSending||edit!==avEditing||!avEditCurrent(edit)||!avCanEdit())return;
   const d=el.dataset;
   if('save' in d&&avBatch.length)return avTeamCommit();
   if('back' in d){avTeamLeave(()=>{});return}
   if('cancel' in d||'save' in d){avEditReset();renderAvail();return}
   if(!editing)return;
   if('detail' in d){
     Object.assign(d,{avSt:pid(+d.detail),avEditDay:day,avSlot:slot});
     avOpenPicker(el);return;
   }
   if('review' in d){
     sheet('변경 선수 '+avBatch.length+'명',reviews()+'<button class="primary" data-close>닫기</button>');return;
   }
   if('undo' in d){avBatch=avBatch.filter(x=>x.ctx.pid!==pid(+d.undo));avMessage=''}
   if('filter' in d){edit.filter=filters[+d.filter];app.querySelector('.roster').scrollTop=0}
   if('search' in d){edit.search=!search;edit.q=''}
   if('multi' in d){edit.multi=!multi;pick.clear()}
   if('pick' in d){const id=pid(+d.pick);if(pick.has(id))pick.delete(id);else pick.add(id)}
   if('all' in d)visible().forEach(i=>pick.add(pid(i)));
   if('clear' in d)pick.clear();
   if('bulk' in d){ids.filter(i=>pick.has(pid(i))).forEach(i=>set(i,+d.bulk));pick.clear();edit.multi=false}
   if('set' in d){
     const [i,k]=d.set.split('-').map(Number);
     if(draft.s[i]===k&&k>0){el.closest('.row').querySelector('[data-detail]').click();return}
     set(i,k);
   }
   renderAvail();
   if('search' in d)root.querySelector('.searchbox')?.focus();
 };
 return true;
};
})();
