/* Native calendar port. The planner never writes a second calendar or a library record. */
(function (root, factory) {
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root?.document)api.mount(root);
})(typeof window==='undefined'?null:window,()=>{
  'use strict';
  const copy=value=>JSON.parse(JSON.stringify(value));
  const slotOf=t=>String(t?.slot||'');
  const fields=['trains','trainSlot','trainData','trainThemes'];
  function blocks(board,slot){
    const rows=[];
    (board.trains||[]).forEach((name,i)=>{
      if(!String(name||'').trim()||String(board.trainSlot?.[i]||'')!==slot)return;
      rows.push({name:String(name),theme:board.trainThemes?.[i]||'',source:board.trainData?.[i]??null});
    });
    return rows;
  }
  // Interleaved slots and blank legacy rows stay in place. Only the selected
  // slot's populated entries change. Keep all four parallel arrays in sync.
  function replaceBlocks(board,slot,list){
    const out=Object.fromEntries(fields.map(k=>[k,[]]));
    const n=Math.max(...fields.map(k=>board[k]?.length||0));
    let next=0;
    function add(row){
      out.trains.push(row.name);out.trainSlot.push(slot);
      out.trainData.push(row.source);out.trainThemes.push(row.theme);
    }
    for(let i=0;i<n;i++){
      if(String(board.trains?.[i]||'').trim()&&String(board.trainSlot?.[i]||'')===slot){
        if(next<list.length)add(list[next++]);
      }else for(const k of fields)out[k].push(board[k]?.[i]??(k==='trainData'?null:''));
    }
    while(next<list.length)add(list[next++]);
    Object.assign(board,out);
  }
  function uniqueSession(day,slot){
    const matches=(day.trainings||[]).filter(t=>slotOf(t)===slot);
    if(matches.length!==1)throw Error('같은 시간대의 세션을 일정에서 먼저 확인해 주세요.');
    return matches[0];
  }
  function mount(win){
    const {states,time,goal}=win.PSSessionPlayers;
    const doc=win.document, app=win.parent;
    function owner(){
      const sync=app.PSSync,ws=sync?.activeWsObj?.(),uid=sync?.session?.()?.uid;
      if(!uid||ws?.kind!=='team'||!sync.dataUnlocked()||ws.id!==localStorage.getItem('ps_active_ws')||
        localStorage.getItem('ps_ws_switch_guard_v1')||!win.PSPerms||schedEditBlocked())return '';
      const token=__schedSaveOwner();
      return token?JSON.stringify([uid,ws.id,token]):'';
    }
    function check(key){
      if(!key||key!==owner())throw Error('팀이나 편집 권한이 바뀌었어요. 일정을 다시 열어 주세요.');
    }
    function roster(day,slot,tr,sessionDay){
      const scout=app.document.getElementById('fScout')?.contentWindow;
      return PSSessionPlayers.roster(schedAudienceDoc(),day,slot,tr,win.PSParticipation||scout?.PSParticipation,sessionDay);
    }
    function readDay(day,i){
      const date=wkDayYmd(wk,i), b=dayBoard(copy(day)), sessions=[];
      const pick=(list,slots,s)=>(list||[]).filter((v,k)=>v&&String(slots?.[k]||'')===s);
      for(const tr of day.trainings||[]){
        if(!tr||!schedSesActive(tr,day)||!schedGrpShow(tr,i,day))continue;
        const slot=slotOf(tr),start=time(tr.time),topics=wksTopicsOf(tr);
        const details=topics.filter(v=>v.startsWith('m:')).flatMap(k=>wksPhasesOf(k.slice(2))).filter(x=>tr.gmPhases?.includes(x.id));
        sessions.push({slot,start,title:String(tr.sessionPlan?.title||tr.aims||''),goal:goal(tr),
          topics,roster:roster(date,slot,tr,day),rows:blocks(b,slot).map(row=>({
            ...row,stage:win.PSComposer.stage(row.name,row.source)
          })),
          fill:{groups:[tr.grp||[]].flat(),years:tr.schoolYears||[],rpe:tr.load?.rpe,place:tr.place,note:tr.note,
            extra:topics.filter(v=>!v.startsWith('m:')).map(v=>({name:wksTopicName(v)})),details,
            meets:pick(b.meets,b.meetSlot,slot),libs:pick(b.libs,b.libSlot,slot)}});
      }
      if(!sessions.length){
        if(day.match||b.sched==='경기'||day.off||b.sched==='OFF'||(day.trainings||[]).length||b.trains?.some(Boolean)){
          return {date,type:day.match?'match':'rest',title:day.match?'경기':day.off||b.sched==='OFF'?'휴식':'일정 확인',
            start:time(day.match?.time),opp:String(day.match?.opp||''),items:[]};
        }
        const start=time(wksCommonTime());
        // Preview the same default audience that write() will use for an empty day.
        const draft=sesDefaults({time:start,schoolYears:__schedYears.slice()},i);
        sessions.push({slot:null,start,title:'',goal:60,topics:[],rows:[],roster:roster(date,'',draft,day)});
      }
      return {date,sessions};
    }
    const stamp=()=>JSON.stringify([wk,wkDayYmd(wk,0),__schedGrp,__schedYears,week]);
    function read(){
      const key=owner();check(key);
      return {key,week:week.map(readDay),active:dayIdx,version:stamp(),team:app.PSSync.activeWsObj().id};
    }
    function current(snap){
      check(snap.key);
      if(snap.version!==stamp())throw Error('일정이 변경되었어요. 최신 일정을 다시 열어 주세요.');
    }
    async function write(snap,changes){
      current(snap);
      const before=week.slice(),patched=new Map();
      for(const c of changes){
        const day=patched.get(c.i)||copy(week[c.i]);
        const b=dayBoard(day);
        if(!day.trainings)day.trainings=[];
        let tr;
        if(c.slot===null){
          if(day.trainings.length||day.match||day.off||b.trains?.some(Boolean))throw Error('일정에서 세션을 먼저 선택해 주세요.');
          tr=sesDefaults({slot:c.newSlot,time:time(c.start),blocks:[]},c.i);
          if(__schedYears.length)tr.schoolYears=__schedYears.slice();
          day.trainings.push(tr);b.sched='훈련';day.rest=false;
        }else tr=uniqueSession(day,c.slot);
        const players=roster(wkDayYmd(wk,c.i),slotOf(tr),tr,day).filter(p=>p.status==='ok').map(p=>p.id);
        if(JSON.stringify(players)!==JSON.stringify(c.members))throw Error('가용 선수가 바뀌었어요. 명단을 다시 확인해 주세요.');
        replaceBlocks(b,slotOf(tr),c.rows);
        patched.set(c.i,day);
      }
      for(const [i,day] of patched)week[i]=day;
      let expected;
      try{
        syncViews(false);
        if(!save()||!saveFlush())throw Error('저장 공간을 확인해 주세요.');
        expected=stamp();
        await win.psFlushPendingReady();
        check(snap.key);
      }catch(err){
        if(owner()===snap.key){
          for(const [i,day] of patched)if(week[i]===day)week[i]=before[i];
          syncViews(false);
        }
        throw err;
      }
      // A newer native edit must not become the baseline of a still-open planner.
      current({key:snap.key,version:expected});
      return read();
    }
    function fill(snap,i,slot,create,focus,player){
      current(snap);focusScheduleDate(wk,i);
      if(create)wksAddSession(i);
      else if(slot===null)wksFillPick(i);
      else wksFill(i,slot,focus);
      if(focus==='roster'){
        const panel=doc.getElementById('psSessionRoster');
        const select=player&&Array.from(panel?.querySelectorAll('[data-player]')||[]).find(el=>el.dataset.player===player);
        panel?.scrollIntoView({block:'start'});
        if(select){
          select.focus({preventScroll:true});
          select.scrollIntoView({block:'nearest'});
        }
      }
    }
    function updateStatus(date,slot,tr,id,value,day){
      const status={...tr.sessionPlan?.status,[id]:value};
      if(!value)delete status[id];
      tr.sessionPlan={...tr.sessionPlan,status};
      tr.players=roster(date,slot,tr,day).filter(p=>p.status==='ok').length;
    }
    async function setSessionStatus({scope,date,slot,start,id,previous,value}){
      const key=owner();check(key);
      await win.psFlushPendingReady();
      check(key);
      const sync=app.PSSync,offset=offsetOfDate(new Date(date+'T12:00:00'));
      const w=Math.floor(offset/7),i=offset-w*7,day=weeksMap[w]?.[i];
      if(scope!==sync.session().uid+':'+sync.activeWsObj().id||!Object.hasOwn(states,value)||
        __schedIncoming||!day||day.off||day.board?.sched==='OFF'||wkDayYmd(w,i)!==date)
        throw Error('일정이 변경되었어요. 최신 일정을 다시 열어 주세요.');
      const tr=uniqueSession(day,slot);
      if((tr.time||'')!==start||!schedSesActive(tr,day)||!schedGrpShow(tr,i,day))
        throw Error('선택한 세션이 변경되었거나 현재 일정 필터에 없습니다. 일정을 확인해 주세요.');
      const player=roster(date,slot,tr,day).find(p=>p.id===id);
      if(!player||player.status!==previous)throw Error('가용 선수가 바뀌었어요. 명단을 다시 확인해 주세요.');
      if(value===previous)return;
      const before={sessionPlan:tr.sessionPlan,players:tr.players};
      updateStatus(date,slot,tr,id,value,day);
      const changed=tr.sessionPlan;
      try{
        if(!save()||!saveFlush())throw Error('저장 공간을 확인해 주세요.');
        await win.psFlushPendingReady();
        check(key);
      }catch(error){
        if(key===owner()&&tr.sessionPlan===changed)Object.assign(tr,before);
        throw error;
      }
      if(w===wk)syncViews(false);
    }
    function rosterPanel(){
      const sheet=doc.getElementById('sheet');
      const bar=sheet?.querySelector('.wf-bar');
      if(!bar||sheet.querySelector('#psSessionRoster')||__fillNoSes)return;
      const key=owner(),tr=_fillTr();
      if(!key||!tr||!sheet.querySelector('#wfSec-memo'))return;
      const di=__fillDi,slot=__fillSlot,day=week[di],date=wkDayYmd(wk,di);
      const el=doc.createElement('section');
      el.id='psSessionRoster';el.className='wf-sec';
      const canWrite=()=>key===owner()&&day===week[di]&&date===wkDayYmd(wk,di)&&_fillTr()===tr&&slot===__fillSlot;
      function draw(){
        const people=roster(date,slot,tr,day);
        el.innerHTML='<div class="pr-title"><label>훈련명<input maxlength="70" placeholder="팀 훈련"></label><label>목표 시간(분)<input type="number" min="1" max="1440"></label></div>'+
          '<h4>가용 선수 '+people.filter(p=>p.status==='ok').length+' / '+people.length+'</h4><small>이 세션의 계획에만 반영됩니다. 실제 기록은 팀 운영에서 관리하세요.</small><div class="pr-players"></div>';
        const inputs=el.querySelectorAll('input');
        inputs[0].value=tr.sessionPlan?.title||tr.aims||'';
        inputs[1].value=goal(tr);
        const summary=sheet.querySelector('[data-session-summary]');
        function refreshSummary(){
          if(!summary)return;
          const count=people.length?people.filter(p=>p.status==='ok').length:tr.availableCount;
          summary.textContent='계획 '+goal(tr)+'분'+(tr.availableCount?' · 가용 '+count+'명':'');
        }
        refreshSummary();
        for(const input of inputs)input.onchange=()=>{
          if(!canWrite())return schedBlockNotice();
          const minutes=+inputs[1].value;
          tr.planMinutes=Number.isInteger(minutes)&&minutes>0&&minutes<=1440?minutes:goal(tr);
          tr.sessionPlan={...tr.sessionPlan,title:inputs[0].value.trim(),goal:tr.planMinutes};
          inputs[1].value=tr.sessionPlan.goal;refreshSummary();save();
        };
        const list=el.querySelector('.pr-players');
        people.forEach(p=>{
          const row=doc.createElement('label'),name=doc.createElement('span'),select=doc.createElement('select');
          name.textContent=p.no+' '+p.name;
          select.setAttribute('aria-label',p.name+' 훈련 상태');
          for(const [k,v] of Object.entries(states))select.add(new Option(v,k));
          select.add(new Option('기본값',''));select.value=p.status;
          select.dataset.player=p.id;row.dataset.status=p.status;
          select.onchange=()=>{
            if(!canWrite())return schedBlockNotice();
            updateStatus(date,slot,tr,p.id,select.value,day);
            save();draw();
          };
          row.append(name,select);list.append(row);
        });
      }
      draw();bar.after(el);
    }
    function dailyLinks(wrap,day,i){
      if(!owner()||day.off||day.board?.sched==='OFF')return;
      const date=wkDayYmd(wk,i);
      const rows=doc.createElement('div');
      for(const tr of day.trainings||[]){
        if(!tr||!schedSesActive(tr,day)||!schedGrpShow(tr,i,day))continue;
        const slot=slotOf(tr);
        if(day.trainings.filter(t=>t&&slotOf(t)===slot).length!==1)continue;
        const row=doc.createElement('div'),label=doc.createElement('strong'),link=doc.createElement('button');
        row.className='ps-daily-session';
        label.textContent=[slot,tr.time,tr.sessionPlan?.title||tr.aims].filter(Boolean).join(' · ')||'팀 훈련';
        link.type='button';link.className='ps-plan-link';link.textContent='훈련 구성';
        link.onclick=()=>{if(!owner())return schedBlockNotice();app.PSPlanner.open(date,slot)};
        row.append(label,link);rows.append(row);
      }
      if(rows.childElementCount)wrap.prepend(rows);
    }
    function install(){
      const bar=doc.getElementById('vtoggle'),sheet=doc.getElementById('sheet');
      if(!bar||!sheet||win.PSWeekLink)return;
      const nativeRender=win.wksFillRender;
      win.wksFillRender=function(...args){const out=nativeRender.apply(this,args);rosterPanel();return out};
      new MutationObserver(rosterPanel).observe(sheet,{childList:true});
      win.PSWeekLink={groups:win.PSSessionPlayers.groups,needed:win.PSComposer.needed,dailyLinks,read,write,fill,current,owner,setSessionStatus,go(delta,i){check(owner());focusScheduleDate(wk+delta,i);syncViews(false)},
        range(mode,i){const targetWeek=wk;doc.querySelector('#vtoggle [data-v="'+mode+'"]')?.click();focusScheduleDate(targetWeek,i);syncViews(false)}};
    }
    if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',install);else install();
  }
  return {mount,blocks,replaceBlocks,uniqueSession};
});
