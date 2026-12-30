/* Today and the calendar use the same status precedence without editing the roster. */
(()=>{
  'use strict';
  const states={ok:'훈련',injury:'부상',rehab:'재활',rest:'휴식',out:'불참'};
  const time=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t||'')?t:'17:00';
  // Classify the primary position once for both Today and the weekly planner.
  // Unassigned players still count. A secondary role never adds a second player.
  const lines=[['GK','골키퍼'],['DF','수비'],['MF','미드필더'],['FW','공격'],['ETC','미분류']];
  const aliases=[
    [/GK|GOALKEEPER|키퍼|골리/,'GK'],
    [/수비형|홀딩|앵커|DEFENSIVEMID/,'DM'],
    [/공격형|플레이메이커|ATTACKINGMID/,'AM'],
    [/윙백|WINGBACK/,'WB'],[/풀백|FULLBACK|측면수비/,'FB'],
    [/센터백|중앙수비|중앙백|스토퍼|CENT(RE|ER)BACK/,'CB'],
    [/미드|미들|MIDFIELD/,'CM'],[/윙|WINGER/,'W'],
    [/스트라이커|공격수|타겟|STRIKER|FORWARD/,'ST'],[/수비|DEFENDER/,'DF'],[/공격/,'FW']
  ];
  const roles=[
    [/^GK$/,'GK'],
    [/^(DF|DEF|[LR]?(CB|WB|FB)|[LR]B|SW)$/,'DF'],
    [/^(MF|MID|[LR]?[DAC]M|[DAC]MF|C[DA]M|[LR]M)$/,'MF'],
    [/^(FW|ATT|[LR]?(W|WG|ST|F)|CF|SS)$/,'FW']
  ];
  function position(name,abbr){
    const pos=String(name||'').trim(),label=String(abbr||'').trim().toUpperCase();
    const text=pos.toUpperCase().replace(/\s+/g,'');
    const match=aliases.find(([re])=>re.test(text))?.[1];
    const side=/좌|왼|LEFT/.test(text)?'L':/우|오른|RIGHT/.test(text)?'R':'';
    const normal=side&&/^(CB|FB|WB|W)$/.test(match)?side+(match==='FB'?'B':match):match;
    for(const code of [text,normal,label]){
      const line=code&&roles.find(([re])=>re.test(code))?.[1];
      if(line)return {pos,code:label&&label.length<=4?label:code,line};
    }
    return {pos,code:'',line:'ETC'};
  }
  function groups(people){
    const rows=lines.map(([key,label])=>({key,label,players:[]}));
    const byKey=new Map(rows.map(row=>[row.key,row]));
    for(const p of people){
      if(p.status==='ok')(byKey.get(p.line)||byKey.get('ETC')).players.push(p);
    }
    return rows.filter(row=>row.key!=='ETC'||row.players.length);
  }
  function roster(raw,day,slot,tr,participation,sessionDay){
    // A group filter on the calendar changes visibility, not session membership.
    const scoped=tr.grp?.length||tr.schoolYears?.length||sessionDay?.grp;
    const eligible=p=>!scoped||window.PSTeamAudience.playerMatch(p,tr,sessionDay);
    const at=time(tr.time);
    const date=new Date(),today=new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
    const period=['새벽','오전','오후','저녁'].includes(slot)?slot:
      +at.slice(0,2)<6?'새벽':+at.slice(0,2)<12?'오전':+at.slice(0,2)<18?'오후':'저녁';
    const map=tr.sessionPlan?.status||{};
    const positions=new Map();
    for(const q of Array.isArray(raw.positions)?raw.positions:[]){
      if(q?.id!=null)positions.set(q.id,position(q.name,raw.meta?.posAbbr?.[q.id]));
    }
    const unassigned=position('');
    const players=(raw.players||[]).filter(p=>p?.id&&eligible(p)&&!p.grad&&p.type!=='target'&&(p.manual||String(p.name||'').trim())).map(p=>{
      let st=Object.hasOwn(states,p.status)?p.status:'ok';
      if(['out','rest'].includes(st)&&p.statusUntil&&p.statusUntil<day)st='ok';
      const actual=day>today&&participation?.forecast
        ?participation.forecast(raw.meta||{},p.id,day,'train',st,today,period,p.statusUntil)
        :participation?.resolve(raw.meta||{},p.id,day,'train',st,today,true,period);
      if((day>today||['record','session'].includes(actual?.source))&&Object.hasOwn(states,actual?.s))st=actual.s;
      const custom=Object.hasOwn(map,p.id)&&Object.hasOwn(states,map[p.id]);
      const role=positions.get(p.posId)||unassigned;
      return {id:String(p.id),name:String(p.name||'이름 미등록'),no:String(p.num||'–'),status:custom?map[p.id]:st,
        teamStatus:st,custom,...role,gk:role.line==='GK'};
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
  window.PSSessionPlayers={roster,states,time,goal,groups};
})();
