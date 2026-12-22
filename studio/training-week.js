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
  const states={ok:'훈련',injury:'부상',rehab:'재활',rest:'휴식',out:'불참'};
  const time=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t||'')?t:'17:00';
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
    function roster(day,slot,at,tr){
      const raw=schedAudienceDoc(),scout=app.document.getElementById('fScout')?.contentWindow;
      const date=new Date(),today=new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
      const period=['새벽','오전','오후','저녁'].includes(slot)?slot:
        +at.slice(0,2)<6?'새벽':+at.slice(0,2)<12?'오전':+at.slice(0,2)<18?'오후':'저녁';
      const map=tr.sessionPlan?.status||{};
      const players=(raw.players||[]).filter(p=>p?.id&&!p.grad&&p.type!=='target'&&(p.manual||String(p.name||'').trim())).map(p=>{
        let st=Object.hasOwn(states,p.status)?p.status:'ok';
        if(['out','rest'].includes(st)&&p.statusUntil&&p.statusUntil<day)st='ok';
        const actual=(win.PSParticipation||scout?.PSParticipation)?.resolve(raw.meta||{},p.id,day,'train',st,today,true,period);
        if(['record','session'].includes(actual?.source)&&Object.hasOwn(states,actual.s))st=actual.s;
        const custom=Object.hasOwn(map,p.id)&&Object.hasOwn(states,map[p.id]);
        const pos=raw.positions?.find(q=>q.id===p.posId)?.name||'';
        return {id:String(p.id),name:String(p.name||'이름 미등록'),no:String(p.num||'–'),status:custom?map[p.id]:st,
          teamStatus:st,custom,gk:/GK|GOALKEEPER|골키퍼|키퍼/i.test(pos)};
      });
      return players;
    }
    function readDay(day,i){
      const date=wkDayYmd(wk,i), b=dayBoard(copy(day)), sessions=[];
      const pick=(list,slots,s)=>(list||[]).filter((v,k)=>v&&String(slots?.[k]||'')===s);
      for(const tr of day.trainings||[]){
        if(!tr||!schedSesActive(tr,day)||!schedGrpShow(tr,i,day))continue;
        const slot=slotOf(tr),start=time(tr.time),topics=wksTopicsOf(tr);
        const details=topics.filter(v=>v.startsWith('m:')).flatMap(k=>wksPhasesOf(k.slice(2))).filter(x=>tr.gmPhases?.includes(x.id));
        sessions.push({slot,start,title:String(tr.sessionPlan?.title||tr.aims||''),goal:Number(tr.sessionPlan?.goal)||60,
          topics,roster:roster(date,slot,start,tr),rows:blocks(b,slot),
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
        sessions.push({slot:null,start,title:'',goal:60,topics:[],rows:[],roster:roster(date,'',start,{})});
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
        const players=roster(wkDayYmd(wk,c.i),slotOf(tr),time(tr.time),tr).filter(p=>p.status==='ok').map(p=>p.id);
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
    function fill(snap,i,slot,create,focus){
      current(snap);focusScheduleDate(wk,i);
      if(create)wksAddSession(i);
      else if(slot===null)wksFillPick(i);
      else wksFill(i,slot,focus);
      if(focus==='roster')doc.querySelector('#psSessionRoster')?.scrollIntoView({block:'start'});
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
        const people=roster(date,slot,time(tr.time),tr);
        el.innerHTML='<div class="pr-title"><label>훈련명<input maxlength="70" placeholder="팀 훈련"></label><label>목표 시간(분)<input type="number" min="1" max="600"></label></div>'+
          '<h4>가용 선수 '+people.filter(p=>p.status==='ok').length+' / '+people.length+'</h4><small>이 세션의 계획에만 반영됩니다. 실제 기록은 팀 운영에서 관리하세요.</small><div class="pr-players"></div>';
        const inputs=el.querySelectorAll('input');
        inputs[0].value=tr.sessionPlan?.title||tr.aims||'';
        inputs[1].value=tr.sessionPlan?.goal||60;
        for(const input of inputs)input.onchange=()=>{
          if(!canWrite())return schedBlockNotice();
          tr.sessionPlan={...tr.sessionPlan,title:inputs[0].value.trim(),goal:Math.max(1,Math.min(600,Math.round(+inputs[1].value)||60))};
          inputs[1].value=tr.sessionPlan.goal;save();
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
            const status={...tr.sessionPlan?.status,[p.id]:select.value};
            if(!select.value)delete status[p.id];
            tr.sessionPlan={...tr.sessionPlan,status};
            tr.players=roster(date,slot,time(tr.time),tr).filter(p=>p.status==='ok').length;
            save();draw();
          };
          row.append(name,select);list.append(row);
        });
      }
      draw();bar.after(el);
    }
    function install(){
      const bar=doc.getElementById('vtoggle'),sheet=doc.getElementById('sheet');
      if(!bar||!sheet||win.PSWeekLink)return;
      const link=doc.createElement('button');
      link.type='button';link.className='ps-plan-link';link.textContent='훈련 구성';
      link.onclick=()=>{if(!owner())return schedBlockNotice();app.PSPlanner?.open()};
      bar.append(link);
      const phone=doc.getElementById('psPhSeg');
      if(phone){
        // The calendar owns all buttons in its view switcher, including aria-pressed.
        const row=doc.createElement('div'),alt=link.cloneNode(true);
        row.className='ps-plan-row';alt.onclick=link.onclick;
        phone.before(row);row.append(phone,alt);
      }
      const nativeRender=win.wksFillRender;
      win.wksFillRender=function(...args){const out=nativeRender.apply(this,args);rosterPanel();return out};
      new MutationObserver(rosterPanel).observe(sheet,{childList:true});
      win.PSWeekLink={read,write,fill,current,owner,go(delta,i){check(owner());focusScheduleDate(wk+delta,i);syncViews(false)},
        range(mode,i){focusScheduleDate(wk,i);doc.querySelector('#vtoggle [data-v="'+mode+'"]')?.click()}};
    }
    if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',install);else install();
  }
  return {mount,blocks,replaceBlocks,uniqueSession};
});
