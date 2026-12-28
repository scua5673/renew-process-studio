const test=require('node:test');
const assert=require('node:assert/strict');
const {plan,at,seed,action,place}=require('../studio/motion/match.js');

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
