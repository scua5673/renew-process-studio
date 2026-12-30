/* Read the same group-scoped day as the rest of the cockpit. All edits go
   through the calendar, including session-specific participation overrides. */
(()=>{
  'use strict';
  const {roster,states,groups}=window.PSSessionPlayers;
  const el=(tag,cls,text)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text!=null)n.textContent=text;
    return n;
  };
  const button=(cls,text,fn)=>{
    const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;
  };
  const array=v=>Array.isArray(v)?v:[];
  const slotOf=t=>String(t.slot||'');
  const duration=sec=>[sec>=60?Math.floor(sec/60)+'분':'',sec%60?sec%60+'초':''].filter(Boolean).join(' ');
  const calendar=date=>parent.postMessage({source:'scout',type:'openSchedule',date},'*');
  const kinds=[['warms','warmSlot','warmsData'],['trains','trainSlot','trainData'],
    ['meets','meetSlot','meetsData'],['libs','libSlot','libData']];
  function sessions(day){
    if(!day||day.off||day.board?.sched==='OFF')return [];
    const b=day.board||{};
    const list=PSSchedule.activeSessions(day).map(tr=>({tr,slot:slotOf(tr),rows:[],native:true}));
    const bySlot=new Map(list.map(s=>[s.slot,s]));
    // Older plans may have chips with no session object or no slot.
    for(const [field,slots,info] of kinds){
      array(b[field]).forEach((title,i)=>{
        if(!String(title??'').trim())return;
        const slot=String(b[slots]?.[i]||'');
        let s=bySlot.get(slot);
        if(!s){
          if(array(day.trainings).some(t=>t&&slotOf(t)===slot))return;
          s={tr:{},slot,rows:[],native:false};bySlot.set(slot,s);list.push(s);
        }
        const source=b[info]?.[i]||{};
        // Older imports also leave a zero-minute library reference in b.libs.
        if(field==='libs'&&source.libId&&!+source.minutes&&!+source.secs&&
          s.rows.some(row=>row.source.fromLib===source.libId&&row.title===title))return;
        const sets=Math.max(1,parseInt(source.sets,10)||1);
        s.rows.push({title,source,sets,seconds:((+source.minutes||0)*60+(+source.secs||0))*sets,
          note:field==='trains'?b.trainThemes?.[i]:''});
      });
    }
    for(const s of list){
      const legacy=array(s.tr.blocks).filter(Boolean);
      if(legacy.length&&!s.rows.some(row=>row.seconds||row.source.trainingPlan||row.source.fromLib))s.rows=legacy.map(source=>({
        title:source.theme||source.title||source.name||'훈련 블록',source,
        sets:Math.max(1,parseInt(source.sets,10)||1),
        seconds:(parseInt(source.dur??source.minutes??source.min??source.duration,10)||0)*60
      }));
    }
    return list.sort((a,b)=>String(a.tr.time||'99').localeCompare(String(b.tr.time||'99')));
  }
  function selectDay(offset){
    window.__sessSel=offset;
    try{renderTeamSessionFor(offset)}catch{}
    renderCkHome();
  }
  let openWeek=false,checkScope=null;
  function header(head,date,settings,nav,showWeek){
    const d=new Date(date+'T12:00:00');
    const label=el('strong','pc-month',d.getFullYear()+'년 '+(d.getMonth()+1)+'월');
    const week=el('span','pc-badge',ckIsoWeek(d)+'주차');
    function move(n){
      window.__twOff=n?(window.__twOff||0)+n:0;
      selectDay(n?(window.__sessSel||0)+n:0);
    }
    const prev=button('','‹',()=>move(-7)),next=button('','›',()=>move(7));
    prev.setAttribute('aria-label','이전 주');next.setAttribute('aria-label','다음 주');
    nav.append(prev,button('','오늘',()=>move(0)),next);
    const actions=el('div','pc-head-end');
    const schedule=button('','일정 열기',()=>calendar(date));
    actions.append(schedule);
    if(!showWeek)label.textContent=date.replaceAll('-','.');
    else{
      const weekday=d.toLocaleDateString('ko-KR',{weekday:'short'});
      const text=(d.getMonth()+1)+'월 '+d.getDate()+'일 ('+weekday+')';
      const toggle=button('pos-week-toggle',text,()=>{
        openWeek=!openWeek;sync();
      });
      function sync(){toggle.setAttribute('aria-expanded',String(openWeek))}
      toggle.setAttribute('aria-label',text+' 주간 일정');
      sync();head.append(toggle);
    }
    head.append(label,week,nav,actions,settings);
    return actions;
  }
  function weekCard(box,weekHead,week,wk,loading){
    const strip=el('div','pc-dates');
    for(const c of wk){
      const day=teamHomeDayAt(c.o)?.day;
      const n=sessions(day).length;
      const b=button('pc-date','',()=>selectDay(c.o));
      b.setAttribute('aria-pressed',String(c.sel));
      b.title=week.querySelector('[data-o="'+c.o+'"]')?.title||c.dd;
      const top=el('span','pc-day-num');
      top.append(el('b','',c.date.getDate()),el('span','',c.dow));
      if(c.today){b.setAttribute('aria-current','date');top.append(el('small','','오늘'))}
      const match=c.kind==='m';
      const text=match?'경기':n?'훈련 '+n+'회':c.kind==='off'?'OFF':c.kind==='tr'?'훈련':'일정 없음';
      b.setAttribute('aria-label',[c.dow,c.dd,c.today?'오늘':'',loading?'':text].filter(Boolean).join(' '));
      b.append(top,el('span','pc-day-kind '+(match?'game':n?'training':''),loading?'…':text));
      strip.append(b);
    }
    // Retain the old drill lists, intensity, MD and direct weekly calendar links.
    const extra=el('details','pc-week-more'),summary=el('summary','','주간 상세');
    extra.append(summary,weekHead,week);
    const match=weekHead.querySelector('.wk-md');
    const foot=el('div','pc-week-links');
    if(match)foot.append(match);
    foot.append(extra);box.append(strip,foot);
  }
  function startAt(t){
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(t||'')?Number(t.slice(0,2))*3600+Number(t.slice(3))*60:null;
  }
  function timeOf(seconds){
    const hh=Math.floor(seconds/3600)%24,mm=Math.floor(seconds/60)%60,ss=seconds%60;
    return [hh,mm,...(ss?[ss]:[])].map(n=>String(n).padStart(2,'0')).join(':');
  }
  function drill(row,index,date,canEdit,at){
    const {title,source,sets,seconds}=row,lib=source.fromLib||source.libId;
    const box=el('div','pc-drill');
    const name=button('pc-drill-title','',null);
    const toggle=lib?button('pc-drill-expand','',null):name;
    if(lib){
      name.dataset.ck='drill';name.dataset.lib=lib;name.title='보관함 원본 열기 ↗';
      toggle.setAttribute('aria-label',title+' · 훈련 방법');
      box.classList.add('pc-linked');
    }
    const stamp=at===null?String(index+1).padStart(2,'0'):timeOf(at);
    name.append(el('span',at===null?'pc-index':'pc-index pos-at',stamp),el('b','',title));
    const time=canEdit?button('pc-time','',()=>calendar(date)):el('span','pc-time');
    if(seconds>0)time.append(el('span','pos-unit',duration(Math.round(seconds))));
    time.append(el('span',sets===1&&seconds>0?'pos-once':'pos-sets',(seconds>0?' · ':'')+sets+'세트'));
    if(canEdit)time.title='일정에서 시간 수정';
    const notes=el('div','pc-notes');notes.hidden=true;
    toggle.setAttribute('aria-expanded','false');
    toggle.onclick=async()=>{
      notes.hidden=!notes.hidden;toggle.setAttribute('aria-expanded',String(!notes.hidden));
      if(notes.hidden||notes.childElementCount)return;
      const page=source.page||{},plan=source.trainingPlan||{},design=plan.design?.draft||plan.design||{};
      let ref={};
      if(plan.id>0){
        notes.textContent='불러오는 중…';
        try{ref=await parent.PSPlanner.notes(plan.id)}catch{}
        notes.replaceChildren();
      }
      function line(label,value){
        if(!value||typeof value!=='string')return;
        const p=el('p');p.append(el('b','',label),el('span','',value));notes.append(p);
      }
      line('훈련 방법',design.method||page.method||page.func||source.method||source.func||ref.method);
      line('코칭 포인트',design.coaching||page.coaching||page.task||source.coaching||source.task||ref.task);
      line('메모',row.note||source.note||source.aim);
      if(!notes.childElementCount)notes.append(el('span','','등록된 훈련 설명이 없습니다.'));
    };
    box.append(name,time);
    if(lib)box.append(toggle);
    box.append(notes);return box;
  }
  function pickStatus(chip,p,change){
    const menu=el('div','pc-status-menu');
    menu.popover='auto';
    menu.setAttribute('role','group');menu.setAttribute('aria-label',chip.title);
    menu.append(el('strong','',p.name));
    for(const [value,label] of Object.entries(states)){
      const choice=button('',label,()=>{
        close();
        if(value!==p.status)change(p,value);
      });
      choice.dataset.state=value;
      choice.setAttribute('aria-pressed',String(value===p.status));
      menu.append(choice);
    }
    const events=new AbortController();
    function close(){
      events.abort();
      if(menu.matches(':popover-open'))menu.hidePopover();
      menu.remove();chip.setAttribute('aria-expanded','false');
    }
    menu.addEventListener('toggle',e=>{if(e.newState==='closed')close()});
    // A fixed popover must never point at a different player after scrolling.
    window.addEventListener('scroll',close,{capture:true,signal:events.signal});
    window.addEventListener('resize',close,{signal:events.signal});
    window.addEventListener('blur',close,{signal:events.signal});
    chip.after(menu);menu.showPopover();
    chip.setAttribute('aria-expanded','true');
    const r=chip.getBoundingClientRect(),w=menu.offsetWidth,h=menu.offsetHeight;
    const bounds=chip.closest('.pc-people').getBoundingClientRect();
    const left=bounds.width>=w?Math.max(bounds.left,Math.min(bounds.right-w,r.left+(r.width-w)/2)):r.left+(r.width-w)/2;
    menu.style.left=Math.max(8,Math.min(innerWidth-w-8,left))+'px';
    menu.style.top=Math.max(8,r.bottom+h+14<=innerHeight?r.bottom+6:r.top-h-6)+'px';
    menu.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  }
  function playerChip(p,fill,change){
    const ok=p.status==='ok',label=states[p.status];
    const native=fill&&!HTMLElement.prototype.showPopover;
    const chip=fill&&!native?button('pc-person','',null):el('span','pc-person');
    chip.dataset.player=p.id;
    chip.dataset.state=p.status;
    chip.title=[p.no==='–'?'':p.no+'번',p.name,p.pos||'포지션 미지정',label].filter(Boolean).join(' · ');
    if(native){
      const select=el('select');
      select.setAttribute('aria-label',chip.title);
      for(const [value,text] of Object.entries(states))select.add(new Option(text,value));
      select.value=p.status;
      select.onchange=()=>{const v=select.value;select.value=p.status;change(p,v)};
      chip.append(select);
    }else if(fill){
      let wasOpen=false;
      chip.onpointerdown=()=>{wasOpen=chip.getAttribute('aria-expanded')==='true'};
      chip.onclick=e=>{
        if(!e.detail||!wasOpen)pickStatus(chip,p,change);
        wasOpen=false;
      };
      chip.setAttribute('aria-label',chip.title);
      chip.setAttribute('aria-expanded','false');
    }
    if(!ok)chip.append(el('small','',label));
    if(p.no!=='–')chip.append(el('span','pos-jersey',p.no));
    chip.append(el('span','pos-name',p.name));
    if(p.code)chip.append(el('span','pos-code',p.code));
    return chip;
  }
  function peoplePanel(people,fill,loading,change,scope){
    const panel=el('div','pc-people'),head=el('div','pc-title');
    head.append(el('b','','훈련 가능'));
    panel.append(head);
    if(loading){panel.append(el('span','','선수 명단을 불러오는 중…'));return panel}
    const ready=el('div','pc-ready'),other=el('div','pc-other');
    const inactive=people.filter(p=>p.status!=='ok');
    const count=el('span','pos-n');
    count.setAttribute('aria-live','polite');
    count.append(el('strong','',people.length-inactive.length),el('b','','명'),el('small','',' / 대상 '+people.length+'명'));
    head.append(count);
    if(!people.length)panel.append(el('span','pc-empty','등록된 선수가 없습니다.'));
    else{
      for(const {key,label,players} of groups(people)){
        const row=el('div','pos-line'),title=el('div','pos-label'),list=el('div','pos-list');
        row.dataset.line=key;row.setAttribute('role','group');
        row.setAttribute('aria-label',label+' '+players.length+'명');
        title.append(el('b','pos-role',key==='ETC'?'기타':key),el('span','pos-kor',label),el('b','pos-sub',players.length));
        for(const p of players)list.append(playerChip(p,fill,change));
        if(!players.length)list.append(el('span','pos-none','가능 선수 없음'));
        row.append(title,list);ready.append(row);
      }
      panel.append(ready);
    }
    if(!fill&&!inactive.length)return panel;
    const check=button('pos-check','',null),more=el('div','pos-more');
    if(inactive.length){
      other.append(el('b','pos-extra','그 외 '+inactive.length+'명'));
      for(const p of inactive)other.append(playerChip(p,fill,change));
      more.append(other);
    }
    if(fill){
      const actions=el('div','pc-actions'),note=el('div','pos-explain');
      actions.append(button('pc-link','명단 상세 설정 ›',()=>fill('roster')));
      if(people.length)note.append(el('span','','선수 이름을 눌러 이번 훈련의 참여 상태를 선택하세요.'));
      note.append(actions);more.append(note);
    }
    panel.append(more);head.append(check);
    function update(){
      const on=checkScope===scope;
      check.textContent=on?'체크 닫기':fill?'인원 체크':'전체 명단';
      check.setAttribute('aria-expanded',String(on));more.hidden=!on;
    }
    check.onclick=()=>{
      checkScope=checkScope===scope?null:scope;update();
      if(!more.hidden)panel.scrollIntoView({block:panel.offsetHeight<innerHeight?'nearest':'start'});
      else if(panel.closest('.pc-part').offsetHeight<=innerHeight)panel.closest('.pc-part').scrollIntoView({block:'nearest'});
    };
    update();
    return panel;
  }
  let selected={};
  function draw({host,head,settings,box,weekBox,weekHead,week,wk,date,session,players,meta,positions,owner,loading,canEdit,showWeek}){
    const waiting=host.classList.contains('ck-wait-s'),nav=el('div','pc-nav');
    header(head,date,settings,nav,showWeek);
    if(weekBox)weekCard(weekBox,weekHead,week,wk,waiting);
    const day=teamHomeDayAt(window.__sessSel||0)?.day,list=waiting?[]:sessions(day);
    const team=parent.PSSync.activeWsObj().id;
    const board=day?.board||{},now=new Date();
    const clock=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
    const today=!(window.__sessSel||0),next=list.findIndex(s=>s.tr.time>=clock);
    const key=JSON.stringify([owner,date,schedGrpCur()]);
    if(list.length){
      list.forEach((s,i)=>{
        s.id=JSON.stringify([s.slot,list.filter(t=>t.slot===s.slot).length>1?i:0]);
        s.edit=canEdit&&s.native&&list.filter(t=>t.slot===s.slot).length===1;
      });
      if(selected.key!==key||selected.id!==null&&!list.some(s=>s.id===selected.id))
        selected={key,id:list[today&&next>=0?next:0].id};
    }
    if(!list.length||!box)return;
    const rows=el('div','pc-sessions');
    if(session.kind==='m')box.append(rows);
    else{box.classList.add('pc-session-card');box.replaceChildren(rows)}
    const statusKeys=Object.keys(states);
    const raw={players,meta,positions};
    for(const [i,s] of list.entries()){
      const {tr,slot}=s,scope=JSON.stringify([key,s.id]);
      const start=startAt(tr.time),total=s.rows.reduce((n,r)=>n+Math.round(r.seconds),0);
      const people=loading?[]:roster(raw,date,slot,tr,window.PSParticipation,day);
      const part=el('section','pc-part'),bar=el('span','pc-bars');
      bar.setAttribute('aria-hidden','true');
      bar.style.gap=people.length>45?'0px':people.length>24?'1px':'2px';
      const trigger=button('pc-trigger','',null);
      const name=el('span','pc-session-name',tr.sessionPlan?.title||tr.aims||tr.title||board.theme||'팀 훈련');
      const teamName=[].concat(tr.grp||[]).filter(Boolean).join(' · ');
      if(teamName)name.prepend(el('span','pos-team',teamName));
      if(today&&i===next)name.append(el('small','pc-next','다음'));
      const cnt=el('span','pc-total');
      function counts(){
        if(loading){cnt.textContent='불러오는 중';return}
        bar.replaceChildren();
        for(const k of statusKeys)for(const p of people)if(p.status===k){
          const v=el('i');v.dataset.state=k;bar.append(v);
        }
        cnt.replaceChildren('가용 ',el('b','',people.filter(p=>p.status==='ok').length),' / '+people.length+'명');
      }
      counts();
      const facts=el('span','pos-meta');
      facts.dataset.short=date.slice(5).replace('-','/');
      const stamp=el('b','pc-clock',tr.time||(/^(새벽|오전|오후|저녁)$/.test(slot)?slot:'미정'));
      if(start!==null&&total&&s.rows.every(r=>r.seconds>0)){
        const end=start+total;
        stamp.append(el('span','pos-end','– '+timeOf(end)+(end>=86400?' (+1일)':'')));
      }
      facts.append(stamp);
      if(tr.place)facts.append(el('span','pc-place',tr.place));
      trigger.append(name,facts,bar,cnt,el('i','pc-chevron'));
      const detail=el('div','pc-detail');
      function expand(on){
        detail.hidden=!on;trigger.setAttribute('aria-expanded',String(on));
        if(!on||detail.childElementCount)return;
        const fill=s.edit?focus=>parent.PSPlanner.session(date,slot,focus,null,team).catch(e=>window.alert(e.message)):null;
        const info=el('div','pc-blocks'),title=el('div','pc-title');
        title.append(el('b','','훈련 구성'));
        const sec=total||teamHomeMinutes(tr)*60;
        if(sec>0)title.append(el('span','pc-badge',duration(Math.round(sec))));
        const load=teamSessionPlannedLoad(tr,board);
        if(load)title.append(el('small','',load));
        if(fill)title.append(button('pc-link','세션 채우기 ›',()=>fill('train')));
        else if(canEdit)title.append(button('pc-link','일정에서 확인 ›',()=>calendar(date)));
        info.append(title);
        if(tr.note)info.append(el('p','pc-memo',tr.note));
        if(!s.rows.length)info.append(el('p','pc-empty','훈련 블록이 아직 없어요'));
        let at=start;
        s.rows.forEach((row,index)=>{
          info.append(drill(row,index,date,canEdit,at));
          // An untimed block makes all later start times unknown.
          at=at!==null&&row.seconds>0?at+Math.round(row.seconds):null;
        });
        async function change(p,value){
          const panel=detail.querySelector('.pc-people');
          if(panel.inert)return;
          panel.inert=true;panel.setAttribute('aria-busy','true');
          try{
            await parent.PSPlanner.setSessionStatus({scope:owner,date,slot,start:tr.time||'',id:p.id,previous:p.status,value});
            if(!panel.isConnected){renderCkHome();return}
            p.status=value;counts();
            const next=peoplePanel(people,fill,loading,change,scope);
            panel.replaceWith(next);
            if(!detail.hidden){
              const chip=Array.from(next.querySelectorAll('.pc-person')).find(n=>n.dataset.player===p.id&&n.offsetWidth);
              (chip?.querySelector('select')||chip||next.querySelector('.pos-check'))?.focus({preventScroll:true});
            }
          }catch(error){
            panel.inert=false;panel.removeAttribute('aria-busy');
            toast(error.message||'저장하지 못했습니다.');
          }
        }
        detail.append(info,peoplePanel(people,fill,loading,change,scope));
      }
      trigger.onclick=()=>{
        const show=detail.hidden;
        for(const item of rows.querySelectorAll('.pc-trigger[aria-expanded=true]')){
          item.setAttribute('aria-expanded','false');item.closest('.pc-part').querySelector('.pc-detail').hidden=true;
        }
        selected={key,id:show?s.id:null};expand(show);
        if(show)trigger.scrollIntoView({block:'nearest'});
      };
      const line=el('div','pc-session-line');
      line.append(trigger);
      if(s.edit)line.append(button('pc-config','훈련 구성',()=>parent.PSPlanner.open(date,slot)));
      part.append(line,detail);rows.append(part);expand(s.id===selected.id);
    }
  }
  // A storage notification redraws Today after each save. Preserve the current
  // date during refreshes, but never carry it into another team or day.
  let dateScope;
  function syncDate(){
    const scope=new Date().toDateString()+'|'+parent.PSSync?.activeWsObj?.()?.id;
    if(scope===dateScope)return;
    dateScope=scope;checkScope=null;openWeek=false;window.__sessSel=0;window.__twOff=0;
  }
  window.PSCoachSessions={draw,syncDate};
})();
