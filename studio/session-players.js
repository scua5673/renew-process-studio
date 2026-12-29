/* Today and the calendar use the same status precedence without editing the roster. */
(()=>{
  'use strict';
  const states={ok:'훈련',injury:'부상',rehab:'재활',rest:'휴식',out:'불참'};
  const time=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t||'')?t:'17:00';
  function roster(raw,day,slot,tr,participation,sessionDay){
    // A group filter on the calendar changes visibility, not session membership.
    const scoped=tr.grp?.length||tr.schoolYears?.length||sessionDay?.grp;
    const eligible=p=>!scoped||window.PSTeamAudience.playerMatch(p,tr,sessionDay);
    const at=time(tr.time);
    const date=new Date(),today=new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
    const period=['새벽','오전','오후','저녁'].includes(slot)?slot:
      +at.slice(0,2)<6?'새벽':+at.slice(0,2)<12?'오전':+at.slice(0,2)<18?'오후':'저녁';
    const map=tr.sessionPlan?.status||{};
    const players=(raw.players||[]).filter(p=>p?.id&&eligible(p)&&!p.grad&&p.type!=='target'&&(p.manual||String(p.name||'').trim())).map(p=>{
      let st=Object.hasOwn(states,p.status)?p.status:'ok';
      if(['out','rest'].includes(st)&&p.statusUntil&&p.statusUntil<day)st='ok';
      const actual=day>today&&participation?.forecast
        ?participation.forecast(raw.meta||{},p.id,day,'train',st,today,period,p.statusUntil)
        :participation?.resolve(raw.meta||{},p.id,day,'train',st,today,true,period);
      if((day>today||['record','session'].includes(actual?.source))&&Object.hasOwn(states,actual?.s))st=actual.s;
      const custom=Object.hasOwn(map,p.id)&&Object.hasOwn(states,map[p.id]);
      const pos=raw.positions?.find(q=>q.id===p.posId)?.name||'';
      return {id:String(p.id),name:String(p.name||'이름 미등록'),no:String(p.num||'–'),status:custom?map[p.id]:st,
        teamStatus:st,custom,gk:/GK|GOALKEEPER|골키퍼|키퍼/i.test(pos)};
    });
    return players;
  }
  // Earlier calendar versions used planMinutes. Explicit planner edits take precedence.
  function goal(tr){
    for(const v of [tr.sessionPlan?.goal,tr.planMinutes]){
      if(Number.isInteger(+v)&&+v>0&&+v<=1440)return +v;
    }
    return 60;
  }
  window.PSSessionPlayers={roster,states,time,goal};
})();
