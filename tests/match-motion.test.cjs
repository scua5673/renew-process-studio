const test=require('node:test');
const assert=require('node:assert/strict');
const {plan,at,seed,action,place,contactEvent,ballPath,altitude,carryBall,follow,cameraFrame,stepLength}=require('../studio/motion/match.js');

const curve=(x,y,tx,ty,bend,u)=>({
  x:x+(tx-x)*u+4*u*(1-u)*(bend?.mx||0),
  y:y+(ty-y)*u+4*u*(1-u)*(bend?.my||0)
});
const snap=x=>Object.freeze({players:[Object.freeze({id:18,x,y:200,team:'blue'})]});
const step=(a,b,prev=null,dur=3,curves={})=>plan(prev,a,b,curves,dur,10,curve,null);
function rig(meters=1.8){
  const vector=()=>({set(x,y,z){Object.assign(this,{x,y,z})}});
  const joint=()=>({position:vector(),rotation:vector(),scale:{y:meters/1.8}});
  return {offset:seed(18),actor:{meters,width:1,sole:0,body:joint(),hip:joint(),torso:joint(),head:joint(),
    arms:[-1,1].map(s=>({s,upper:joint(),fore:joint()})),
    legs:[-1,1].map(s=>({s,thigh:joint(),shin:joint(),foot:joint()}))}}
}
const pose={mv:{total:10},dt:.04,bearing:0,dir:0,range:11,u:.35,clock:5};

test('the two-step cycle follows running speed, with a continuous walk and height scaling',()=>{
  const rate=v=>2*v/stepLength(v,180);
  assert.equal(rate(0),0);
  assert.ok(rate(3)>2.7&&rate(3)<2.85);
  assert.ok(rate(7)>3.4&&rate(7)<3.55);
  for(let i=1;i<=900;i++){
    const v=i/100;
    assert.ok(Math.abs(rate(v)-rate(v-.01))<.03);
    assert.ok(Math.abs(stepLength(v,198)-1.1*stepLength(v,180))<1e-9);
    assert.ok(stepLength(v,180)>0);
  }
});

test('a free run into a dribble keeps the original touch times and crosses the seam on the same foot',()=>{
  const a={...snap(0),ball:{x:190,y:200}},b={...snap(90),ball:{x:94,y:200}},
    c={...snap(150),ball:{x:154,y:200}},saved=JSON.stringify([a,b,c]);
  const path=(from,dx)=>new Map([[18,u=>({x:from+u*dx,y:200})]]);
  const out=path(90,60);
  for(const preview of [null,{curves:{},snap:c,duration:1,routes:out}]){
    const run=plan(null,a,b,{},3,10,curve,null,path(0,90),preview);
    const roll=plan(run,b,c,{},1,10,curve,null,out);
    const before=run.paths.get(18),track=roll.paths.get(18);
    assert.equal(run.carry,null);
    assert.equal(roll.carry,18);
    assert.ok(Math.abs(at(before.gait.cycles,1)-9/stepLength(3,180))<1e-9);
    for(const h of [1.59,1.8,1.97]){
      const runner=rig(h);
      place(runner,{...pose,track:before,u:1});
      const yaw=runner.actor.hip.rotation.y;
      // Same instant on the same rig, before the new velocity takes effect.
      place(runner,{...pose,track,u:0,dt:0,carry:true});
      assert.ok(Math.abs(runner.actor.hip.rotation.y-yaw)<1e-9);
      for(const u of [0,.03,.28,.5,.8,1]){
        const row=rig(h),point=Object.freeze({x:.1,z:.6});
        row.root={position:{x:0,z:0}};
        place(row,{...pose,track,u,carry:true,groundBall:point});
        const phase=row.offset+(9/(1.21+.38*3)+6*u/(1.21+.38*6))*1.8/h;
        assert.ok(Math.abs(row.touch.phase-phase)<1e-9);
        assert.equal(row.touch.speed,6);
        assert.deepEqual(point,{x:.1,z:.6});
      }
    }
    assert.equal(plan(run,b,c,{sceneCut:true},1,10,curve,null,out).paths.get(18).start,0);
  }
  assert.equal(JSON.stringify([a,b,c]),saved);
});

test('walk follows actual curve length and joins the next scene by player ID',()=>{
  const a=snap(45),b=snap(150),c=snap(203);
  const p=step(a,b),arc=step(a,b,null,3,{18:{my:64}});
  const paths=arc.paths.get(18),end=at(paths.gait.cycles,1);
  assert.ok(end>at(p.paths.get(18).gait.cycles,1));
  assert.equal(step(b,c,arc).paths.get(18).start,end);
  assert.equal(step(a,b,arc).paths.get(18).start,0);
  assert.equal(step(a,snap(47)).paths.get(18).gait,null);
  assert.deepEqual([a,b,c],[snap(45),snap(150),snap(203)]);
  assert.equal(seed('18'),seed(18));assert.notEqual(seed(18),seed(19))
});
test('stride changes with height and pace, defender tracks the ball on retreat',()=>{
  const a=snap(60),b=snap(160),s=step(a,b,null,6).paths.get(18);
  const fast=step(a,b,null,2).paths.get(18).gait;
  assert.ok(at(fast.speed,.5)>at(s.gait.speed,.5));
  assert.equal(at(fast.speed,1),0);
  const [short,tall]=[1.65,1.94].map(h=>rig(h));
  for(const row of [short,tall])place(row,{...pose,track:s});
  assert.notEqual(short.actor.legs[0].thigh.rotation.x,tall.actor.legs[0].thigh.rotation.x);
  const retreat={...pose,track:s,dir:Math.PI};
  assert.ok(Math.abs(place(rig(),{...retreat,opponent:true}))<Math.abs(place(rig(),retreat)))
});
test('plant and strike mirror on the foot of contact, receiver cushions during hold',()=>{
  const strike=foot=>action({},{yaw:90,kick:.55,recv:null,foot});
  const l=rig(),r=rig();
  place(l,{...pose,event:strike('L')});place(r,{...pose,event:strike('R')});
  assert.equal(l.actor.legs[0].thigh.rotation.x,r.actor.legs[1].thigh.rotation.x);
  assert.notEqual(l.actor.legs[1].thigh.rotation.x,r.actor.legs[1].thigh.rotation.x);
  assert.equal(strike('L').t,0);
  const recv=action({},{yaw:90,recv:1},.1);
  assert.equal(recv.type,'cushion');assert.equal(recv.t,.1);
  assert.equal(action(null,{yaw:90}),null)
});
test('keepers dive on the chosen side, vary height and land during hold',()=>{
  function keeper(side,high,hold=0){
    const row=rig();row.keeper=true;
    const event=action({dx:1,dy:0,side},{yaw:90,dive:{high,t:.8,reach:.85}},hold);
    place(row,{...pose,event});
    return row.actor.hip
  }
  const l=keeper(-1,true),r=keeper(1,true);
  assert.equal(l.rotation.z,-r.rotation.z);
  assert.equal(l.position.x,-r.position.x);
  assert.equal(keeper(0,true).position.x,r.position.x);
  assert.ok(r.position.y>keeper(1,false).position.y);
  assert.ok(keeper(1,true,.5).position.y<.3)
});

test('dribbling keeps the ball near the runner, preserves endpoints and yields to explicit kicks',()=>{
  const a={...snap(45),ball:{x:48,y:200}},b={...snap(115),ball:{x:118,y:200}};
  const before=JSON.stringify([a,b]),p=step(a,b,null,1.5),row=rig();
  assert.equal(p.carry,18);
  assert.equal(contactEvent({},{kick:.5,foot:'R',yaw:90},0,p,18,.1,.11,'R'),null);
  row.root={position:{x:0,z:0}};
  place(row,{...pose,track:p.paths.get(18),carry:true});
  const point={x:.1,z:.05};
  carryBall(row,0,point);carryBall(row,1,point);assert.deepEqual(point,{x:.1,z:.05});
  carryBall(row,.5,point);assert.ok(point.z>.42&&point.z<1&&Math.abs(point.x)<.15);
  assert.equal(step(a,b,null,1.5,{ball:{air:.1}}).carry,null);
  const forced=step(a,b,null,1.5,{acts:{18:'kick'}});
  assert.equal(forced.carry,null);
  const event=contactEvent(null,{},0,forced,18,.21,.11,'L');
  assert.equal(event.type,'strike');assert.equal(event.side,-1);
  assert.ok(Math.abs(event.t-.15)<.000001);
  assert.equal(JSON.stringify([a,b]),before)
});

test('the receiver meets a cross at chest height and the ball drops on the next step',()=>{
  const a={...snap(45),ball:{x:48,y:200}},b={...snap(115),ball:{x:118,y:200}};
  const p=step(a,b,null,2,{ball:{air:2},acts:{18:'chest'}});
  const next=step(b,{...snap(121),ball:{x:124,y:200}},p,.4);
  const h=altitude(p,1,2);
  assert.ok(h>1&&h<1.4);
  assert.ok(Math.abs(altitude(next,0,0)-h)<1e-9);
  assert.ok(altitude(next,.5,0)<h);
  assert.equal(altitude(next,1,0),0);
  assert.ok(Math.abs(altitude(p,0,2))<1e-9)
});

test('a cross leaves on the impact tick, loses speed on the drawn bend and descends to the head',()=>{
  const a=Object.freeze({x:12,y:0}),b=Object.freeze({x:12,y:180});
  const bend=Object.freeze({mx:25,my:0,air:1});
  const flight=ballPath(a,b,bend,10,1.31,curve,.11);
  for(const u of [0,.09,.11])assert.deepEqual(flight.sample(u),a);
  assert.deepEqual(flight.sample(1),b);
  const p={flight,h0:0,height:1.66},v=[];
  let prev=a;
  for(let i=1;i<=60;i++){
    const q=flight.sample(.11+.89*i/60);
    const t=q.y/b.y;
    assert.ok(Math.abs(q.x-a.x-100*t*(1-t))<1e-9);
    v.push(Math.hypot(q.x-prev.x,q.y-prev.y));
    assert.ok(q.y>prev.y);
    prev=q
  }
  assert.ok(v[0]>v.at(-1)*1.15);
  assert.ok(v.slice(1).every((speed,i)=>speed<v[i]+.01));
  const height=t=>altitude(p,t,1),d=.01;
  assert.equal(height(0),0);assert.equal(height(1),1.66);
  assert.ok(height(.6)>2.48&&height(.98)>height(1));
  const acc=(height(.5-d)+height(.5+d)-2*height(.5))/(flight.time*d)**2;
  assert.ok(Math.abs(acc+9.81)<1e-8)
});

test('ball flight honours the loft controls and endpoints for short and long scenes',()=>{
  for(const duration of [.3,1.2,2,10]){
    for(const [h0,height] of [[0,0],[0,1.75],[1.2,0],[1.2,1.75]]){
      const p={duration,h0,height};
      let previous=0;
      for(const level of [1,2,3]){
        assert.equal(altitude(p,0,level),h0);
        assert.equal(altitude(p,1,level),height);
        const mid=altitude(p,.5,level);
        assert.ok(mid>previous);
        previous=mid
      }
    }
  }
  const drop={h0:1.25,height:0,duration:2};
  assert.ok(altitude(drop,.15,0)<.9);
  assert.equal(altitude(drop,.45,0),0);
  assert.equal(altitude(drop,1,0),0)
});

test('ground passes lose pace without overshooting, even on a hold or reversed short route',()=>{
  const a={x:215,y:7},b={x:16,y:7};
  const pass=ballPath(a,b,null,10,1.5,curve);
  assert.ok(pass.sample(.5).x<(a.x+b.x)/2);
  assert.deepEqual(pass.sample(1),b);
  const slow=ballPath(a,{x:214,y:7},{},10,18,curve,.11);
  const still=ballPath(a,a,{air:2},10,1,curve);
  for(let i=0;i<=60;i++){
    const q=slow.sample(i/60);
    assert.ok(q.x<=215&&q.x>=214);
    assert.deepEqual(still.sample(i/60),a)
  }
});

test('each foot delivers a short impulse, then the ball coasts until the next step',()=>{
  const row={root:{position:{x:0,z:0}},touch:{speed:5,dir:0}};
  const point=t=>{
    row.touch.phase=t/2-.06;
    const p={x:0,z:.5,y:.11};
    carryBall(row,.5,p);return p
  };
  for(const t of [0,1]){
    const near=point(t);
    assert.ok(near.x*point(t+1).x<0);
    const forward=[.08,.29,.5,.71,.92].map(f=>point(t+f).z);
    const rates=forward.slice(1).map((z,i)=>z-forward[i]);
    assert.ok(rates.every((r,i)=>!i||r<rates[i-1]));
    assert.ok(near.z<forward[0]&&near.z<forward[4])
  }
  for(const sample of [{x:0,y:1.4,z:.4},{x:2,y:.11,z:.4}]){
    const p={...sample};carryBall(row,.5,p);assert.deepEqual(p,sample)
  }
});

test('keeper lands through a scene boundary and resets on cuts',()=>{
  const a=snap(100),b=snap(120),c=snap(128);
  const first=step(a,b,null,.7),next=step(b,c,first,2);
  const row=rig(),dive=action({dx:1,dy:0},{yaw:90,dive:{high:false,t:.98,reach:.7}});
  follow(row,first,dive,.99);
  const recover=follow(row,next,null,.1);
  assert.equal(recover.type,'dive');
  assert.ok(recover.t>1&&recover.t<1.3);
  assert.equal(follow(row,step(b,c,first,2,{sceneCut:true}),null,.1),null);
  assert.equal(follow(row,next,null,1),null)
});

test('an approaching dribbler cannot trigger the automatic keeper dive before a shot',()=>{
  const a={...snap(45),ball:{x:48,y:200}},b={...snap(115),ball:{x:118,y:200}};
  const dive={yaw:90,dive:{high:false,t:.47,reach:.83}},motion={dx:1,dy:0,side:1};
  const auto=step(a,b,null,1.25);
  assert.equal(contactEvent(motion,dive,0,auto,24,.72,.11,'R'),null);
  const commanded=step(a,b,null,1.25,{acts:{24:'dive_r'}});
  assert.equal(contactEvent(motion,dive,0,commanded,24,.72,.11,'R').type,'dive');
  const shot=step(a,{...b,ball:{x:209,y:180}},null,.65,{acts:{18:'kick'}});
  assert.equal(contactEvent(motion,dive,0,shot,24,.72,.11,'R').type,'dive')
});

test('the arriving foot and opposite arm lead together and the hips face a sprint',()=>{
  const row=rig();row.offset=0;
  const track={start:0,gait:{cycles:Array.from({length:49},(_,i)=>i/48),speed:Array(49).fill(6)}};
  for(const u of [0,.5]){
    const l=u===0?0:1,r=1-l;
    place(row,{...pose,track,u,dt:1/60,opponent:true,bearing:1.15,dir:0});
    assert.ok(Math.abs(row.yaw)<.12);
    const {arms,legs}=row.actor;
    assert.ok(arms[l].upper.rotation.x>arms[r].upper.rotation.x);
    const reach=leg=>-Math.sin(leg.thigh.rotation.x)-Math.sin(leg.thigh.rotation.x+leg.shin.rotation.x);
    assert.ok(reach(legs[l])>reach(legs[r]))
  }
});

test('a supporting ankle stays on the pitch while its pelvis translates',()=>{
  const row=rig();row.offset=0;row.root={position:{x:0,z:0}};
  const track={start:0,gait:{cycles:Array.from({length:49},(_,i)=>i/48),speed:Array(49).fill(4)}};
  let first;
  for(let i=0;i<=10;i++){
    const u=i*.02;
    row.root.position.z=u*2.839;
    place(row,{...pose,track,u,dt:.016,range:15});
    const {hip,legs}=row.actor,{thigh,shin}=legs[0],q=thigh.rotation.x,k=shin.rotation.x;
    const x=-.097+.438*(Math.cos(q)+Math.cos(q+k))*Math.sin(thigh.rotation.z);
    const z=-.438*(Math.sin(q)+Math.sin(q+k)),ha=hip.rotation.y;
    const px=hip.position.x+x*Math.cos(ha)+z*Math.sin(ha);
    const pz=row.root.position.z+z*Math.cos(ha)-x*Math.sin(ha);
    first??=[px,pz];
    assert.ok(Math.hypot(px-first[0],pz-first[1])<.02)
  }
});

test('broadcast pans ahead, eases at the same rate for 30 and 60 fps and holds a goal side',()=>{
  const pitch={len:105,wid:68},a={x:-13,y:.11,z:4},b={x:19,y:.11,z:-3};
  const run=fps=>{
    let view=cameraFrame(null,0,'tv',pitch,a,b,a,false,1,false);
    assert.ok(view.x>a.x&&view.x<0);
    assert.ok(view.eyeY>18&&view.eyeY<20&&view.eyeZ>85);
    for(let i=0;i<fps;i++)view=cameraFrame(view,1/fps,'tv',pitch,b,null,b,false,1,false);
    return view
  };
  const slow=run(30),fast=run(60);
  for(const k of ['x','y','z','eyeX','eyeZ','fov'])assert.ok(Math.abs(slow[k]-fast[k])<1e-8);
  const left=cameraFrame(null,0,'goal',pitch,a,null,a,false,1,false);
  assert.ok(left.eyeX< -pitch.len/2);
  assert.equal(cameraFrame({...left},1,'goal',pitch,b,null,b,false,1,false).eyeX,left.eyeX)
});

test('all cameras centre a selected player even in a grid, near a goal and at high zoom',()=>{
  const target=Object.freeze({x:52,y:.82,z:.2});
  for(const spec of [{len:105,wid:68},{len:65,wid:48},{len:40,wid:20},{blank:true,m:20}]){
    for(const mode of ['tv','close','low','goal','wide']){
      const p={...target,x:(spec.len||spec.m)/2-.5};
      const a=cameraFrame(null,0,mode,spec,p,null,{x:0,z:0},true,4,true);
      assert.deepEqual([a.x,a.y,a.z],[p.x,p.y,p.z]);
      assert.ok(a.eyeY>1.8&&a.fov>0&&a.fov<90)
    }
  }
});

test('a high ball lifts the gaze without moving the feet',()=>{
  const a=rig(),b=rig();
  place(a,{...pose,range:3,ballHeight:.11});
  place(b,{...pose,range:3,ballHeight:4});
  assert.ok(b.actor.head.rotation.x<a.actor.head.rotation.x-.35);
  assert.equal(a.actor.hip.position.y,b.actor.hip.position.y);
  assert.equal(a.actor.legs[0].foot.rotation.x,b.actor.legs[0].foot.rotation.x)
});

test('TV preserves pan velocity at a pass and discards it on an explicit cut',()=>{
  const p={len:105,wid:68},a=Object.freeze({x:-20,y:.11,z:14}),b=Object.freeze({x:17,y:.11,z:-5});
  const aim=(prev,point)=>cameraFrame(prev,1/60,'tv',p,point,null,point,false,1,false);
  const view=aim(null,a),x=view.x,fov=view.fov;
  aim(view,b);
  assert.ok(view.x>x&&view.x-x<.4&&Math.abs(view.fov-fov)<.04);
  const moving=view.x;
  aim(view,a);
  assert.ok(view.x>moving);
  const cut=aim(null,a);
  assert.equal(cut.x,x);
  assert.equal(cut.fov,fov)
});

test('a reachable ground receiver tracks the endpoint, without pulling an aerial or distant target',()=>{
  const a={players:[],ball:{x:0,y:0}};
  const check=(off,air)=>{const b={players:[{id:18,x:100,y:200}],ball:{x:100+off,y:202}};
    const first={...a,players:[{id:18,x:96,y:210}]};
    return step(first,b,null,2,{acts:{18:'recv'},ball:{air}}).paths.get(18).trap};
  assert.deepEqual(check(3,0),{x:.3,z:.2});
  assert.equal(check(10,0),undefined);
  assert.equal(check(2,1),undefined)
});

test('a cross winds up in the final running step, with the same aim and foot over the seam',()=>{
  const a={...snap(10),ball:{x:15,y:200}},b={...snap(50),ball:{x:55,y:200}};
  const c={...snap(80),ball:{x:150,y:290}};
  const routes=(x,dx)=>new Map([[18,u=>({x:x+dx*u,y:200})]]);
  const next={duration:.72,snap:c,curves:{acts:{18:'kick'}},routes:routes(50,30)};
  const enter=cue=>plan(null,a,b,{},.92,10,curve,null,routes(10,40),cue);
  const p=enter(next),q=plan(p,b,c,next.curves,next.duration,10,curve,null,next.routes);
  const sample=(segment,u)=>contactEvent(null,{},0,segment,18,u,.11,'L');
  assert.equal(p.carry,18);
  assert.equal(sample(p,.42),null);
  assert.equal(sample(p,.88).type,'strike');
  assert.equal(sample(p,.88).side,-1);
  assert.deepEqual(sample(p,1),sample(q,0));
  assert.equal(sample(q,.11).t,0);
  assert.equal(sample(enter(null),1),null);
  assert.equal(sample(enter({...next,curves:{sceneCut:true}}),1),null);
  assert.equal(sample(enter({...next,curves:{acts:{18:'none'}}}),1),null);
});

test('a ground pass prepares an open foot before the final fifth, without overriding a coach',()=>{
  const a={...snap(10),ball:{x:102,y:270}},b={...snap(50),ball:{x:54,y:203}};
  const receive=acts=>plan(null,a,b,{acts},.8,10,curve,{receiver:18});
  const cue=(p,u)=>contactEvent(null,{},0,p,18,u,.11,'L');
  assert.equal(cue(receive({}),.4),null);
  const ready=cue(receive({}),.71);
  assert.equal(ready.type,'cushion');assert.equal(ready.side,-1);
  assert.ok(Math.abs(ready.t+.232)<1e-8);
  assert.equal(cue(receive({18:'none'}),.76),null);
  assert.equal(cue(receive({18:'chest'}),.76),null);
});

test('changing direction at rest shifts support without spinning on both heels',()=>{
  const row=rig();row.yaw=0;row.root={position:{x:0,z:0}};
  let lift=0,turn=0;
  for(let i=0;i<60;i++){
    const start=row.yaw;
    place(row,{...pose,mv:null,bearing:Math.PI*.75,dt:1/60});
    turn=Math.max(turn,Math.abs(row.yaw-start));
    lift=Math.max(lift,...row.actor.legs.map(l=>l.trace.lift));
  }
  assert.ok(row.yaw>2&&turn<=4.61/60);
  assert.ok(lift>.03);
  assert.deepEqual(row.root.position,{x:0,z:0});
});

test('a planted boot bears the weight throughout a moving pass, for either leg',()=>{
  for(const side of [-1,1]){
    const row=rig();row.root={position:{x:0,z:0}};
    const support=row.actor.legs.find(l=>l.s===-side);
    const samples=[];
    for(let k=-24;k<=6;k++){
      const t=k/60;row.root.position.z=3*t;
      place(row,{...pose,dt:1/60,pace:3,event:{type:'strike',side,angle:0,t}});
      if(Math.abs(k)<=2)samples.push(support.trace)
    }
    for(const foot of samples){
      assert.ok(foot.lift<.015);
      assert.ok(Math.hypot(foot.x-samples[0].x,foot.z-samples[0].z)<.012)
    }
  }
});

test('bank follows the running arc, not the gaze, and carries no impulse over a cut',()=>{
  const turn=(hz,side)=>{
    const row=rig(),series={};
    const sample=(dir,bearing=dir,dt=1/hz)=>place(row,{...pose,series,dt,pace:5,dir,bearing});
    for(let i=0;i<hz;i++)sample(0,side*i/hz);
    assert.ok(Math.abs(row.balance.bank.angle)<1e-10);
    for(let i=1;i<=hz;i++)sample(side*1.25*i/hz);
    const angle=row.balance.bank.angle;
    assert.ok(side*angle>.22&&side*angle<=.36);
    assert.ok(row.actor.torso.rotation.z*side<-.12);
    sample(0,0,0);
    assert.equal(row.balance.bank.angle,angle);
    place(row,{...pose,dt:1/hz,series:{},pace:5,dir:-side,bearing:-side});
    assert.ok(Math.abs(row.balance.bank.angle)<1e-10);
    return angle
  };
  const right=turn(60,1);
  assert.ok(Math.abs(right+turn(60,-1))<1e-8);
  assert.ok(Math.abs(right-turn(30,1))<.01)
});

test('trunk loads on acceleration, recovers under braking and settles at steady pace',()=>{
  const row=rig();
  const move=pace=>place(row,{...pose,pace,dt:1/60});
  for(let i=0;i<=60;i++)move(2+5*i/60);
  assert.ok(row.lean>.07&&row.lean<.2);
  for(let i=0;i<=60;i++)move(7-5*i/60);
  assert.ok(row.lean<-.07&&row.lean>-.2);
  for(let i=0;i<60;i++)move(2);
  assert.ok(Math.abs(row.lean)<.0001)
});

test('an airborne stride follows gravity in pitch metres at different player heights',()=>{
  const speed=7,step=stepLength(speed,180),dt=1/120;
  for(const meters of [1.59,1.8,1.97]){
    // Sample near the middle of the first flight, clear of either footfall.
    const height=t=>{
      const row=rig(meters);
      row.offset=.36+t*speed/step*1.8/meters;
      place(row,{...pose,pace:speed,clock:null,dt});
      return row.actor.hip.position.y*row.actor.body.scale.y
    };
    assert.ok(Math.abs((height(dt)-2*height(0)+height(-dt))/dt**2+9.81)<1e-6)
  }
});

test('sprinting at 7 m/s avoids straight-knee snaps and excessive backswing',()=>{
  const route=new Map([[18,u=>({x:280*u,y:200})]]);
  const track=plan(null,snap(0),snap(280),{},4,10,curve,null,route).paths.get(18);
  const row=rig();
  row.root={position:{x:0,z:0}};
  let prev=[],peak=0,swing=0,flex=0;
  for(let i=0;i<=240;i++){
    row.root.position.z=i*7/60;
    place(row,{...pose,track,u:i/240,dt:1/60,clock:i/60});
    const knees=row.actor.legs.map(l=>l.shin.rotation.x);
    if(i>45)for(let j=0;j<2;j++){
      peak=Math.max(peak,Math.abs(knees[j]-prev[j]));
      flex=Math.max(flex,knees[j]);
      swing=Math.max(swing,row.actor.torso.rotation.x+row.actor.arms[j].upper.rotation.x)
    }
    prev=knees
  }
  assert.ok(peak<.42&&flex>1.4);
  assert.ok(swing>.65&&swing<1.35);
  assert.equal(row.root.position.z,28)
});
