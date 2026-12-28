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
  const joined=prev&&prev.b===a&&a!==b&&!curves?.sceneCut;
  const series=joined?prev.series:{},startTime=joined?prev.startTime+prev.duration:0;
  for(const p of a.players){
    const q=end.get(p.id)||p,prior=joined&&prev.paths.get(p.id);
    const start=prior?(prior.start+(prior.gait?.cycles[N]||0)):0;
    const distance=hypot(q.x-p.x,q.y-p.y)/units;
    const walks=a!==b&&distance>=(routes?.has(p.id)?.045:.4);
    const path=routes?.get(p.id);
    const track=walks?gait(p,q,curves?.[p.id],duration,units,curve,path):null;
    paths.set(p.id,{start,gait:track,path})
  }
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
    const track=paths.get(sender.id);
    const endPlayer=end.get(sender.id)||sender;
    const fromBall=u=>{
      const p=track.path?track.path(u):curve(sender.x,sender.y,endPlayer.x,endPlayer.y,curves?.[sender.id],u);
      return {x:(a.ball.x-p.x)/units,z:(a.ball.y-p.y)/units}
    };
    const dx=b.ball.x-a.ball.x,dz=b.ball.y-a.ball.y;
    track.strike={angle:atan2(dx,dz),foot:sender.foot,fromBall,short:hypot(dx,dz)<4*units};
  }
  // Bind only reachable ground receptions. A coach's destination stays fixed.
  if(b.ball&&!(curves?.ball?.air>0)&&carry==null)for(const p of b.players){
    const track=paths.get(p.id);
    if(!track||p.coach||!(p.id===pass?.receiver||acts[p.id]==='recv'))continue;
    const x=(b.ball.x-p.x)/units,z=(b.ball.y-p.y)/units;
    if(hypot(x,z)<.88)track.trap={x,z}
  }
  let height=0;
  if(b.ball)for(const p of b.players){
    const move=acts[p.id]||(p.id===pass?.receiver&&pass.air?'headin':null);
    if(!move||hypot(b.ball.x-p.x,b.ball.y-p.y)>3*units)continue;
    const h=clamp(Number(p.motionBody?.height)||178,140,215)/100;
    if(move==='chest')height=.748*h-.11;
    if(move==='headin')height=.944*h-.11
  }
  return {a,b,paths,duration,pass,curves,carry,height,h0:joined?prev.height:0,series,startTime}
}
// Altitude above a grounded ball. Keep the actual contact point at the seam
// and let the ball fall from the chest in the following transition.
function altitude(plan,u,level){
  const {h0,height:h1}=plan;
  if(!level)return Math.max(0,h0*(1-u*u)+h1*u*(2-u));
  const peak=Math.max(h0,h1,level*1.45);
  const rise=Math.sqrt(peak-h0),fall=Math.sqrt(peak-h1);
  return Math.max(0,peak-(rise*(1-u)-fall*u)**2)
}
function carryBall(row,u,point){
  if(!row?.touch)return;
  const {x,z}=row.root.position,{phase,speed,dir}=row.touch;
  // The instep nudges the ball between strides, then catches up to it.
  const beat=(phase+.06)*2,t=beat%1;
  // Touch alternating boots. A smooth envelope prevents a velocity kink when
  // the toe comes through, also on slow close control.
  const side=-.136*cos(beat*PI),forward=.471+(.024+.038*speed)*sin(PI*t)**2;
  const w=ease(u/.28)*ease((1-u)/.28)*ease((1.55-hypot(point.x-x,point.z-z))/.58);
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
  if(plan.carry===id)return null;
  const strike=plan.paths.get(id)?.strike,at=(u-contact)*plan.duration+after;
  if(strike&&at>-.37&&at<.37&&event?.type!=='cushion'){
    const side=(pose?.foot||foot||strike.foot)==='L'?-1:1;
    // A short outside-foot change of direction is reached with the foot,
    // without twisting the whole torso into the outgoing trajectory.
    const aim=strike.fromBall(contact),r=hypot(aim.x,aim.z);
    const offset=r<.08?0:wrap(atan2(aim.x,aim.z)-side*.21-strike.angle);
    const turn=strike.short?.94:.52;
    const target=r<.89?strike.fromBall(u):null;
    return {type:'strike',angle:strike.angle+offset*turn*(1-ease(at/.25)),t:at,side,target,short:strike.short}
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
// Keep an ankle still in pitch coordinates from touchdown through toe-off.
// Cancel the lock on cuts, airborne poses, jumps, and unreachable steps.
function planted(row,leg,step,stance,x,z,lift,speed,dt){
  const pos=row.root?.position;
  if(!pos||!dt){leg.anchor=leg.trace=null;return [x,z]}
  const {hip,width}=row.actor,ha=hip.rotation.y,a=row.yaw+ha;
  const hx=hip.position.x*width,ox=pos.x+hx*cos(row.yaw),oz=pos.z-hx*sin(row.yaw);
  const c=cos(a),s=sin(a),dx=width*(x+.097*leg.s),dz=width*z;
  const last=leg.anchor,prev=leg.trace;
  let wx=ox+dx*c+dz*s,wz=oz-dx*s+dz*c;
  if(!stance)leg.anchor=null;
  else if(last?.step===step){
    const relX=last.x-ox,relZ=last.z-oz;
    const ax=(relX*c-relZ*s)/width-.097*leg.s,az=(relX*s+relZ*c)/width;
    const blend=ease((.52-hypot(ax,az))/.13)*ease((.47-hypot(ax-x,az-z))/.16);
    wx=mix(wx,last.x,blend);wz=mix(wz,last.z,blend)
  }
  // Unweight the planted foot progressively. Keep the solver within reach,
  // releasing immediately on a cut or when the kicking leg takes over.
  if(prev){
    const distance=hypot(wx-prev.x,wz-prev.z);
    const cap=(.64+.38*speed+13*ease(lift/.125))*dt;
    if(distance>cap&&distance<.74){
      const t=(1-cap/distance)*ease((.63-hypot(prev.x-ox,prev.z-oz))/.18);
      wx=mix(wx,prev.x,t);wz=mix(wz,prev.z,t)
    }
  }
  leg.trace={x:wx,z:wz};
  if(stance&&last?.step!==step)leg.anchor={step,x:wx,z:wz};
  return [((wx-ox)*c-(wz-oz)*s)/width-.097*leg.s,((wx-ox)*s+(wz-oz)*c)/width]
}
function place(row,params){
  const {actor:p,keeper,offset}=row;
  const {mv,track,u,clock,dt,bearing,range,opponent,event}=params;
  const gait=track?.gait;
  const targetSpeed=gait?at(gait.speed,u)*(1-ease((params.after||0)/.22)):(params.pace||0);
  // Damp pose amplitude, never the authored distance or stride integral.
  const speed=row.pace=mix(row.pace??targetSpeed,targetSpeed,1-Math.exp(-dt*23));
  const phase=offset+((track?.start||0)+(gait?at(gait.cycles,u):0))*1.8/p.meters;
  const dir=mv?.total?params.dir:bearing;
  const guard=opponent&&!keeper?ease((11-range)/8)*(1-ease((speed-2)/2.35)):0;
  const effort=ease(speed/7),moving=ease(speed/1.25);
  const dribble=params.carry?moving:0;
  row.touch=params.carry?{phase,speed,dir}:null;
  const pace=clamp((speed-1.2)/6);
  const run=ease((speed-.9)/3.25);
  // Slow retreat steps are open to the ball. At speed lead with the hips,
  // splitting the residual gaze between chest, neck and eyes.
  const weight=keeper ? .025 : mix(opponent?.18:.53,.98,run);
  // A defender retreats half open, a runner turns into the sprint.
  let facing=turnTo(bearing,dir,weight*moving),impact=0,footZ=0,loading=0,toe=0,kick=0,support=0,side=1;
  facing=turnTo(facing,bearing,guard*.64);
  facing=turnTo(facing,dir,.86*dribble);
  const save=event?.type==='dive'?event:null;
  const chest=event?.type==='chest'?pulse(event.t,.165):0;
  if(event?.type==='chest')facing=turnTo(facing,event.angle,pulse(event.t,.22));
  else if(event&&!save){
    const {t}=event;
    side=event.side;
    impact=pulse(t,.195);
    kick=ease((t+.37)/.16)*ease((.37-t)/.19);
    support=ease((t+.23)/.12)*ease((.2-t)/.15);
    [footZ,loading,toe]=swing(event.type==='strike'?strike:cushion,t);
    const opening=event.type==='cushion'?clamp(wrap(dir-event.angle)*.38,-.7,.7)*moving:0;
    facing=turnTo(facing,event.angle+opening,kick)
  }
  if(save)facing=save.angle;
  const origin=row.yaw??facing;
  const requested=clamp(wrap(facing-origin)*8,-4.6,4.6);
  const velocity=mix(row.turnRate??requested,requested,1-Math.exp(-dt*19));
  row.turnRate=velocity;
  let yaw=origin+velocity*dt;
  if(save)yaw=turnTo(yaw,facing,ease(save.t*2));
  else if(event)yaw=turnTo(yaw,facing,(1-Math.exp(-dt*11))*pulse(event.t,.165));
  yaw=origin+clamp(wrap(yaw-origin),-dt*9.3,dt*9.3);
  row.yaw=yaw;
  const look=clamp(wrap(bearing-yaw),-1.44,1.44);
  const turn=clamp(velocity,-2.8,2.8);
  const walk=cos(dir-yaw),across=sin(dir-yaw)*moving;
  const prep=save ? 1 : keeper ? .4+.6*ease((24-range)/20) : .94*guard+.28*dribble;
  const diveSide=save?-save.side:1;
  const recovery=save?1-ease((save.t-1.55)/1.1):1;
  const takeoff=save?ease((save.t-.02)/.84)*recovery:0,land=save?ease((save.t-.79)/.49):0;
  const reach=save?.reach??1;
  const gaze=clamp(atan2((params.ballHeight||0)-p.meters*.87,Math.max(.4,range)),0,.68);
  const dive=takeoff*(save?.high?1.28:1.39)+land*recovery*(save?.high ? .22 : .11);
  const surging=gait?clamp((at(gait.speed,u+.08)-at(gait.speed,u-.08))*.105,-.09,.16):0;
  const brake=clamp(-surging*11);
  const cut=clamp(turn*.14,-.37,.37)*moving*(.4+.6*pace)*(1-impact);
  const stride=stepLength(speed,p.meters*100),stance=clamp(.67/stride,.151,.52);
  const rock=cos(TAU*(phase-stance*.48));
  const shoulders=cos(TAU*(phase+.052-stance*.15));
  const energy=moving*(.42+.58*effort)*(1-.68*impact)*(1-takeoff);
  const bob=(.015+.035*effort)*moving*(1-impact)*(.5-.5*cos(2*TAU*(phase-stance*.45)));
  const breath=clock==null?0:sin(clock*3+offset*TAU);
  // Load the shoulder before the strike and let it travel back over the plant leg
  // after release. A short touch needs a much smaller counter-movement.
  const strikeWeight=event?.type==='strike'?kick*(event.short?.26:1):0;
  const draw=event?strikeWeight*pulse(event.t+.148,.115):0;
  const through=event?strikeWeight*pulse(event.t-.132,.119):0;
  const set=prep*(1-takeoff);
  const balanceFoot=(1-moving)*(1-impact)*(1-takeoff)*sin(offset*TAU);
  let hipY=.929-.071*moving-.043*impact+bob-.059*prep+.004*breath-.036*brake-.049*abs(cut)-.047*set-.026*draw;
  if(save)hipY=mix(hipY,.76+(save.high ? .6 : .11)*pulse(save.t-.72,.23)-.54*land,takeoff);
  const tilt=mix(.072+.218*effort+.11*impact+.213*prep+surging-.362*chest-.135*draw+.152*through,.079,takeoff);
  p.body.position.set(0,-p.sole*p.body.scale.y,0);p.body.rotation.set(0,0,0);
  // Extend from the plant foot towards the shot while keeping the board anchor fixed.
  const extension=save ? save.side*reach*.74*takeoff : 0;
  // Shift the pelvis over the planted leg, then into the new running line.
  const shift=save?0:-.033*rock*moving-.056*support*side+.055*cut+.011*breath*(1-moving)+.025*balanceFoot;
  p.hip.position.set(shift*(1-takeoff)+extension,hipY,0);
  p.hip.rotation.set(0,.136*shoulders*energy*walk-.144*side*impact,diveSide*dive);
  const wind=side*(.277*draw-.385*through);
  p.torso.rotation.set(tilt,-.315*shoulders*energy*walk+.21*look+.31*impact*side+wind+.092*balanceFoot,
    -cut+.049*rock*energy-.16*support*side-.113*draw*side+.04*balanceFoot);
  const glance=clock==null||keeper||event?0:.34*sin(1.9*clock+offset*TAU)**9*ease((range-5)/9)*(1-effort);
  p.head.rotation.set(-gaze*(1-takeoff)-.75*tilt+.22*ease((7-range)/6)+.14*dribble+.202*impact-.28*chest,mix(.61*look-.62*wind+.155*energy*shoulders+.057*breath+glance,-.22*diveSide,takeoff),.46*cut-.39*diveSide*takeoff);
  for(const {s,upper,fore} of p.arms){
    // Same-side arm travels backwards while the thigh swings forward.
    const pump=-s*(.34+.69*effort)*shoulders*moving*walk*(1-impact);
    const out=.139+.058*effort+.07*abs(rock)+.145*abs(across)+.235*prep+.76*chest+
      impact*(s===-side ? .91 : .37)+(s===-side?.3*draw:.31*through)+.065*s*balanceFoot;
    const balance=clamp(-s*cut)*.83+.13*brake;
    const drive=.135+.28*energy+pump-.31*prep-.4*impact*(s===side?-.28:1)+.046*s*breath+
      (s===-side?.38*draw-.65*through:-.16*draw+.21*through)+.105*s*balanceFoot;
    const lowArm=s*diveSide<0;
    const extend=lowArm?3.28+.07*land:2.74+.29*land;
    upper.rotation.set(mix(drive,lowArm?.35:.57,takeoff),-.085*s+turn*.055,s*mix(out+balance,extend,takeoff));
    const elbow=clamp(.38+1.04*energy+.4*impact+.48*prep-.23*pump,.33,1.75);
    fore.rotation.set(mix(-elbow,-.24-.48*land,takeoff),-s*(.15+.27*energy),-s*(.034+.21*energy))
  }
  for(const leg of p.legs){
    const {s,thigh,shin,foot}=leg;
    const f=(phase+(s>0 ? .5 : 0))%1,r=clamp((f-stance)/(1-stance));
    // Match the available leg reach before solving the planted ankle.
    const strideHalf=Math.min(stance*stride*.5/p.width,Math.sqrt(Math.max(.032,.872**2-(hipY-.088)**2)));
    const forward=(f<stance?1-2*f/stance:2*ease(r)-1)*strideHalf*moving;
    let z=forward*walk;
    const shuffle=abs(across);
    let lift=(.086+.346*effort)*sin(PI*r)**1.6*(1+.52*cos(PI*r))*moving*(1-.47*shuffle);
    let roll=(.27+effort*.81)*sin(2*PI*r)*moving*(1-.72*shuffle);
    // The trailing boot draws in under the hips without crossing the lead foot.
    let lateral=s*Math.max(-.048,.044+.077*prep-.042*run+across*forward*.85*s);
    z-=.039*shuffle*s;
    // Stagger the feet when waiting on a cross or jockeying. The hips follow
    // the loaded side rather than mirroring a symmetric mannequin stance.
    z+=s*balanceFoot*(.062+.047*set);
    lateral+=s*(.036*set+.043*chest);
    if(dribble){
      const tap=dribble*pulse(f-.94,.067);
      lift=mix(lift,.057,tap);roll=mix(roll,-.12,tap);z=mix(z,.32,tap);
      lateral=mix(lateral,.032*s,tap)
    }
    if(event&&!save&&event.type!=='chest'){
      if(s===side){
        const tap=event.short;
        z=mix(z,tap?.17+.52*footZ:footZ,kick);
        lift=mix(lift,tap?.015+.46*loading:loading,kick);
        roll=mix(roll,tap?.47*toe:toe,kick);lateral=mix(lateral,.054*s,kick);
        if(event.target){
          const a=yaw+p.hip.rotation.y,dx=event.target.x/p.width,dz=event.target.z/p.width;
          const acrossHip=dx*cos(a)-dz*sin(a)-p.hip.position.x*cos(p.hip.rotation.y);
          const alongHip=dx*sin(a)+dz*cos(a)-p.hip.position.x*sin(p.hip.rotation.y);
          const k=pulse(event.t,.084)*ease((.97-hypot(dx,dz))/.22);
          const xAim=clamp(acrossHip-side*.112,-.38,.38);
          // Keep room for the instep, shoe and the 11 cm ball radius.
          const zAim=clamp(alongHip-.244,-.33,.45);
          z=mix(z,zAim,k);lateral=mix(lateral,xAim,k);
          lift=Math.max(lift,(hipY-.088)-Math.sqrt(Math.max(.05,.87**2-z*z-lateral*lateral)))
        }
      }
      else{z=mix(z,clamp(-event.t*speed,-.34,.29),support);lift*=1-support;lateral=mix(lateral,.095*s,support)}
    }
    [lateral,z]=planted(row,leg,Math.floor(phase+(s>0 ? .5 : 0)),f<stance&&moving>.75&&kick<.02&&!save,lateral,z,lift,speed,save||kick>.02?0:dt);
    // Keep the toe box and heel from passing through the grass during roll-off.
    lift=Math.max(lift,Math.max(roll*.18,-roll*.057)-.009);
    const spread=Math.atan2(lateral,hipY-.088-lift);
    const dy=(hipY-.088-lift)/cos(spread);
    const flex=2*Math.acos(clamp(hypot(dy,z)/.876));
    const rx=-atan2(z,dy)-.5*flex;
    const near=s*diveSide<0;
    thigh.rotation.set(mix(rx,near?-.37:-.68,takeoff),0,mix(spread,s*(near ? .08 : .36-.275*land),takeoff),'ZXY');
    shin.rotation.x=mix(flex,near ? .47 : .84,takeoff);
    foot.rotation.set(mix(roll-rx-flex,.32,takeoff),s*(.085+.22*impact),-spread)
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
return {seed,plan,at,action,place,altitude,carryBall,contactEvent,follow,cameraFrame,stepLength}
});
