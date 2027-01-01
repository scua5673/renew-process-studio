/* Estimate the action at 1× in metres and seconds. Only newly authored or
   explicitly opted-in transitions are timed here. Leave moveSpeed to the player. */
(function(root,make){
  const api=make();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.PSMatchPace=api;
})(typeof window==='undefined'?null:window,function(){
'use strict';
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const list=items=>Array.isArray(items)?items:[];
const byId=items=>new Map(list(items).filter(p=>finite(p)&&p.id!=null).map(p=>[p.id,p]));

// Identical midpoint convention to _curvePt. A curved run can end where it began.
function length(a,b,bend){
  if(!finite(a)||!finite(b))return 0;
  const mx=Number(bend?.mx)||0,my=Number(bend?.my)||0;
  if(!mx&&!my)return distance(a,b);
  let total=0,x=a.x,y=a.y;
  for(let k=1;k<=16;k++){
    const u=k/16,c=4*u*(1-u);
    const X=a.x+u*(b.x-a.x)+c*mx,Y=a.y+u*(b.y-a.y)+c*my;
    total+=Math.hypot(X-x,Y-y);x=X;y=Y;
  }
  return Number.isFinite(total)?total:0;
}
function seconds(f,next,env){
  const a=f.snap,b=next.snap,curves=f.curves||{};
  const {specs,units,cx,cy,broadcast}=env;
  const pitch=specs[a.pitchSpec]||specs.fifa;
  const m=pitch.blank&&pitch.m>0?specs.fifa.len*units/pitch.m:units;
  const players=byId(b.players),gear=byId(b.equipment);
  let time=0;
  // Players sharing one keyframe arrive together. A short change of direction
  // uses a lower average speed than an open run. Metres are independent of zoom.
  for(const p of list(a.players)){
    if(!p||p.coach)continue;
    const d=length(p,players.get(p.id),curves[p.id])/m;
    if(d>.05)time=Math.max(time,d/Math.min(7.2,3.6+.36*d));
  }
  function flight(from,to,id){
    const bend=curves[id],d=length(from,to,bend)/m;
    if(!(d>.05))return;
    const shot=!pitch.blank&&Math.abs(to.y-cy)<=pitch.goal*m/2&&
      Math.abs(to.x-cx)>=(pitch.len/2-.1)*m&&Math.abs(from.x-cx)<pitch.len*m/2;
    const air=Math.min(3,Math.max(0,Number(bend?.air)||0));
    // An attacker carrying the ball is not kicking a pass to themselves.
    const carry=!shot&&!air&&list(a.players).some(p=>{
      if(!finite(p)||p.coach||distance(p,from)>1.6*m)return false;
      const q=players.get(p.id);
      return q&&distance(q,to)<=1.6*m&&distance(p,q)>=.5*d*m;
    });
    const velocity=shot?22:carry?Math.min(5.6,3+.3*d):Math.min(18,10+.2*d);
    // In 3D the foot reaches the ball a fraction of a segment after it starts.
    const launch=id==='ball'&&broadcast&&!carry&&broadcast.ballU(a,b,broadcast.KICK.contact,m,curves)===0
      ?broadcast.KICK.contact:0;
    const arc=!shot&&air?Math.sqrt(8*1.45*air/9.81):0;
    time=Math.max(time,Math.max(d/velocity,arc)/(1-launch));
  }
  flight(a.ball,b.ball,'ball');
  for(const item of list(a.equipment)){
    if(item?.team==='ball')flight(item,gear.get(item.id),item.id);
  }
  // Keep a readable beat on diagrams and an upper bound on malformed imports.
  return time>0?Math.round(1000*Math.min(20,Math.max(.3,time)))/1000:1;
}
function sync(frames,env){
  for(let i=0;i+1<frames.length;i++){
    const f=frames[i],next=frames[i+1];
    if(f?.matchPace!==true||!f.snap||!next?.snap||next.cut||f.curves?.sceneCut)continue;
    if(!Array.isArray(f.snap.players)||!Array.isArray(next.snap.players))continue;
    if((f.snap.pitchSpec||'fifa')!==(next.snap.pitchSpec||'fifa'))continue;
    const dur=seconds(f,next,env);
    if(dur!==f.dur)f.dur=dur;
  }
}
function automatic(frames){
  return !!frames?.[0]?.matchPace&&frames.every((f,i)=>i===frames.length-1||f?.matchPace);
}
// In a multi-page film a paused page must not change its neighbours' tempo.
function pageFlow(frames,legacy){
  const flags=new Array(frames.length);
  for(let i=0,j;i<frames.length;i=j){
    j=i+1;
    while(j<frames.length&&!frames[j].cut)j++;
    const flow=automatic(frames.slice(i,j))?!frames[i].pauseBetween:legacy;
    flags.fill(flow,i,j);
  }
  return flags;
}
// Only automatic transitions change with representation. Keep authored holds and cuts.
function playbackDuration(f,token){
  return token&&f?.matchPace===true&&!f.tokenMatch&&!f.curves?.sceneCut?1:Math.max(.3,+f?.dur||1);
}
return {seconds,sync,automatic,pageFlow,playbackDuration};
});
