const {test}=require('node:test');
const assert=require('node:assert/strict');
const {timeline,routes,duration,clock}=require('../studio/motion/stream.js');
const {plan,at}=require('../studio/motion/match.js');
const frame=(x,y=0,dur=1)=>({snap:{players:[{id:1,x,y}]},dur});
const straight=(x,y,b,c,_,u)=>({x:x+(b-x)*u,y:y+(c-y)*u});
const hold=()=>.6;

test('cold stadium setup, resume and background gaps do not eat the first pass',()=>{
  const tick=clock(600);
  assert.equal(tick(603,790),600);
  assert.equal(tick(786,808),600);
  assert.equal(tick(803,815),613);
  assert.equal(tick(820,830),630);
  assert.equal(tick(10820,10821),680);
  assert.equal(tick(10837,10838),697)
});

test('broadcast playback uses cumulative frame time with just one end hold',()=>{
  const frames=[frame(0),{...frame(10,0,1.6),moveSpeed:2},frame(16)];
  const continuous=timeline(frames,30,true,hold);
  assert.equal(continuous.length,72);
  assert.deepEqual(continuous[30],{i:1,moving:true,u:0,elapsed:0});
  assert.ok(continuous.slice(0,54).every(s=>s.moving&&s.u<1));
  assert.ok(continuous.slice(54).every(s=>!s.moving&&s.i===2));
  const slow=timeline(frames,30,false,hold);
  assert.equal(slow.length,108);
  assert.equal(slow[18].u,0);
  assert.ok(slow[23].u<continuous[5].u);
  assert.equal(slow[48].moving,false);
  const many=Array.from({length:41},(_,i)=>frame(i,0,.317));
  for(const fps of [15,30,60])assert.equal(timeline(many,fps,true,hold).length,Math.round((40*.317+.6)*fps))
});

test('a page cut never interpolates across fields even with matching player ids',()=>{
  const frames=[frame(0),frame(10),{...frame(400),cut:true},frame(405)];
  const list=timeline(frames,30,true,hold);
  assert.equal(list.length,96);
  assert.ok(!list.some(t=>t.i===1&&t.moving));
  assert.deepEqual(routes(frames,0,straight).get(1)(.5),{x:5,y:0});
  delete frames[2].cut;frames[1].curves={sceneCut:true};
  assert.deepEqual(routes(frames,0,straight).get(1)(.5),{x:5,y:0});
  assert.equal(timeline(frames,30,true,hold).length,108)
});

test('velocity and stride phase carry over a scene without overshoot or changes to saved positions',()=>{
  const frames=[frame(0,1),frame(8,3,.7),frame(11,-5)];
  const saved=JSON.stringify(frames);
  const make=(i,prev)=>plan(prev,frames[i].snap,frames[i+1].snap,null,duration(frames[i]),1,straight,null,routes(frames,i,straight));
  const a=make(0),b=make(1,a);
  const l=a.paths.get(1),r=b.paths.get(1),eps=1e-6;
  assert.equal(r.start,at(l.gait.cycles,1));
  assert.ok(at(l.gait.speed,1)>1&&at(r.gait.speed,0)>1);
  for(const axis of ['x','y']){
    const v=(l.path(1)[axis]-l.path(1-eps)[axis])/eps;
    const w=(r.path(eps)[axis]-r.path(0)[axis])/eps/.7;
    assert.ok(Math.abs(v-w)<.001)
  }
  for(let i=0;i<=100;i++){
    const {x,y}=r.path(i/100);
    assert.ok(x>=8&&x<=11&&y<=3&&y>=-5)
  }
  assert.equal(JSON.stringify(frames),saved)
});

test('an explicit bend and a missing player do not create synthetic paths',()=>{
  const a=frame(0),b=frame(10);a.curves={1:{mx:0,my:4}};
  a.snap.players.push({id:2,x:99,y:99});
  const paths=routes([a,b],0,(x,y,b,c,offset,t)=>({x:b*t,y:4*offset.my*t*(1-t)}));
  assert.equal(paths.size,1);
  assert.deepEqual(paths.get(1)(.5),{x:5,y:4})
});
