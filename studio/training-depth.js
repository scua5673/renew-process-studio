/* The squad board orders each position by its place in team.players. The
   caller has already checked ownership, the training date and the selection. */
(function(root,factory){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./team-load.js'));
  if(root)root.PSTrainingDepth=factory(root.PSTeamLoad);
})(typeof window==='undefined'?null:window,function(load){
  'use strict';
  const SIZE=11;
  function assign(list,team,fallbackSlots,fn){
    if(!list.length)return [];
    team=team||{};
    const code=fn?.code||load.code,base=fn?.base||load.base;
    const meta=team.meta||{},names=new Map(),source=new Map();
    for(const pos of team.positions||[]){
      names.set(pos.id,meta.posAbbr?.[pos.id]||pos.name);
    }
    (team.players||[]).forEach((p,i)=>{
      if(p&&p.id!=null&&p.type!=='target')source.set(p.id,{id:p.posId,rank:i});
    });
    let remaining=list.map(p=>{
      const original=p.kind==='scout'?null:source.get(p.id);
      const id=original?.id||p.posId,pos=code(p.pos||names.get(id));
      return {p,id,pos,rank:original?.rank??Number.MAX_SAFE_INTEGER};
    }).sort((a,b)=>a.rank-b.rank);

    // Older tbSlots carry only an abbreviation. Join by card index if it
    // still matches, so two cards with the same label keep separate queues.
    const saved=meta.tbSlots;
    const valid=c=>c&&c.ab&&[c.x,c.y].every(n=>n!=null&&n!==''&&Number.isFinite(+n)&&+n>=0&&+n<=100);
    const cards=Array.isArray(saved)&&saved.length===SIZE&&saved.every(valid);
    const slots=cards?saved.map((c,i)=>{
      const pos=code(c.ab),id=c.posId||meta.tbCards?.[i];
      const same=!names.has(id)||code(names.get(id))===pos;
      return {id:same?id:null,pos,slot:[+c.x/100,+c.y/100,i+1,c.ab]};
    }):fallbackSlots.map(slot=>({pos:code(slot[3]),slot}));
    if(slots.length!==SIZE)throw Error('훈련용 포메이션은 11자리가 필요합니다.');
    const groups=Array.from({length:Math.ceil(list.length/SIZE)},(_,i)=>({
      cap:Math.min(SIZE,list.length-SIZE*i),members:new Map()
    }));

    // Reserve the first choice of every position, then the next choice for
    // the next team. Avoid taking another team's keeper to fill a field gap.
    const keeper=slots.find(s=>s.pos==='GK')||slots.reduce((a,b)=>a.slot[0]<=b.slot[0]?a:b);
    function reserve(seats,accept){
      for(const g of groups)for(const s of seats){
        if(g.members.size===g.cap)break;
        if(g.members.has(s))continue;
        const i=remaining.findIndex(r=>accept(s,r));
        if(i>=0)g.members.set(s,remaining.splice(i,1)[0].p);
      }
    }
    reserve([keeper],(s,r)=>r.pos==='GK'&&s.id&&r.id===s.id);
    reserve([keeper],(s,r)=>r.pos==='GK');
    reserve(slots,(s,r)=>s.id&&r.id===s.id);
    reserve(slots,(s,r)=>s.pos&&s.pos===r.pos);
    reserve(slots,(s,r)=>s.pos&&base(s.pos)===base(r.pos));

    // Only now fill sparse positions and place off-card or unassigned players.
    // Keep the board's usual near-position and line preferences.
    return groups.map(g=>{
      if(g.members.size<g.cap){
        const open=slots.filter(s=>!g.members.has(s));
        const match=load.match(open.map(s=>s.slot),remaining,fn);
        match.pick.forEach((j,i)=>{if(j>=0)g.members.set(open[i],remaining[j].p);});
        remaining=match.extra.map(j=>remaining[j]);
      }
      return slots.filter(s=>g.members.has(s)).map(s=>({p:g.members.get(s),slot:s.slot.slice()}));
    });
  }
  function byPosition(list,team,normalize=load.code) {
    // Coordinates run from the defending goal (x=0) towards the attacking goal.
    const anchors={GK:[.06,.5],LB:[.24,.1],LCB:[.19,.32],CB:[.19,.5],RCB:[.19,.68],RB:[.24,.9],
      LWB:[.39,.1],LDM:[.39,.34],DM:[.39,.5],RDM:[.39,.66],RWB:[.39,.9],
      LM:[.55,.1],LCM:[.54,.32],CM:[.54,.5],RCM:[.54,.68],RM:[.55,.9],AM:[.69,.5],
      LW:[.8,.12],CF:[.88,.5],ST:[.91,.5],RW:[.8,.88]};
    const cards=new Map(),codes=new Map(),meta=team?.meta||{};
    for(const [i,c] of (meta.tbSlots||[]).entries()){
      if(!c||![c.x,c.y].every(n=>n!=null&&n!==''&&Number.isFinite(+n)&&+n>=0&&+n<=100))continue;
      const xy=[c.x/100,c.y/100],id=c.posId||meta.tbCards?.[i];
      if(id)cards.set(id,xy);
      codes.set(normalize(c.ab),xy);
    }
    const players=new Map((team?.players||[]).map(p=>[p.id,p]));
    const ordered=list.map(p=>{
      const code=normalize(p.pos),id=p.kind==='scout'?null:players.get(p.id)?.posId;
      const slot=cards.get(id)||codes.get(code)||anchors[code]||[1,1];
      return {p,slot};
    });
    ordered.sort((a,b)=>a.slot[0]-b.slot[0]||a.slot[1]-b.slot[1]);
    return [ordered];
  }
  return {assign,byPosition};
});
