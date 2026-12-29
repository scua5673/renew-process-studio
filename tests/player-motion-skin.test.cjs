'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../vendor/three/three.min.js');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

// Use the production geometry code, substituting only the canvas for the static
// kit textures. The vertex and world coordinate calculations are real Three.js.
const context = new Proxy({}, {get(target,key) {
  return target[key] || (() => ({addColorStop(){}}));
}});
const host = {window:{},document:{createElement:()=>({getContext:()=>context})}};
runInNewContext(readFileSync(require.resolve('../studio/motion/models.js'),'utf8'), host);
const renderer = {capabilities:{getMaxAnisotropy:()=>4}};
const motion = require('../studio/motion/match.js');

for(const compact of [false,true]) test('skin rotation preserves limb volume and standing height '+(compact?'on the pitch':'in the editor'),()=>{
  const lib=host.window.PSFootballModels(T,renderer,compact);
  for(const [i,height,weight] of [[1,168,62],[3,192,91]]){
    const p=lib.create(i,{height,weight,skin:2,kit:1,build:1,boot:1,hair:1},7);
    assert.ok(Math.abs(p.restHeight*p.body.scale.y-height/100)<1e-6);
    for(const limb of [...p.legs,...p.arms]){
      const src=limb.upper||limb.thigh, joint=limb.fore||limb.shin;
      const geo=src.children.find(m=>m.isMesh&&m.geometry.attributes.position.usage===T.DynamicDrawUsage).geometry;
      const {position,normal}=geo.attributes, original=position.array.slice();
      const rest=joint.quaternion.clone(),firstVersion=position.version;
      p.flex();
      assert.equal(position.version,firstVersion);
      joint.rotation.x=limb.fore?-1.56:1.48;
      p.flex();
      assert.ok(position.version>firstVersion);
      let changed=0;
      for(let n=0;n<position.count;n++){
        const a=new T.Vector3().fromArray(original,n*3), b=new T.Vector3().fromBufferAttribute(position,n);
        if(a.distanceTo(b)<1e-6)continue;
        changed++;
        assert.ok(Math.abs(a.distanceTo(joint.position)-b.distanceTo(joint.position))<1e-6);
        const length=new T.Vector3().fromBufferAttribute(normal,n).length();
        assert.ok(Math.abs(length-1)<1e-5);
      }
      assert.ok(changed>60);
      joint.quaternion.copy(rest);
      p.flex();
      assert.deepEqual(position.array,original);
    }
    lib.dispose(p.body);
  }
  lib.release();
})

// A still ankle can hide a sliding toe. Measure the same stud in world
// coordinates at adjacent samples, including push-off and changing heading.
test('running boots hold the pitch through a 90 degree turn at 30 and 60 Hz',()=>{
  const lib=host.window.PSFootballModels(T,renderer,true);
  for(const [height,weight,speed] of [[162,56,2.5],[180,74,5],[193,91,7]]){
    const snap=x=>({players:[{id:17,x,y:0}]});
    const path=new Map([[17,u=>({x:40*speed*u,y:0})]]);
    const track=motion.plan(null,snap(0),snap(40*speed),{},4,10,null,null,path).paths.get(17);
    for(const hz of [30,60]){
      const actor=lib.create(1,{height,weight,skin:2,kit:1,build:1,boot:1,hair:1},17);
      const root=new T.Group(),row={root,actor,offset:motion.seed(17)};
      root.add(actor.body);
      let previous,slip=0,count=0,heelSlip=0,heels=0;
      for(let i=0;i<4*hz;i++){
        const t=i/hz,dir=Math.PI/2*Math.max(0,Math.min(1,(t-1.4)/.68));
        root.position.x+=Math.sin(dir)*speed/hz;
        root.position.z+=Math.cos(dir)*speed/hz;
        root.rotation.y=motion.place(row,{track,u:t/4,dir,bearing:dir,range:12,dt:1/hz,clock:t});
        const studs=actor.legs.map(({foot})=>[-.024,.17].map(z=>foot.localToWorld(new T.Vector3(0,-.088,z))));
        if(previous&&t>.5)for(let j=0;j<2;j++){
          const heightAt=k=>Math.max(studs[j][k].y,previous[j][k].y);
          const k=heightAt(0)<heightAt(1)?0:1;
          if(heightAt(k)>.02)continue;
          const a=studs[j][k],b=previous[j][k];
          const distance=Math.hypot(a.x-b.x,a.z-b.z);
          if(k===0){heelSlip+=distance;heels++}
          slip+=distance;
          count++;
        }
        previous=studs;
      }
      assert.ok(count>hz/2,'at least half a second of observed support');
      assert.ok(slip*hz/count<.16,'mean contact drift in m/s '+slip*hz/count);
      assert.ok(heels>0&&heelSlip*hz/heels<.06,'heel drift in m/s '+heelSlip*hz/heels);
      assert.ok(Math.abs(root.rotation.y-Math.PI/2)<.01);
      lib.dispose(actor.body);
    }
  }
  lib.release();
});

test('running into an automatic header clears the free boot and leaves a manual clip alone',()=>{
  // Exercise the renderer's private crossfade with real bones and no WebGL context.
  const field=readFileSync(require.resolve('../studio/motion/field.js'),'utf8');
  const sandbox={window:{}};
  runInNewContext(field.replace('})(window);','win.transition=transition;})(window);'),sandbox);
  const lib=host.window.PSFootballModels(T,renderer,true);
  for(const automatic of [false,true])for(const index of [0,1]){
    const actor=lib.create(1,{height:180,weight:74,skin:2,kit:1,build:1,boot:1,hair:1},17);
    const root=new T.Group(),row={actor,root,source:'run'};
    root.add(actor.body);
    const support=actor.legs[index],free=actor.legs[1-index];
    support.anchor={step:1};
    const lowest=leg=>Math.min(...[-.024,.17].map(z=>leg.foot.localToWorld(new T.Vector3(0,-.088,z)).y));
    actor.body.position.y-=lowest(support)+.01;
    const before=lowest(support);
    const flex=free.shin.rotation.x;
    const blend=sandbox.window.transition(row,'head',.135/2,automatic);
    support.anchor=null;
    blend();
    if(automatic){
      assert.ok(Math.abs(lowest(support))<1e-6);
      assert.ok(lowest(free)>lowest(support));
      assert.ok(free.shin.rotation.x>flex);
    }else{
      assert.ok(Math.abs(lowest(support)-before)<1e-6);
      assert.ok(Math.abs(free.shin.rotation.x-flex)<1e-6);
    }
    assert.equal(sandbox.window.transition(row,'head',.135/2,automatic),undefined);
    assert.equal(row.blend,null);
    lib.dispose(actor.body);
  }
  lib.release();
});

test('a dribble brings alternating toe tips to the ball surface without changing its keyframes',()=>{
  const lib=host.window.PSFootballModels(T,renderer,true);
  const actor=lib.create(1,{height:180,weight:74,skin:2,kit:1,build:1,boot:1,hair:1},7);
  const root=new T.Group(),row={actor,root,offset:motion.seed(7)};
  root.add(actor.body);
  const frame=y=>({players:[{id:7,x:0,y}],ball:{x:0,y:y+5}});
  const a=frame(0),b=frame(180);
  const plan=motion.plan(null,a,b,{},4,10,null,null,new Map([[7,u=>({x:0,y:180*u})]]));
  const contacts=[];
  let previous=-1,closest=Infinity;
  for(let i=0;i<=240;i++){
    const u=i/240;
    root.position.z=18*u;
    const groundBall=Object.freeze({x:0,z:root.position.z+.5});
    root.rotation.y=motion.place(row,{track:plan.paths.get(7),u,carry:true,groundBall,dir:0,bearing:0,range:.5,dt:1/60,clock:i/60});
    const point={...groundBall};
    motion.carryBall(row,u,point);
    if(i===0||i===240)assert.deepEqual(point,groundBall);
    if(u<.28||u>.72)continue;
    const ball=new T.Vector3(point.x,.11,point.z);
    const distances=actor.legs.map(({foot})=>foot.localToWorld(new T.Vector3(0,-.044,.214)).distanceTo(ball));
    const active=distances.findIndex(d=>d<.15);
    if(active!==-1&&active!==previous)contacts.push(active);
    previous=active;
    closest=Math.min(closest,...distances);
  }
  assert.ok(contacts.length>=4&&contacts.every((foot,i)=>foot!==contacts[i-1]),contacts.join(','));
  assert.ok(closest>.09&&closest<.13,'distance to 11.3 cm radius ball '+closest);
  assert.deepEqual([a,b],[frame(0),frame(180)]);
  lib.dispose(actor.body);
  lib.release();
});

function nearestBootVertex(actor,side,ball){
  let closest=Infinity;
  const point=new T.Vector3();
  const {foot}=actor.legs.find(leg=>leg.s===side);
  foot.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const position=mesh.geometry.attributes.position;
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      closest=Math.min(closest,point.distanceTo(ball));
    }
  });
  return closest;
}

test('the turned boot leaves room for a low pass on either open side',()=>{
  const lib=host.window.PSFootballModels(T,renderer,true);
  for(const side of [-1,1]){
    const actor=lib.create(1,{height:173,weight:72,skin:2,kit:1,build:1,boot:1,hair:1},7);
    const root=new T.Group(),row={actor,root,offset:motion.seed(7)};
    root.add(actor.body);
    const target=Object.freeze({x:.5*side,z:.1});
    const ball=new T.Vector3(target.x,.11,target.z);
    for(let f=-24;f<=0;f++){
      const event={type:'cushion',angle:-side*.28,t:f/60,side,target};
      root.position.x=side*2.5*event.t;
      root.rotation.y=motion.place(row,{event,pace:2.5,mv:{total:1},dir:side*Math.PI/2,
        bearing:side*.58,range:.51,clock:1+event.t,dt:1/60,u:1+event.t});
    }
    root.updateMatrixWorld(true);
    const closest=nearestBootVertex(actor,side,ball);
    assert.ok(Math.abs(closest-.113)<.02,'boot gap in metres '+(closest-.113));
    lib.dispose(actor.body);
  }
  lib.release();
});

test('left and right carriers meet the ball again with the same boot and run freely between touches',()=>{
  const lib=host.window.PSFootballModels(T,renderer,true);
  for(const [side,height,speed] of [[-1,168,6.9],[1,187,7],[-1,180,3.3],[1,180,3.3]]){
    const actor=lib.create(1,{height,weight:74,skin:2,kit:1,build:1,boot:1,hair:1},7);
    const root=new T.Group(),row={actor,root,offset:motion.seed(7)};
    root.add(actor.body);
    const snap=y=>({players:[{id:7,x:0,y,foot:side===1?'R':'L',motionBody:{height}}],ball:{x:0,y:y+5}});
    const path=new Map([[7,u=>({x:0,y:40*u*speed})]]);
    const plan=motion.plan(null,snap(0),snap(40*speed),{},4,10,null,null,path);
    const track=plan.paths.get(7),touches=[],seen=new Set();
    let other=Infinity,worst=Infinity,peak=0;
    for(let f=0;f<=240;f++){
      const u=f/240;
      root.position.z=4*speed*u;
      const point={x:0,y:.11,z:root.position.z+.5};
      root.rotation.y=motion.place(row,{track,u,carry:true,groundBall:point,dir:0,bearing:0,range:.5,dt:1/60,clock:f/60});
      motion.carryBall(row,u,point);
      const ball=new T.Vector3(point.x,point.y,point.z);
      root.updateMatrixWorld(true);
      peak=Math.max(peak,ball.z-root.position.z);
      if(f<10||f>230)continue;
      const gap=nearestBootVertex(actor,side,ball)-.113;
      other=Math.min(other,nearestBootVertex(actor,-side,ball)-.113);
      worst=Math.min(worst,gap);
      if(Math.abs(gap)<.015){
        if(!seen.has(f-1))touches.push(f);
        seen.add(f)
      }
    }
    assert.ok(touches.length>=2,'no repeat touch '+[side,height,speed,touches]);
    assert.ok(other>.015,'other boot steals ball '+[side,height,speed,other]);
    assert.ok(worst>-.01,'penetration '+[side,height,speed,worst]);
    if(speed>6){
      assert.ok(peak>1.6);
      assert.ok(touches.some((f,i)=>i&&f-touches[i-1]>=52),'no chase '+touches)
    }else assert.ok(peak<.8);
    lib.dispose(actor.body)
  }
  lib.release()
});

test('a wide instep reception yields to the ball as either hip turns into the first stride',()=>{
  const lib=host.window.PSFootballModels(T,renderer,true);
  for(const side of [-1,1]){
    const actor=lib.create(1,{height:178,weight:74,skin:2,kit:1,build:1,boot:1,hair:1},19);
    const root=new T.Group();
    root.add(actor.body);
    // Opposite gait phases for a mirrored reception.
    const id=side<0?88:19;
    const row={actor,root,offset:motion.seed(id),yaw:.445*side,turnRate:0,control:0,pace:3.85};
    const frame=x=>({players:[{id,x,y:0,foot:side<0?'L':'R'}],ball:{x:x+side*5.1,y:0}});
    const route=u=>({x:80*u*side,y:0});
    const track=motion.plan(null,frame(0),frame(80*side),{},2,10,null,null,new Map([[id,route]])).paths.get(id);
    for(let f=0;f<7;f++){
      const u=f/120,t=f/60;
      root.position.x=side*8*u;
      const ball={x:root.position.x+.51*side,y:.11,z:0};
      const event={type:'cushion',t,angle:-.57*side,side,target:{x:.51*side,z:0}};
      root.rotation.y=motion.place(row,{u,track,carry:true,groundBall:ball,event,
        dir:side*(1.575+t),bearing:.323*side,range:.4,clock:2.75+t,dt:1/60});
      motion.carryBall(row,u,ball);
      root.updateMatrixWorld(true);
      const gap=nearestBootVertex(actor,side,new T.Vector3(ball.x,ball.y,ball.z))-.113;
      assert.ok(gap>=0&&(f>0||gap<.01),'first touch '+[side,f,gap])
    }
    lib.dispose(actor.body);
  }
  lib.release();
});

test('slow dribble clears the recovering boot in a turn and the plant before a cross',()=>{
  const lib=host.window.PSFootballModels(T,renderer,true);
  const actor=lib.create(1,{height:178,weight:74,skin:2,kit:1,build:1,boot:1,hair:1},19);
  const root=new T.Group();
  root.add(actor.body);
  for(const turn of [true,false]){
    const row={actor,root,offset:turn ? .817 : .986,yaw:turn ? -.97 : -1.08,turnRate:turn ? -4.3 : -1.3};
    const u=turn ? .5 : .905;
    const groundBall=Object.freeze(turn?{x:-.486,z:-.035}:{x:-.436,z:.08});
    const event=turn?null:{type:'strike',angle:-1.25,t:-.212,side:1};
    root.rotation.y=motion.place(row,{u,carry:true,groundBall,event,pace:2.44,mv:{total:1.84},
      dir:turn ? -2.075 : -1.106,bearing:-.07,range:.4,clock:turn?3.13:4.97,dt:1/60});
    const point={...groundBall};
    motion.carryBall(row,u,point);
    const ball=new T.Vector3(point.x,.11,point.z);
    root.updateMatrixWorld(true);
    const closest=nearestBootVertex(actor,-1,ball);
    assert.ok(closest>=.11&&closest<.18,(turn?'turn ':'plant ')+closest);
  }
  lib.dispose(actor.body);
  lib.release();
});
