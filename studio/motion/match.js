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
const pulse=(x,width)=>Math.exp(-((x/width)**2));
const stepLength=(speed,height)=>(1.21+.36*speed+.105*Math.min(1.8,speed))*height/180;
function seed(id){
  let n=31;
  for(const ch of String(id))n=(Math.imul(n,31)+ch.charCodeAt(0))>>>0;
  return ((Math.imul(n,2654435761)>>>0)/4294967296)
}
// Sample the board's actual path including its bend. Accumulate cycles instead of
// dividing total distance by the current stride, which slips when speed changes.
function gait(a,b,bend,duration,units,curve,path){
  const cycles=[0],speed=[0];
  let x=a.x,y=a.y;
  for(let i=1;i<=N;i++){
    const u=i/N,p=path?path(u):curve(a.x,a.y,b.x,b.y,bend,u);
    const ds=hypot(p.x-x,p.y-y)/units;
    // The board uses quadratic ease-in/out for displacement. The speed control
    // retimes the whole motion without changing the contact foot.
    const mid=(i-.5)/N,rate=path?1:2*Math.sqrt(2*Math.min(mid,1-mid));
    speed[i]=clamp(ds*N*rate/duration,0,9);
    cycles[i]=cycles[i-1]+ds/stepLength(speed[i],180);
    x=p.x;y=p.y
  }
  if(path)speed[0]=speed[1];else speed[N]=0;
  return {cycles,speed}
}
function at(values,u){
  const t=clamp(u)*N,i=Math.min(N-1,Math.floor(t));
  return mix(values[i],values[i+1],t-i)
}
function plan(prev,a,b,curves,duration,units,curve,pass,routes){
  const end=new Map(b.players.map(p=>[p.id,p])),paths=new Map();
  const joined=prev&&prev.b===a&&a!==b;
  for(const p of a.players){
    const q=end.get(p.id)||p,prior=joined&&prev.paths.get(p.id);
    const start=prior?(prior.start+(prior.gait?.cycles[N]||0)):0;
    const walks=a!==b&&hypot(q.x-p.x,q.y-p.y)>=.4*units;
    const path=routes?.get(p.id);
    const track=walks?gait(p,q,curves?.[p.id],duration,units,curve,path):null;
    paths.set(p.id,{start,gait:track,path})
  }
  return {a,b,paths,duration,pass,curves}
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
function place(row,params){
  const {actor:p,keeper,offset}=row;
  const {mv,track,u,clock,dt,bearing,range,opponent,event}=params;
  const gait=track?.gait;
  const speed=gait?at(gait.speed,u)*(1-ease((params.after||0)/.22)):0;
  const phase=offset+((track?.start||0)+(gait?at(gait.cycles,u):0))*1.8/p.meters;
  const dir=mv?.total?params.dir:bearing;
  const effort=ease(speed/7),moving=ease(speed/1.25);
  const pace=clamp((speed-1.2)/6);
  const run=ease((speed-1)/4.1);
  const weight=keeper ? .025 : (opponent ? .1+.57*run : .38+.25*run)+.29*pace;
  // A defender retreats half open, a runner turns into the sprint.
  let facing=turnTo(bearing,dir,weight*moving),impact=0,footZ=0,loading=0,toe=0,kick=0,support=0,side=1;
  const save=event?.type==='dive'?event:null;
  if(event&&!save){
    const {t}=event;
    side=event.side;
    impact=pulse(t,.195);
    kick=ease((t+.37)/.16)*ease((.37-t)/.19);
    support=ease((t+.23)/.12)*ease((.2-t)/.15);
    [footZ,loading,toe]=swing(event.type==='strike'?strike:cushion,t);
    facing=turnTo(facing,event.angle,kick)
  }
  if(save)facing=save.angle;
  const origin=row.yaw??facing;
  const velocity=clamp(wrap(facing-origin)*8,-4.6,4.6);
  let yaw=origin+velocity*dt;
  if(save)yaw=turnTo(yaw,facing,ease(save.t*2));
  else if(event)yaw=turnTo(yaw,facing,pulse(event.t,.145));
  row.yaw=yaw;
  const look=clamp(wrap(bearing-yaw),-1.44,1.44);
  const turn=clamp(velocity,-2.8,2.8);
  const walk=cos(dir-yaw),across=sin(dir-yaw)*moving;
  const prep=save ? 1 : keeper ? .4+.6*ease((24-range)/20) : 0;
  const diveSide=save?-save.side:1;
  const takeoff=save?ease((save.t-.10)/.79):0,land=save?ease((save.t-.71)/.53):0;
  const reach=save?.reach??1;
  const dive=takeoff*(save?.high?1.24:1.50)+land*(save?.high ? .24 : .02);
  const surging=gait?clamp((at(gait.speed,u+.06)-at(gait.speed,u-.06))*.056,-.08,.12):0;
  const stride=stepLength(speed,p.meters*100),stance=clamp(.72/stride,.185,.52);
  const wave=sin(phase*TAU),rock=cos(TAU*(phase-stance*.48));
  const energy=moving*(.22+.78*effort)*(1-.68*impact)*(1-takeoff);
  const bob=(.015+.035*effort)*moving*(1-impact)*(.5-.5*cos(2*TAU*(phase-stance*.45)));
  const breath=clock==null?0:sin(clock*3+offset*TAU);
  let hipY=.925-.068*moving-.049*impact+bob-.053*prep+.003*breath;
  if(save)hipY=mix(hipY,.82+(save.high ? .56 : .18)*pulse(save.t-.8,.2)-.604*land,takeoff);
  const tilt=.068+.165*effort+.12*impact+.14*prep+surging;
  p.body.position.set(0,-p.sole*p.body.scale.y,0);p.body.rotation.set(0,0,0);
  // Extend from the plant foot towards the shot while keeping the board anchor fixed.
  const extension=save ? save.side*reach*.54*takeoff : 0;
  p.hip.position.set(.029*rock*moving*(1-takeoff)+extension,hipY,0);
  p.hip.rotation.set(0,-.092*wave*energy*walk-.11*side*impact,diveSide*dive);
  p.torso.rotation.set(tilt,.278*wave*energy*walk+.22*look+.22*impact*side,-turn*(.025+.054*effort)-.05*rock*energy+.12*impact*side);
  p.head.rotation.set(-.75*tilt+.23*ease((7-range)/6),.57*look-.165*energy*wave+.08*breath,.05*turn);
  for(const {s,upper,fore} of p.arms){
    const pump=s*(.30+.55*effort)*cos(TAU*(phase+.015))*moving*walk*(1-impact);
    const out=.155+.055*effort+.088*abs(rock)+.13*abs(across)+.11*prep+impact*(s===-side ? .93 : .40);
    upper.rotation.set(mix(.17+pump-.34*prep-.15*impact,-.36,takeoff),.08*s+turn*.04,s*mix(out,s*diveSide<0?3.36:2.48,takeoff));
    fore.rotation.set(mix(-.26-1.06*energy-.51*impact-.53*prep,-.32,takeoff),-.13*s,-s*.06)
  }
  for(const {s,thigh,shin,foot} of p.legs){
    const f=(phase+(s>0 ? .5 : 0))%1,r=clamp((f-stance)/(1-stance));
    const strideHalf=stance*stride*.5/p.width;
    const forward=(f<stance?1-2*f/stance:2*ease(r)-1)*strideHalf*moving;
    let z=forward*walk;
    let lift=(.105+.34*effort)*sin(PI*r)**1.45*(1+.36*cos(PI*r))*moving;
    let roll=(.37+effort*.78)*sin(2*PI*r)*moving;
    let lateral=s*(.045+.078*prep)+across*forward*.67;
    if(event&&!save){
      if(s===side){z=mix(z,footZ,kick);lift=mix(lift,loading,kick);roll=mix(roll,toe,kick);lateral=mix(lateral,.054*s,kick)}
      else{z=mix(z,clamp(-event.t*speed,-.34,.29),support);lift*=1-support;lateral=mix(lateral,.095*s,support)}
    }
    const spread=Math.asin(clamp(lateral/.89,-.54,.54));
    const dy=(hipY-.088-lift)/cos(spread);
    const flex=2*Math.acos(clamp(hypot(dy,z)/.876));
    const rx=-atan2(z,dy)-.5*flex;
    const near=s*diveSide<0;
    thigh.rotation.set(mix(rx,near?-.69:-.08,takeoff),0,mix(spread,s*(near ? .18 : .21),takeoff),'ZXY');
    shin.rotation.x=mix(flex,near ? .68 : .19,takeoff);
    foot.rotation.set(mix(roll-rx-flex,.32,takeoff),s*(.085+.22*impact),-spread)
  }
  return yaw
}
return {seed,plan,at,action,place}
});
