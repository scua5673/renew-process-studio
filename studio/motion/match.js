/* Distance-based football locomotion. This module reads a pair of board scenes.
   All state is per renderer, never attached to a player record or saved snapshot. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.PSMatchMotion=api
})(typeof window==='undefined'?null:window,function(){
'use strict';
const {PI,cos,sin,hypot,atan2,abs}=Math,TAU=PI*2,N=48;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const ease=x=>clamp(x)**2*(3-2*clamp(x)),wrap=x=>atan2(sin(x),cos(x));
const turnTo=(a,b,t)=>a+wrap(b-a)*t;
// When a pass crosses behind a runner there are two ways to open up.
// Prefer the already open shoulder near 180 degrees, not a full spin.
function halfTurn(origin,dir,bearing,weight){
  const diff=wrap(bearing-dir),near=dir+diff*(1-weight);
  if(origin==null||abs(diff)<2.32)return near;
  const other=near-Math.sign(diff)*TAU*(1-weight);
  return abs(wrap(other-origin))+.25<abs(wrap(near-origin))?other:near
}
const pulse=(x,width)=>Math.exp(-((x/width)**2));
// Ground contacts on the ball are keyed to the original left-right cycle.
const controlStride=speed=>.82+.38*speed+.39*ease(speed/1.8);
// Side-view match sample (2026-12-29), 160 two-second windows. Fit steps/s
// at nominal 180 cm. Ease back to the existing walk and extrapolation at
// the sparse ends. Never retime the path to achieve a desired cadence.
const runningWeight=v=>ease((v-1.55)/.95)*(1-ease((v-7.15)/1.65));
function stepLength(speed,height){
  const base=controlStride(speed),w=runningWeight(speed);
  if(!w)return base*height/180;
  const cadence=2.77665+(speed-3)*(speed<3 ? .45581 : .16883);
  return 2*speed/mix(2*speed/base,cadence,w)*height/180
}
function seed(id){
  let n=31;
  for(const ch of String(id))n=(Math.imul(n,31)+ch.charCodeAt(0))>>>0;
  return ((Math.imul(n,2654435761)>>>0)/4294967296)
}
// Sample the board's actual path including its bend. Accumulate cycles instead of
// dividing total distance by the current stride, which slips when speed changes.
function gait(a,b,bend,duration,units,curve,path,carrying){
  const cycles=[0],speed=[0];
  let x=a.x,y=a.y,control=0;
  for(let i=1;i<=N;i++){
    const u=i/N,p=path?path(u):curve(a.x,a.y,b.x,b.y,bend,u);
    const ds=hypot(p.x-x,p.y-y)/units;
    // The board uses quadratic ease-in/out for displacement. The speed control
    // retimes the whole motion without changing the contact foot.
    const mid=(i-.5)/N,rate=path?1:2*Math.sqrt(2*Math.min(mid,1-mid));
    speed[i]=clamp(ds*N*rate/duration,0,9);
    control+=ds/controlStride(speed[i]);
    cycles[i]=carrying?control:cycles[i-1]+ds/stepLength(speed[i],180);
    x=p.x;y=p.y
  }
  if(path)speed[0]=speed[1];else speed[N]=0;
  return {cycles,speed,control}
}
function at(values,u){
  const t=clamp(u)*N,i=Math.min(N-1,Math.floor(t));
  return mix(values[i],values[i+1],t-i)
}
function possession(a,b,end,curves,units,curve,pass,routes){
  const acts=curves?.acts||{};
  // Only a ground ball that stays with the same runner is a dribble.
  let carry=null;
  if(a.ball&&b.ball&&!(curves?.ball?.air>0)&&!Object.values(acts).some(v=>v==='kick'||v==='headout')){
    const dist=(p,q)=>hypot(q.x-p.x,q.y-p.y)/units,d=dist(a.ball,b.ball);
    let best=Infinity;
    for(const p of a.players){
      const q=end.get(p.id);
      if(!q||p.coach||acts[p.id]||d<.5||dist(p,q)<.5*d)continue;
      const gap=Math.max(dist(p,a.ball),dist(q,b.ball));
      if(gap<=1.6&&gap<best){best=gap;carry=p.id}
    }
  }
  const sender=a.players.find(p=>acts[p.id]==='kick')||
    (pass&&carry==null&&!acts[pass.kicker]?pass.kp:null);
  if(sender&&a.ball&&b.ball){
    const path=routes?.get(sender.id);
    const endPlayer=end.get(sender.id)||sender;
    const fromBall=u=>{
      const p=path?path(u):curve(sender.x,sender.y,endPlayer.x,endPlayer.y,curves?.[sender.id],u);
      return {x:(a.ball.x-p.x)/units,z:(a.ball.y-p.y)/units}
    };
    const dx=b.ball.x-a.ball.x,dz=b.ball.y-a.ball.y;
    return {carry,sender:sender.id,strike:{angle:atan2(dx,dz),foot:sender.foot,fromBall,short:hypot(dx,dz)<4*units}}
  }
  return {carry}
}
// Evaluate the lane once per scene. Measure in pitch metres and include a
// defender crossing the running line, not just the nearest shirt at release.
function runway(a,b,player,units,path,routes){
  const end=new Map(b.players.map(p=>[p.id,p]));
  const others=a.players.filter(p=>!p.coach&&p.id!==player.id&&
    (player.team==null||p.team!==player.team)&&end.has(p.id));
  const samples=[];
  for(let i=0;i<=12;i++){
    const u=i/12,p=path(u);
    const prev=path(Math.max(0,u-.04)),next=path(Math.min(1,u+.04));
    const dx=next.x-prev.x,dz=next.y-prev.y,d=hypot(dx,dz);
    let space=d>0?1:0;
    if(d)for(const q of others){
      const to=end.get(q.id),pos=routes?.get(q.id)?.(u);
      const x=((pos?.x??mix(q.x,to.x,u))-p.x)/units,z=((pos?.y??mix(q.y,to.y,u))-p.y)/units;
      const ahead=(x*dx+z*dz)/d,across=abs(x*dz-z*dx)/d;
      if(ahead<-.6||ahead>5||across>2.1)continue;
      space=Math.min(space,Math.max(ease((across-.9)/1.2),ease((ahead-2)/3),ease(-ahead/.6)))
    }
    samples.push({space,angle:atan2(dx,dz)})
  }
  return (from,to)=>{
    const begin=Math.floor(from*12),last=Math.ceil(to*12);
    let room=1,turn=0;
    for(let i=begin;i<=last;i++){
      room=Math.min(room,samples[i].space);
      if(i>begin)turn+=abs(wrap(samples[i].angle-samples[i-1].angle))
    }
    return room*(1-ease((turn-.16)/.48))
  }
}
// The same boot comes forward once per gait cycle. Place the next touch
// on that beat and let a clear sprint skip a full cycle between touches.
// Keyframes are fixed boundary conditions, even in the middle of a run.
function carryPlan(track,player,a,b,path,units,routes,duration,profile){
  const gait=track.gait,cycles=gait.cycles;
  const foot=profile?.foot||player.foot;
  const scale=180/clamp(Number(profile?.height||player.motionBody?.height)||178,80,240);
  const delta=cycles[N]*scale;
  if(!(delta>=.45&&delta<=128))return;
  const start=seed(player.id)+track.start*scale;
  const pace=hypot(b.ball.x-a.ball.x,b.ball.y-a.ball.y)/(units*duration);
  const first=path(.05),dx=first.x-player.x,dz=first.y-player.y;
  const sideGap=((a.ball.x-player.x)*dz-(a.ball.y-player.y)*dx)/(units*hypot(dx,dz)||1);
  // A centred, unassigned short dribble retains alternating feet.
  const side=foot==='R'?1:foot==='L'?-1:abs(sideGap)>.12?Math.sign(sideGap):
    pace>=4.9?(seed(player.id)<.5?-1:1):0;
  if(!side)return;
  const room=runway(a,b,player,units,path,routes);
  const key=(u,ball)=>({u,x:ball.x/units,z:ball.y/units});
  const begin=key(0,a.ball),finish=key(1,b.ball);
  const beats=[begin];
  const phase=start-(side>0 ? .44 : .94);
  let j=1;
  for(let beat=Math.ceil(phase);beat<phase+delta;beat++){
    const value=(beat-phase)/scale;
    while(j<N&&cycles[j]<value)j++;
    const u=(j-1+(value-cycles[j-1])/(cycles[j]-cycles[j-1]||1))/N;
    const speed=at(gait.speed,u);
    if(speed<1||Math.min(u,1-u)*duration<.095||track.prepare&&(1-u)*duration<.19)continue;
    const pos=path(u),p=path(Math.max(0,u-.01)),q=path(Math.min(1,u+.01));
    const angle=atan2(q.x-p.x,q.y-p.y);
    const forward=.471,across=.136*side;
    const x=pos.x/units+forward*sin(angle)+across*cos(angle);
    const z=pos.y/units+forward*cos(angle)-across*sin(angle);
    // A coach can start with the ball already a stride ahead, or
    // finish directly over it. Never pull it back to make a footfall.
    if((x-begin.x)*sin(angle)+(z-begin.z)*cos(angle)<.12||
       (finish.x-x)*sin(angle)+(finish.z-z)*cos(angle)<.12||
       hypot(x-begin.x,z-begin.z)>14*duration*u||
       hypot(finish.x-x,finish.z-z)>14*duration*(1-u))continue;
    beats.push({u,x,z,speed,beat})
  }
  beats.push(finish);
  if(beats.length===2&&track.prepare)return;
  const spans=[];
  for(let i=0;i<beats.length-1;){
    const from=beats[i++],far=beats[i+1];
    if(from.speed>=5.6&&far?.speed>=5.4&&far.beat===from.beat+2&&
       room(from.u,far.u)>.72&&hypot(far.x-from.x,far.z-from.z)>5.8)i++;
    const to=beats[i],d=hypot(to.x-from.x,to.z-from.z);
    const open=room(from.u,to.u)*ease(((from.speed||0)-3.1)/2.55);
    // A straight chord already leads an accelerating runner. Count that
    // distance in the budget, and follow a sharp turn instead of cutting
    // across the carrier's feet. Both corrections vanish at the contacts.
    const startPos=path(from.u),endPos=path(to.u),mid=path((from.u+to.u)*.5);
    const bowX=(mid.x-(startPos.x+endPos.x)*.5)/units;
    const bowZ=(mid.y-(startPos.y+endPos.y)*.5)/units;
    const clearance=Math.min(hypot(from.x-startPos.x/units,from.z-startPos.y/units),
                             hypot(to.x-endPos.x/units,to.z-endPos.y/units));
    const bow=hypot(bowX,bowZ);
    const bend=Math.min(.20*d/(bow||1),Math.max(ease((bow-.10)/.42)*(1-open),ease((.32-clearance)/.24)));
    const drift=hypot((from.x+to.x)*.5-mid.x/units+bowX*bend,
                      (from.z+to.z)*.5-mid.y/units+bowZ*bend);
    const seconds=(to.u-from.u)*duration;
    // Each 4t(1-t) offset consumes up to four times its amplitude in
    // forward velocity. Reserve enough travel even at the end of a brake.
    const lead=Math.min(.17+1.52*open,d*(.095+.105*open),.23*d-bow*bend,Math.max(0,2.12-drift),
                        Math.max(0,(15*seconds-d)/4));
    // Match the runner's velocity at the instep and across a keyframe.
    // Limit the correction for a ball authored well ahead of the runner.
    const bendX=bowX*bend,bendZ=bowZ*bend;
    const tangent=(u,sign)=>{
      const lo=Math.max(0,u-.001),hi=Math.min(1,u+.001),p=path(lo),q=path(hi);
      const scale=(to.u-from.u)/((hi-lo)*units);
      const x=(q.x-p.x)*scale-(to.x-from.x)-sign*4*bendX;
      const z=(q.y-p.y)*scale-(to.z-from.z)-sign*4*bendZ;
      const limit=Math.min(1,.38*d/(hypot(x,z)||1));
      return {x:x*limit,z:z*limit}
    };
    const contact=Math.min(.22,.062/seconds);
    const push=lead/(d||1)*(from.speed?1:.42);
    spans.push({from,to,push,bendX,bendZ,contact,
      start:tangent(from.u,1),end:tangent(to.u,-1)})
  }
  return {spans,side,path,units}
}
function carrySample(plan,u){
  const {spans,side,path,units}=plan;
  const {from,to,push,bendX,bendZ,contact,start,end}=spans.find(s=>s.to.u>=u)||spans[spans.length-1];
  const t=clamp((u-from.u)/(to.u-from.u)),p=path(u);
  // Accumulate a short push, free roll under drag, then cushion against
  // the arriving foot. The extra travel and its slope vanish at both ends.
  // Use elapsed time so seeking, playback and export use the same curve.
  const near=Math.min(t,1-t);
  const roll=near<contact?near*near*(.5/contact-1):t*(1-t)-.5*contact;
  const f=t+4*push*roll*(1+.09*(1-2*t));
  const blend=v=>v*clamp(1-v/(2*contact))**2;
  const take=blend(t),give=blend(1-t);
  const x=mix(from.x,to.x,f)+4*t*(1-t)*bendX+start.x*take-end.x*give-p.x/units;
  const z=mix(from.z,to.z,f)+4*t*(1-t)*bendZ+start.z*take-end.z*give-p.y/units;
  const tap=(from.speed?1:ease(t/.65))*(to.speed?1:ease((1-t)/.65));
  return {x,z,side,tap,chase:ease((hypot(x,z)-.56)/.65)}
}
function plan(prev,a,b,curves,duration,units,curve,pass,routes,next,profileOf){
  const end=new Map(b.players.map(p=>[p.id,p])),paths=new Map();
  const joined=prev&&prev.b===a&&a!==b&&!curves?.sceneCut;
  const series=joined?prev.series:{},startTime=joined?prev.startTime+prev.duration:0;
  const acts=curves?.acts||{};
  const play=possession(a,b,end,curves,units,curve,pass,routes),carry=play.carry;
  // A kick often leaves the foot only 70 ms into the NEXT scene. Start the
  // backswing before the keyframe, with exactly the same leg, aim and clock.
  const ahead=next&&routes&&!curves?.sceneCut&&!next.curves?.sceneCut?
    possession(b,next.snap,new Map(next.snap.players.map(p=>[p.id,p])),next.curves,units,curve,next.pass,next.routes):null;
  for(const p of a.players){
    const q=end.get(p.id)||p,prior=joined&&prev.paths.get(p.id);
    // Keep the original phase integral even across off-ball runs so the
    // same boot still makes every touch on pre-existing dribble sequences.
    const controlStart=prior?prior.controlStart+(prior.gait?.control||0):0;
    const onBall=carry===p.id;
    const previousEnd=prior?prior.start+(prior.gait?.cycles[N]||0):0;
    const start=onBall?controlStart:previousEnd;
    const distance=hypot(q.x-p.x,q.y-p.y)/units;
    const bend=curves?.[p.id];
    const travel=Math.max(distance,hypot(bend?.mx||0,bend?.my||0)/units);
    const walks=a!==b&&travel>=(routes?.has(p.id)?.045:.4);
    const path=routes?.get(p.id);
    const track={start,controlStart,path,gait:walks?gait(p,q,curves?.[p.id],duration,units,curve,path,onBall):null};
    if(onBall){
      track.bentBall=!!(curves?.ball?.mx||curves?.ball?.my);
      // Playback without lookahead can only gather on the first touch.
      if(prior&&prior.gather==null)track.join=previousEnd-start
    }else if(ahead?.carry===p.id&&track.gait){
      track.gather=controlStart+track.gait.control-start-track.gait.cycles[N]
    }
    if(play.strike&&play.sender===p.id)track.strike=play.strike;
    if(ahead?.strike&&ahead.sender===p.id&&!acts[p.id]){
      track.prepare={strike:ahead.strike,duration:next.duration}
    }
    // A ball dropping from a header or chest reception belongs to the
    // incoming flight until it lands, even if this runner is closest.
    if(onBall&&track.gait&&!track.bentBall&&!curves?.sceneCut&&!(joined&&prev.height)){
      const route=path||(u=>curve(p.x,p.y,q.x,q.y,curves?.[p.id],u));
      track.drive=carryPlan(track,p,a,b,route,units,routes,duration,profileOf?.(p))
    }
    paths.set(p.id,track)
  }
  // Bind only reachable ground receptions. A coach's destination stays fixed.
  if(b.ball&&!(curves?.ball?.air>0)&&carry==null)for(const p of b.players){
    const track=paths.get(p.id);
    if(!track||p.coach||!((p.id===pass?.receiver&&!acts[p.id])||acts[p.id]==='recv'))continue;
    const x=(b.ball.x-p.x)/units,z=(b.ball.y-p.y)/units;
    if(hypot(x,z)<.88){
      track.trap={x,z};
      if(a.ball)track.incoming=atan2(a.ball.x-p.x,a.ball.y-p.y)
    }
  }
  let height=0;
  if(b.ball)for(const p of b.players){
    const move=pass?.backpass&&pass.receiver===p.id?'recv':acts[p.id]||(p.id===pass?.receiver&&pass.air?'headin':null);
    if(!move||hypot(b.ball.x-p.x,b.ball.y-p.y)>3*units)continue;
    const h=clamp(Number(p.motionBody?.height)||178,140,215)/100;
    if(move==='chest')height=.748*h-.11;
    if(move==='headin')height=.944*h-.11
  }
  return {a,b,paths,duration,pass,curves,carry,height,h0:joined?prev.height:0,series,startTime}
}
// Reparameterise the coach's path by distance, once per transition. A bend
// must not speed up again as the ball approaches the receiving player.
function ballPath(a,b,bend,units,seconds,curve,release=0){
  const level=clamp(+bend?.air||0,0,3),time=seconds*(1-release);
  const point=t=>curve(a.x,a.y,b.x,b.y,bend,t);
  const lengths=[0],dx=b.x-a.x,dy=b.y-a.y;
  let distance=hypot(dx,dy);
  if(bend?.mx||bend?.my){
    let last=a;
    for(let i=1;i<=N;i++){
      const pt=point(i/N);
      lengths.push(lengths[i-1]+hypot(pt.x-last.x,pt.y-last.y));
      last=pt
    }
    distance=lengths[N]
  }
  const metres=distance/units;
  // Friction on the ground, quadratic drag in flight. Normalise both to
  // the original arrival tick, bounding the correction on slow diagrams.
  const loss=Math.min(.21,1.45*time*time/Math.max(.1,metres));
  const drag=Math.min(.6,.016*metres);
  const curveSpin=clamp((dx*(bend?.my||0)-dy*(bend?.mx||0))*4/Math.max(1,distance*distance),-.55,.55);
  function sample(u){
    if(u<=release||!metres)return {x:a.x,y:a.y};
    if(u>=1)return {x:b.x,y:b.y};
    const t=(u-release)/(1-release);
    const f=level?Math.log1p(drag*t)/Math.log1p(drag):t+loss*t*(1-t);
    if(lengths.length===1)return point(f);
    const along=f*distance;
    let lo=0,hi=N;
    while(hi-lo>1){
      const mid=(lo+hi)>>1;
      if(lengths[mid]<along)lo=mid;else hi=mid
    }
    return point((lo+(along-lengths[lo])/(lengths[hi]-lengths[lo]||1))/N)
  }
  return {sample,time,level,release,curveSpin}
}
// Vertical motion uses time, independently of horizontal drag. The loft
// is measured above the chord, so even a low cross descends into a header.
function altitude(plan,u,level){
  const {h0,height:h1}=plan;
  if(!level){
    if(h0&&!h1)return Math.max(0,h0-Math.max(h0,.5*gravity*plan.duration**2)*u*u);
    return Math.max(0,h0*(1-u*u)+h1*u*(2-u))
  }
  const lift=level*1.45,seconds=plan.flight?.time??plan.duration;
  const arc=clamp(gravity*seconds**2/8,lift*.8,lift*1.22);
  return mix(h0,h1,u)+4*arc*u*(1-u)
}
function carryBall(row,u,point){
  if(!row?.touch||u<=0||u>=1)return;
  const {x,z}=row.root.position,{phase,speed,dir,drive}=row.touch;
  if(drive){
    if((point.y??.11)<.36){point.x=x+drive.x;point.z=z+drive.z}
    return
  }
  const beat=(phase+.06)*2,t=beat-Math.floor(beat);
  // One short push followed by a decelerating roll. Round the impulse
  // over the toe contact instead of accelerating in the middle of the step.
  const r=Math.min(t,1-t),q=clamp(r/.052);
  const roll=4*r*(1-r)*q*(2-q);
  const side=-.136*cos(beat*PI),forward=.471+(.022+.025*speed)*roll;
  const w=ease(Math.min(u,1-u)/.20)*ease((1.55-hypot(point.x-x,point.z-z))/.58)
    *ease(speed/.85)*ease((.36-(point.y??.11))/.20);
  point.x=mix(point.x,x+sin(dir)*forward+cos(dir)*side,w);
  point.z=mix(point.z,z+cos(dir)*forward-sin(dir)*side,w)
}
const strike=[[-.38,-.2,.09,.3],[-.15,-.49,.34,.87],[-.065,-.25,.11,.48],[0,.27,.032,.04],[.12,.62,.33,-.27],[.24,.4,.14,.02],[.38,.17,.035,.02]];
const cushion=[[-.38,.12,.07,.02],[-.12,.31,.14,-.22],[0,.16,.035,-.12],[.13,-.06,.024,.11],[.38,-.18,.11,.33]];
function swing(keys,t){
  let i=0;
  while(i+2<keys.length&&keys[i+1][0]<t)i++;
  const a=keys[i],b=keys[i+1],prev=keys[Math.max(0,i-1)],next=keys[Math.min(keys.length-1,i+2)];
  const d=b[0]-a[0],u=clamp((t-a[0])/d),w=1-u;
  return [1,2,3].map(k=>{
    const v=(b[k]-prev[k])/(b[0]-prev[0]),r=(next[k]-a[k])/(next[0]-a[0]);
    return mix(a[k],b[k],ease(u))+u*w*d*(w*v-u*r)
  })
}
// The caller supplies a horizontal frame (+Z faces the near touchline). A positive
// hip roll extends the left glove towards local -X. Forced sides take precedence.
function action(mv,pose,after=0){
  if(pose?.dive){
    const dx=mv.dx||0,dz=mv.dy||0,facing=(90-pose.yaw)*PI/180;
    const side=mv.side||(dx*cos(facing)-dz*sin(facing)<0?-1:1);
    return {type:'dive',angle:facing,t:pose.dive.t+after,side,high:pose.dive.high,reach:pose.dive.reach}
  }
  if(pose?.kick!=null||pose?.recv!=null){
    const kick=pose.kick!=null,t=kick?(pose.kick-.55)*.68:(pose.recv-1)*.38+after;
    return {type:kick?'strike':'cushion',t,angle:(90-pose.yaw)*PI/180,side:pose.foot==='L'?-1:1}
  }
  return null
}
// Timing is in seconds around the board's actual launch and reception ticks.
// On a pass the foot follows through even after the ball has left the boot.
function contactEvent(mv,pose,after,plan,id,u,contact,foot){
  const event=action(mv,pose,after);
  if(!plan)return event;
  if(event?.type==='dive'){
    // A carrier or a nearby teammate may enter the 8 m goalkeeper radius on
    // the build-up. Hold the set position until a shot, unless explicitly cued.
    const forced=String(plan.curves?.acts?.[id]||'').startsWith('dive');
    if(!forced){
      if(plan.carry!=null||plan.pass?.receiver!=null&&plan.pass.receiver!==id)return null;
      const pass=plan.pass;
      const carrier=pass&&plan.b.players.find(p=>p.id===pass.kicker);
      if(carrier&&hypot(carrier.x-pass.B.x,carrier.y-pass.B.y)<1.75*pass.m)return null
    }
    return event
  }
  if(pose?.chest!=null)return {type:'chest',angle:(90-pose.yaw)*PI/180,t:(u-1)*plan.duration+after};
  const track=plan.paths.get(id),until=(u-1)*plan.duration+after;
  const preview=track?.prepare&&!track.trap&&until<=0&&until-contact*track.prepare.duration>-.37;
  if(plan.carry===id&&!preview)return null;
  const strike=preview?track.prepare.strike:track?.strike;
  const at=preview?until-contact*track.prepare.duration:(u-contact)*plan.duration+after;
  if(strike&&at>-.37&&at<.37&&event?.type!=='cushion'){
    const side=(pose?.foot||foot||strike.foot)==='L'?-1:1;
    // A short outside-foot change of direction is reached with the foot,
    // without twisting the whole torso into the outgoing trajectory.
    const aim=strike.fromBall(contact),r=hypot(aim.x,aim.z);
    const offset=r<.08?0:wrap(atan2(aim.x,aim.z)-side*.21-strike.angle);
    const turn=strike.short?.94:.52;
    const target=r<.89?strike.fromBall(preview?0:u):null;
    return {type:'strike',angle:strike.angle+offset*turn*(1-ease(at/.25)),t:at,side,target,short:strike.short}
  }
  if(track?.incoming!=null&&until>-.37&&until<=0&&!event){
    return {type:'cushion',angle:track.incoming,t:until,side:foot==='L'?-1:1,target:track.trap}
  }
  if(event?.type==='strike'&&strike)return null;
  if(event?.type==='cushion'){
    event.t=(u-1)*plan.duration+after;
    event.target=plan.paths.get(id)?.trap
  }
  return event
}
// Finish an action across adjoining keyframes, never across edits or cuts.
function follow(row,plan,event,u,after=0){
  if(!plan){row.lastTouch=null;return event}
  const time=plan.startTime+plan.duration*u+after,prior=row.lastTouch;
  if(event){
    row.lastTouch={series:plan.series,time,event};return event
  }
  if(!prior||prior.series!==plan.series||time<prior.time)return null;
  const {type}=prior.event;
  const t=prior.event.t+(time-prior.time);
  if(t>(type==='dive'?2.65:.37)){row.lastTouch=null;return null}
  return {...prior.event,t}
}
// The board owns horizontal travel. Only the skeleton reacts to acceleration.
// Integrate a critically damped angular spring exactly over each time step.
const gravity=9.81;
function spring(axis,target,omega,dt){
  const error=axis.angle-target,rate=axis.rate+omega*error,decay=Math.exp(-omega*dt);
  axis.angle=target+(error+rate*dt)*decay;
  axis.rate=(axis.rate-rate*omega*dt)*decay;
  return axis.angle
}
function balance(row,speed,dir,yaw,dt,series){
  const x=speed*sin(dir),z=speed*cos(dir);
  let state=row.balance;
  if(!state||series!==state.series||dt>.12){
    state=row.balance={series,x,z,bank:{angle:0,rate:0},pitch:{angle:0,rate:0}}
  }
  if(dt>0){
    const ax=(x-state.x)/dt,az=(z-state.z)/dt;
    const lateral=ax*cos(yaw)-az*sin(yaw),forward=ax*sin(yaw)+az*cos(yaw);
    // A hard edit can imply arbitrary acceleration. Leave some of the
    // balance correction to the supporting leg instead of toppling over.
    spring(state.bank,clamp(.54*atan2(lateral,gravity),-.36,.36),17,dt);
    spring(state.pitch,clamp(.33*atan2(forward,gravity),-.14,.19),15,dt);
    state.x=x;state.z=z
  }
  return state
}
// A step is a loaded half-sine followed by free flight. The compression
// amplitude matches the takeoff and landing velocities of the parabola.
function bounce(phase,stride,stance,speed,scale){
  const period=.5*stride/speed,load=clamp(2*stance,.28,1)*period;
  const air=period-load,t=(phase*2-Math.floor(phase*2))*period;
  const height=t<load?-air*load/PI*sin(PI*t/load):(t-load)*(period-t);
  return .5*gravity*height*scale
}
// Lift the heel behind the runner, drive the knee, extend and retract the shin
// just before ground contact. The pull-back matches the backward velocity of
// the stance foot at both ends, unlike easing to rest relative to the pelvis.
function stepArc(f,stance,stride,effort,shuffle,moving,run){
  const contact=f<stance,travel=stride*stance;
  const front=Math.min(.32,travel*.425);
  const drive=1-.65*shuffle;
  const push=(.24+.39*effort)*drive;
  if(contact){
    const t=f/stance;
    const roll=push*ease((t-.65)/.35);
    return [(front-stride*f)*moving,.17*sin(roll)*moving,roll*moving]
  }
  const t=(f-stance)/(1-stance),k=t*(1-t);
  const rewind=k*(1-2*t)*stride*(1-stance);
  // Recover the shin earlier so it has room to brake before landing.
  // The correction and its derivative vanish at both support boundaries.
  let forward=front-travel*(1-ease(t))-rewind+2.1*k*k*t*stride;
  const tuck=sin(PI*t)**1.65*(1+.63*cos(PI*t));
  const heel=push*(1-ease(t/.54))+(.26+.79*effort)*tuck*drive;
  let roll=heel-(.18+.19*effort)*sin(PI*clamp((t-.5)/.5))**2;
  let lift=.17*sin(push)*(1-ease(t/.48))+(.074+.30*effort)*tuck*(1-.16*shuffle);
  if(run>0){
    // At both ends of the swing the boot moves backwards relative to
    // the hip at running speed. Cap reach, not the coach's stride length.
    const slope=stride*(1-stance);
    const back=Math.min(.063+.095*effort,slope*.086);
    // Start the return before the heel reaches the turf.
    const ahead=Math.min(.18+.01*effort,slope*.105);
    const from=2*back/slope,to=1-2*ahead/slope;
    let z;
    if(t<from)z=front-travel-back*(1-(1-t/from)**2);
    else if(t>to)z=front+ahead*(1-((t-to)/(1-to))**2);
    else z=mix(front-travel-back,front+ahead,ease((t-from)/(to-from)));
    forward=mix(forward,z,run);
    roll*=1-run*.32*ease(t/.34);
    const rise=.17*sin(Math.max(0,roll))+(.086+.063*effort)*sin(PI*t);
    lift=mix(lift,rise,run)
  }
  return [forward*moving,lift*moving,roll*moving]
}
// Height of the lower end of the sole relative to a level boot. Pitch the
// foot about the toe on push-off and use the heel on the way down.
const clearanceAt=(lift,roll)=>lift-(roll>0?.17:-.024)*sin(roll);
// Lock the loaded leg in pitch coordinates, including the non-kicking leg.
// The free leg still has momentum when its target changes at a scene boundary.
function planted(row,leg,step,stance,x,z,lift,roll,speed,dt,contact){
  const pos=row.root?.position;
  if(!pos||!dt){leg.anchor=leg.trace=null;return [x,z,lift,roll]}
  const {hip,width}=row.actor,ha=hip.rotation.y,a=row.yaw+ha;
  const hx=hip.position.x*width,ox=pos.x+hx*cos(row.yaw),oz=pos.z-hx*sin(row.yaw);
  const c=cos(a),s=sin(a),dx=width*(x+.097*leg.s),dz=width*z;
  const last=leg.anchor,prev=leg.trace;
  let wx=ox+dx*c+dz*s,wz=oz-dx*s+dz*c;
  if(!stance)leg.anchor=null;
  else if(last?.step===step){
    const relX=last.x-ox,relZ=last.z-oz;
    const ax=(relX*c-relZ*s)/width-.097*leg.s,az=(relX*s+relZ*c)/width;
    const blend=ease((.57-hypot(ax,az))/.08)*ease((.47-hypot(ax-x,az-z))/.16);
    wx=mix(wx,last.x,blend);wz=mix(wz,last.z,blend)
  }
  // Horizontal braking uses sole clearance. A raised heel still has
  // a planted toe. Keep lift independent so a lateral step can unload
  // before it travels sideways. Release on a seek or unreachable step.
  if(prev){
    const distance=hypot(wx-prev.x,wz-prev.z);
    const clearance=Math.max(0,clearanceAt(lift,roll),clearanceAt(prev.lift,prev.roll));
    const free=ease(clearance/.068);
    const reach=hypot(prev.x-ox,prev.z-oz)/width;
    const swingSpeed=3.1+1.42*speed;
    // The extra kick allowance is for reaching the ball near the turf.
    // Let it taper off in flight rather than adding it to a full swing.
    const contactSpeed=Math.max(13,swingSpeed);
    let cap=Math.min(contactSpeed,mix(.48+.23*speed,swingSpeed,free)+contact*9)*dt;
    if(!contact&&distance<.55&&clearance<.052){
      const limit=(.04+.01*speed+(2.3+speed)*ease((clearance-.012)/.04))*dt;
      cap=mix(cap,Math.min(cap,limit),ease((.62-reach)/.18))
    }
    if(distance>cap&&distance<1.25){
      const t=(1-cap/distance)*ease((.78-reach)/.19);
      wx=mix(wx,prev.x,t);wz=mix(wz,prev.z,t)
    }
    if(distance<1.25)lift=prev.lift+clamp(lift-prev.lift,-dt*6,dt*6);
    // Let the boot unload over several samples instead of snapping from its
    // locked point to the swing curve. Keep the foot free to meet a pass.
    if(prev.release>0&&!stance&&distance<.82&&!contact){
      const t=prev.release*Math.exp(-dt*24)*ease((.74-reach)/.19);
      wx=mix(wx,prev.x,t);wz=mix(wz,prev.z,t);lift=mix(lift,prev.lift,t)
    }
    roll=prev.roll+clamp(roll-prev.roll,-dt*14,dt*14)
  }
  if(stance&&last?.step!==step)leg.anchor={step,x:wx,z:wz,yaw:a};
  const release=stance?1:Math.max(0,(prev?.release||0)-dt/.105);
  leg.trace={x:wx,z:wz,lift,roll,release,yaw:leg.anchor?.yaw??prev?.yaw??a};
  return [((wx-ox)*c-(wz-oz)*s)/width-.097*leg.s,((wx-ox)*s+(wz-oz)*c)/width,lift,roll]
}
function place(row,params){
  const {actor:p,offset}=row;
  const keeper=row.keeper&&!row.distributing;
  const {mv,track,u,clock,dt,bearing,range,opponent,event}=params;
  const gait=track?.gait;
  const targetSpeed=gait?at(gait.speed,u)*(1-ease((params.after||0)/.22)):(params.pace||0);
  // Damp pose amplitude, never the authored distance or stride integral.
  const speed=row.pace=mix(row.pace??targetSpeed,targetSpeed,1-Math.exp(-dt*23));
  const scale=1.8/p.meters;
  const beat=offset+((track?.start||0)+(gait?at(gait.cycles,u):0))*scale;
  let phase=beat;
  if(track?.gather||track?.join){
    // Approach the nearest equivalent footfall, without a cut on reception.
    const delta=(track.gather||track.join)*scale;
    phase+=(delta-Math.round(delta))*(track.join?1-ease(u/.28):ease(u))
  }
  const dir=mv?.total||gait?params.dir:bearing;
  const guard=opponent&&!keeper?ease((11-range)/8)*(1-ease((speed-2)/2.35)):0;
  const effort=ease(speed/7),moving=ease(speed/1.25);
  const responding=1-Math.exp(-dt*16);
  const carrying=params.carry?1:0;
  const control=row.control=mix(row.control??carrying,carrying,responding);
  const drive=params.carry&&track?.drive?carrySample(track.drive,u):null;
  // In the gap after a push the runner drives both arms and lifts the
  // recovering knee. Ease back to the shorter control step on approach.
  const dribble=control*moving*(1-(drive?.chase||0));
  row.touch=params.carry?{phase:beat,speed,dir,drive}:null;
  const pace=clamp((speed-1.2)/6);
  const run=ease((speed-1.12)/2.58);
  // Slow retreat steps are open to the ball. At speed lead with the hips,
  // splitting the residual gaze between chest, neck and eyes.
  const weight=keeper ? .025 : mix(opponent?.18:.53,.98,run);
  // A defender retreats half open, a runner turns into the sprint.
  const travel=mix(weight*moving*(1-guard*.59),1,.89*dribble);
  let facing=halfTurn(row.yaw,dir,bearing,travel),impact=0,footZ=0,loading=0,toe=0,kick=0,support=0,side=1;
  const save=event?.type==='dive'?event:null;
  const chest=event?.type==='chest'?pulse(event.t,.165):0;
  if(event?.type==='chest')facing=turnTo(facing,event.angle,pulse(event.t,.22));
  else if(event&&!save){
    const {t}=event;
    side=event.side;
    impact=pulse(t,.195);
    kick=ease((t+.37)/.16)*ease((.37-t)/.19);
    support=ease((t+.27)/.135)*ease((.2-t)/.15);
    [footZ,loading,toe]=swing(event.type==='strike'?strike:cushion,t);
    const opening=event.type==='cushion'?clamp(wrap(dir-event.angle)*.58,-1.05,1.05)*moving:0;
    facing=turnTo(facing,event.angle+opening,kick)
  }
  if(save)facing=save.angle;
  const origin=row.yaw??facing;
  const error=wrap(facing-origin);
  const deadBand=(1-moving)*(1-kick)*(save?0:.165);
  const requested=clamp((error-clamp(error,-deadBand,deadBand))*(8+impact*5),-4.6,4.6);
  const velocity=mix(row.turnRate??requested,requested,1-Math.exp(-dt*19));
  row.turnRate=velocity;
  let yaw=origin+velocity*dt;
  if(save)yaw=turnTo(yaw,facing,ease(save.t*2));
  yaw=origin+clamp(wrap(yaw-origin),-dt*9.3,dt*9.3);
  row.yaw=yaw;
  const desired=clamp(wrap(bearing-yaw),-1.38,1.38);
  const look=row.gaze=mix(row.gaze??desired,desired,1-Math.exp(-dt*12));
  const turn=clamp(velocity,-2.8,2.8);
  const pivot=(1-moving)*(1-kick)*(save?0:ease((abs(velocity)-.42)/1.9));
  // For a change of facing in place the outside boot lifts first. No phase
  // accumulation while standing still and no change to travelled distance.
  row.pivotPhase=(row.pivotPhase??offset)+pivot*abs(velocity)*dt*.56;
  const walk=cos(dir-yaw),across=sin(dir-yaw)*moving;
  const ready=keeper?.4+.6*ease((24-range)/20):.94*guard+.28*dribble;
  const prep=row.ready=save?1:mix(row.ready??ready,ready,responding);
  const diveSide=save?-save.side:1;
  const recovery=save?1-ease((save.t-1.55)/1.1):1;
  const takeoff=save?ease((save.t-.02)/.84)*recovery:0,land=save?ease((save.t-.79)/.49):0;
  const reach=save?.reach??1;
  const gaze=clamp(atan2((params.ballHeight||0)-p.meters*.87,Math.max(.4,range)),0,.68);
  const dive=takeoff*(save?.high?1.28:1.39)+land*recovery*(save?.high ? .22 : .11);
  const change=gait?(at(gait.speed,u+.08)-at(gait.speed,u-.08))*.095:0;
  const inertia=balance(row,speed,dir,yaw,dt,params.series);
  const anticipation=clamp(change+(targetSpeed-speed)*.082,-.125,.185);
  const surging=row.lean=mix(row.lean??0,.38*anticipation+.62*inertia.pitch.angle,responding);
  const brake=clamp(-surging*8);
  const cut=clamp(.045*turn+inertia.bank.angle,-.37,.37)*moving*(.4+.6*pace)*(1-impact);
  const stride=mix(stepLength(speed,p.meters*100),controlStride(speed)/scale,control);
  const stance=clamp((.69+.092*effort)/stride,.142,.56);
  const rock=cos(TAU*(phase-stance*.48));
  const shoulders=cos(TAU*(phase+.072-stance*.12));
  const energy=moving*(.42+.58*effort)*(1-.68*impact)*(1-takeoff);
  const runningForm=ease((speed-1.75)/1.25)*ease((walk-.48)/.46)*(1-kick)*(1-prep)*(1-takeoff);
  const freeRun=runningForm*(1-dribble);
  let bob=(.028+.041*effort)*moving*(1-impact)*(.5-.5*cos(2*TAU*(phase-stance*.42)));
  if(freeRun>0)bob=mix(bob,.032+bounce(phase,stride,stance,speed,scale),freeRun);
  const breath=clock==null?0:sin(clock*3+offset*TAU);
  // Load the shoulder before the strike and let it travel back over the plant leg
  // after release. A short touch needs a much smaller counter-movement.
  const strikeWeight=event?.type==='strike'?kick*(event.short?.26:1):0;
  const draw=event?strikeWeight*pulse(event.t+.148,.115):0;
  const through=event?strikeWeight*pulse(event.t-.132,.119):0;
  const set=prep*(1-takeoff);
  const balanceFoot=(1-moving)*(1-impact)*(1-takeoff)*sin(offset*TAU);
  let hipY=.929-.073*moving-.043*impact+bob-.059*prep+.004*breath-.054*brake-.079*abs(cut)-.047*set-.032*draw-.041*pivot;
  if(save)hipY=mix(hipY,.76+(save.high ? .6 : .11)*pulse(save.t-.72,.23)-.54*land,takeoff);
  // Projected neck-to-hip line from 142 clear side-view samples. Use it
  // only as the steady forward lean. Preserve anticipation and braking.
  const running=runningWeight(speed)*ease((walk-.35)/.55)*(1-kick)*(1-dribble);
  const lean=mix(.082+.167*effort,clamp(5.02056+2.37022*(speed-3),2.8,17)*PI/180,running);
  const tilt=mix(lean+.11*impact+.213*prep+surging-.362*chest-.165*draw+.23*through,.079,takeoff);
  p.body.position.set(0,-p.sole*p.body.scale.y,0);p.body.rotation.set(0,0,0);
  // Extend from the plant foot towards the shot while keeping the board anchor fixed.
  const extension=save ? save.side*reach*.74*takeoff : 0;
  // Shift the pelvis over the planted leg, then into the new running line.
  const shift=save?0:-.04*rock*moving*(1-impact)-.085*support*side+.08*cut+.011*breath*(1-moving)+.025*balanceFoot-.042*pivot*cos(TAU*row.pivotPhase);
  p.hip.position.set(shift*(1-takeoff)+extension,hipY,0);
  p.hip.rotation.set(0,.136*shoulders*energy*walk-.144*side*impact,diveSide*dive);
  const wind=side*(.31*draw-.43*through);
  p.torso.rotation.set(tilt,-.315*shoulders*energy*walk+.21*look+.31*impact*side+wind+.092*balanceFoot,
    -cut+.049*rock*energy-.16*support*side-.113*draw*side+.04*balanceFoot);
  const glance=clock==null||keeper||event?0:.34*sin(1.9*clock+offset*TAU)**9*ease((range-5)/9)*(1-effort);
  p.head.rotation.set(-gaze*(1-takeoff)-.75*tilt+.22*ease((7-range)/6)+.14*dribble+.202*impact-.28*chest,mix(.61*look-.62*wind+.155*energy*shoulders+.057*breath+glance,-.22*diveSide,takeoff),.46*cut-.39*diveSide*takeoff);
  for(const {s,upper,fore} of p.arms){
    // Same-side arm travels backwards while the thigh swings forward.
    const pump=-s*(.38+.64*effort+.62*surging)*shoulders*moving*walk*(1-impact);
    const out=.139+.058*effort+.07*abs(rock)+.145*abs(across)+.235*prep+.76*chest+
      impact*(s===-side ? .91 : .37)+(s===-side?.3*draw:.31*through)+.065*s*balanceFoot;
    const balance=clamp(-s*cut)*1.15+.21*brake;
    // Counterbalance the loaded hip. Measure the backswing against the
    // pitch so the chest lean doesn't drive the elbow past the shoulder.
    const arm=.135+.28*energy+pump;
    const drive=mix(arm,.14+.19*effort-tilt+.69*pump,runningForm)-.31*prep-.4*impact*(s===side?-.28:1)+.046*s*breath+
      (s===-side?.38*draw-.65*through:-.16*draw+.21*through)+.105*s*balanceFoot;
    const lowArm=s*diveSide<0;
    const extend=lowArm?3.28+.07*land:2.74+.29*land;
    upper.rotation.set(mix(drive,lowArm?.35:.57,takeoff),-.085*s+turn*.055,s*mix(out+balance,extend,takeoff));
    const elbow=clamp(.39+1.03*energy+.4*impact+.48*prep-.32*pump+.12*s*sin(TAU*phase)*energy,.33,1.78);
    fore.rotation.set(mix(-elbow,-.24-.48*land,takeoff),-s*(.15+.27*energy),-s*(.034+.21*energy))
  }
  // Read the exact point the renderer will use, including the blend into
  // the coach's keyframes. Fit the boot to the ball, never move the ball.
  let ballX,ballZ;
  if(params.carry&&params.groundBall&&row.root&&(params.groundBall.y??.11)<.36){
    const ball={...params.groundBall};
    if(!track?.bentBall)carryBall(row,u,ball);
    const a=yaw+p.hip.rotation.y;
    const dx=ball.x-row.root.position.x,dz=ball.z-row.root.position.z;
    ballX=(dx*cos(a)-dz*sin(a))/p.width-p.hip.position.x*cos(p.hip.rotation.y);
    ballZ=(dx*sin(a)+dz*cos(a))/p.width-p.hip.position.x*sin(p.hip.rotation.y)
  }
  // Lead a passing or receiving step with a flexed knee. Release the
  // extra bend before the instep has to meet the ball.
  const approachFold=kick?ease((event.t+.37)/.08)*ease((-event.t-.08)/.125):0;
  for(const leg of p.legs){
    const {s,thigh,shin,foot}=leg;
    const step=phase+(s>0 ? .5 : 0),f=step%1;
    const shuffle=abs(across);
    let [forward,lift,roll]=stepArc(f,stance,stride/p.width,effort,shuffle,moving,freeRun);
    let z=forward*walk;
    // The trailing boot draws in under the hips without crossing the lead foot.
    let lateral=s*Math.max(-.048,.044+.077*prep-.042*run+across*forward*.85*s);
    z-=.039*shuffle*s;
    // Stagger the feet when waiting on a cross or jockeying. The hips follow
    // the loaded side rather than mirroring a symmetric mannequin stance.
    z+=s*balanceFoot*(.062+.047*set);
    lateral+=s*(.036*set+.043*chest);
    const pivotStep=row.pivotPhase+(s>0?.5:0);
    const pivotLift=pivot*Math.max(0,-cos(TAU*pivotStep));
    lift+=.074*pivotLift;
    z-=s*.076*pivotLift*Math.sign(turn);
    if(dribble){
      const toTouch=f>.44?f-.94:f+.06;
      const touching=drive?(s===drive.side?drive.tap:0):1;
      const tap=touching*dribble*pulse(toTouch,.067);
      lift=mix(lift,.057,tap);roll=mix(roll,-.12,tap);z=mix(z,.32,tap);
      lateral=mix(lateral,.032*s,tap);
      const reachLimit=drive ? .96 : .90;
      if(ballZ>.11&&ballZ<reachLimit){
        const inFront=ease((ballZ-.11)/.21)*ease((reachLimit-ballZ)/.14)*ease((.58-abs(ballX))/.25);
        const approach=dribble*inFront*ease(((drive ? .34 : .30)-abs(toTouch))/.11);
        // Aim the toe at the near surface, then separate as the ball
        // rolls away. Limit the lateral reach during a change of foot.
        const reach=touching*dribble*inFront*ease((.105-abs(toTouch))/.078);
        lateral=mix(lateral,clamp(ballX-.115*s,-.11,.11),reach);
        const space=(drive ? .068 : .046)*(1-reach);
        z=mix(z,Math.min(z,ballZ-.214-.113/p.width-space),approach)
      }
    }
    if(event&&!save&&event.type!=='chest'){
      if(s===side){
        const tap=event.short;
        z=mix(z,tap?.17+.52*footZ:footZ,kick);
        lift=mix(lift,tap?.015+.46*loading:loading,kick);
        // Draw a running receiver's foot up after absorbing the ball.
        // Keep the point of impact intact and clear the next recovery step.
        if(event.type==='cushion')lift+=.081*ease((speed-1.1)/2)*sin(PI*clamp((event.t-.04)/.245))**2;
        roll=mix(roll,tap?.47*toe:toe,kick);lateral=mix(lateral,.054*s,kick);
        if(event.target){
          const a=yaw+p.hip.rotation.y,dx=event.target.x/p.width,dz=event.target.z/p.width;
          const acrossHip=dx*cos(a)-dz*sin(a)-p.hip.position.x*cos(p.hip.rotation.y);
          const alongHip=dx*sin(a)+dz*cos(a)-p.hip.position.x*sin(p.hip.rotation.y);
          const k=pulse(event.t,.084)*ease((.97-hypot(dx,dz))/.22);
          // When receiving on the open side, the toe points outwards.
          // Leave room for the ball beyond the instep in both axes.
          // A cross-body reception still needs the full lateral reach.
          const open=event.type==='cushion' ? ease((side*acrossHip-.10)/.27) : 0;
          // When receiving beside the hip, yield sideways as well as
          // backwards so the rotating instep clears the first running touch.
          const recoil=drive?open*ease((side*acrossHip-.32)/.20)*(.026+.041*ease(event.t/.018)):0;
          const xAim=clamp(acrossHip-side*(.112+.088*open),-.38,.38)-side*recoil;
          const shoe=mix(.23,.185+.113/p.width,event.type==='strike' ? 1 : open);
          // Pull back the receiving instep as the weight transfers into
          // the first running stride. Keep the exact frame of impact.
          const give=drive&&event.type==='cushion' ?
            .039*mix(1,ease(event.t/.02),open)*ease((.1-event.t)/.06)*ease((speed-3.8)/2) : 0;
          const zAim=clamp(alongHip-shoe-give,-.33,.45);
          z=mix(z,zAim,k);lateral=mix(lateral,xAim,k);
          lift=Math.max(lift,(hipY-.088)-Math.sqrt(Math.max(.05,.87**2-z*z-lateral*lateral)))
        }
      }
      else{
        // The standing foot lands beside the ball. A running player's support
        // window is shorter, as the hips keep moving past that foot.
        const plantedZ=clamp(-event.t*speed,-.38,.28);
        z=mix(z,plantedZ,support);lift*=1-support;lateral=mix(lateral,.055*s,support);
        lift+=.083*moving*sin(PI*clamp((event.t+.27)/.17))**2;
        // After a running pass the support foot comes off the turf
        // before the hips pull it through into the next step.
        lift+=.065*ease((speed-1.5)/2)*sin(PI*clamp((event.t-.016)/.215))**2;
        roll=mix(roll,.38*ease((-plantedZ-.19)/.19),support)
      }
    }
    // During a sideways first touch, the ball can still be beside the
    // hip. Keep the swinging boot inside it as the pelvis turns.
    if(ballX!=null&&dribble){
      const gap=.113/p.width+.071,outside=s*ballX;
      const other=drive&&s!==drive.side;
      const recover=ease((outside-(other ? .22 : .27))/.13)*ease((.42-abs(ballZ-z))/.22);
      lateral-=s*dribble*recover*Math.max(0,.097+s*lateral+gap+(other ? .043 : 0)-outside);
      // Keep the free foot behind the rolling ball while the hips are
      // still facing the passer. Release the constraint as the ball clears.
      if(other&&ballZ>.14){
        const close=ease((.33-abs(ballX-.097*s-lateral))/.16)*ease((.89-ballZ)/.22);
        z=mix(z,Math.min(z,ballZ-.236-.113/p.width),close*ease((ballZ-.14)/.16))
      }
      // Put the supporting foot beside the ball as a carry becomes a kick.
      if(s===-side&&event?.type==='strike'&&event.t<0){
        const plant=dribble*ease((4-speed)/1.25)*kick*ease((-event.t-.12)/.08)*ease((ballZ-.21)/.17)*ease((.59-ballZ)/.10);
        lateral+=s*plant*Math.max(0,gap+Math.min(.025,outside)-.097-s*lateral)
      }
    }
    const brace=s===-side&&support>.81&&abs(event.t*speed)<.29;
    const turning=pivot>.35&&pivotLift<.01;
    const down=brace||turning||f<stance&&moving>.48&&kick<.08;
    const anchor=brace?'brace':turning?'pivot'+Math.round(pivotStep):Math.floor(step);
    // Give the opposite leg room to step into the plant, then unload
    // with normal ground friction once the strike is over.
    const approach=s===side ? kick : (!brace&&event?.t<0 ? .82*support : 0);
    [lateral,z,lift,roll]=planted(row,leg,anchor,down,
      lateral,z,lift,roll,speed,save?0:dt,approach);
    // On push-off the pivot moves from ankle to forefoot. Rotate about
    // the grounded toe (17 cm ahead, 8.8 cm below the ankle), then release
    // that constraint into the heel recovery, never into a strike.
    if(roll>0){
      const push=(1-ease((f-stance)/((1-stance)*.39)))*moving*(1-kick)*(1-dribble)*(1-takeoff);
      z+=push*(.088*sin(roll)+.17*(1-cos(roll)))
    }
    // Keep the toe box and heel from passing through the grass during roll-off.
    lift=Math.max(lift,Math.max(roll*.18,-roll*.057)-.009);
    const spread=Math.atan2(lateral,hipY-.088-lift);
    const dy=(hipY-.088-lift)/cos(spread);
    const length=hypot(dy,z);
    // Soften the IK singularity at full extension. A fully straight leg
    // otherwise changes its knee angle abruptly in a single frame.
    const slack=.876-length,fold=approachFold*ease(lift/.06);
    const edge=.04+.06*fold,softness=.034+.047*fold;
    const reserve=slack<edge?edge+softness*Math.expm1((slack-edge)/softness):slack;
    const flex=2*Math.acos(clamp(mix(length,.876-reserve,moving*(1-impact)*(1-takeoff))/.876));
    const rx=-atan2(z,dy)-.5*flex;
    const near=s*diveSide<0;
    thigh.rotation.set(mix(rx,near?-.37:-.68,takeoff),0,mix(spread,s*(near ? .08 : .36-.275*land),takeoff),'ZXY');
    shin.rotation.x=mix(flex,near ? .47 : .84,takeoff);
    // Keep the boot facing the way it landed as the pelvis rotates over it.
    // Open the inside of the receiving foot to cushion a ground pass.
    const hold=leg.trace?clamp(wrap(leg.trace.yaw-yaw-p.hip.rotation.y),-.38,.38)*ease(leg.trace.release):0;
    const instep=event?.type==='cushion'&&s===side?.31*impact:0;
    // Undo shin pitch and leg spread before yaw, so a turned foot
    // does not tilt sideways into the grass.
    foot.rotation.set(mix(roll-rx-flex,.32,takeoff),s*(.085+.22*impact+instep)+hold,-spread,'XZY')
  }
  return yaw
}
// Use real pitch metres for the TV tripod and a separate aim point. Lead a pass
// towards the receiver without carrying the whole camera down the touchline.
function cameraFrame(previous,dt,mode,spec,focus,next,group,small,zoom,tracked){
  const length=spec.blank?spec.m:spec.len,width=spec.blank?spec.m*68/105:spec.wid;
  const scale=clamp(length/105,.19,1),height=Math.sqrt(scale);
  const wide=mode==='wide',low=mode==='low',goal=mode==='goal',close=mode==='close';
  const direct=low||goal||close||tracked;
  const side=previous?.side??(focus.x<0?-1:1);
  const lead=direct?0:clamp(1/zoom)*.23;
  const dx=next?next.x-focus.x:0,dz=next?next.z-focus.z:0;
  const weight=direct?0:small?.17:.37;
  let x=mix(focus.x,group.x,weight)+clamp(dx*lead,-7*scale,7*scale);
  let z=mix(focus.z,group.z,weight)+clamp(dz*lead,-5*scale,5*scale);
  const fy=focus.y??.11;
  let y=tracked?fy:(direct?.91:.46)+Math.max(0,fy-1)*clamp(.38+(zoom-1)*.24,.38,.98);
  let eyeX=3*Math.tanh(focus.x/10),eyeY=18.75*height,eyeZ=width/2+55*height;
  let span;
  if(wide){
    const frame=tracked?1:clamp((zoom-1)*1.45);
    x=focus.x*frame;z=focus.z*frame;
    eyeX=x;eyeY=74*scale;eyeZ=z+29*scale;
    span=41*scale
  }else if(low){
    eyeX=x*.69-3;eyeY=4.25;eyeZ=Math.max(width/2+1,z+16);
    span=3.85
  }else if(goal){
    eyeX=side*(length/2+3.9);eyeY=4.7;eyeZ=4.9;
    if(!tracked)x=side*Math.min(x*side,length/2-3.9);
    span=5
  }else if(close){
    eyeX=x*.53;eyeY=8*height;eyeZ=width/2+17.2*height;
    span=5.65-1.4*clamp((abs(x)/scale-20)/23)
  }else{
    // Keep the lines between units and some open grass visible on both flanks.
    if(!small&&!tracked)z*=.39;
    // Keep the goal and the next supporting line together, without zooming
    // in and out on each change of possession.
    const atBox=ease((abs(x)/scale-21)/17);
    if(!small&&!tracked){x=mix(x,Math.sign(x)*39*scale,.23*atBox);z*=.72}
    span=(small?10.3:12.85-.95*atBox)*height+clamp(hypot(dx,dz)*.022,0,1.3)+clamp(focus.z*.041,-.65,1.2)
  }
  const lock=clamp((zoom-1)*.94);
  if(!wide&&!tracked){
    x=mix(x,focus.x,lock);z=mix(z,focus.z,lock);
    y=mix(y,Math.max(.87,fy),lock)
  }
  const distance=hypot(eyeX-x,eyeY-y,eyeZ-z);
  const fov=clamp(360/PI*atan2(span,distance),5,74);
  const a=previous||{x,y,z,eyeX,eyeY,eyeZ,fov,side};
  // Analytic critically damped pan: velocity persists across passes, but a
  // camera cut starts from a fresh rig. Same result at 30/60 Hz for a fixed aim.
  if(mode==='tv'&&!tracked){
    function glide(k,to,rate){
      const v='v'+k,d=a[k]-to,start=a[v]||0,h=start+rate*d,t=Math.exp(-rate*dt);
      a[k]=to+(d+h*dt)*t;
      a[v]=(start-rate*h*dt)*t
    }
    glide('x',x,7.9);glide('z',z,6.7);glide('y',y,6.4);
    glide('eyeX',eyeX,4);glide('eyeZ',eyeZ,4);glide('fov',fov,3.7);
    return a
  }
  const pan=1-Math.exp(-dt*(direct?9:3.55)),lens=1-Math.exp(-dt*2.55);
  a.x=mix(a.x,x,pan);a.z=mix(a.z,z,pan);a.y=mix(a.y,y,pan);
  a.eyeX=mix(a.eyeX,eyeX,pan);a.eyeZ=mix(a.eyeZ,eyeZ,pan);a.fov=mix(a.fov,fov,lens);
  return a
}
return {carrySample,seed,plan,at,action,place,ballPath,altitude,carryBall,contactEvent,follow,cameraFrame,stepLength}
});
