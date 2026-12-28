const test=require('node:test'),assert=require('node:assert/strict');
const T=require('../vendor/three/three.min.js');
const model=require('../studio/motion/model.js'),engine=require('../studio/motion/engine.js');
test('metric player scale respects missing data and board overrides',()=>{
  assert.equal(model.body({}, {height:'184.5',weight:'70'}).height,184.5);
  assert.equal(model.body({motionBody:{height:159}}, {height:184}).height,159);
  assert.equal(model.body({}, {height:0,weight:-1}).weight,74);
  assert.ok(model.body({},{height:181,weight:90}).width>model.body({},{height:181,weight:63}).width);
  assert.equal(model.keys({'__proto__-1':[[0,0,0,0]]}),null);
  assert.equal(model.keys({'0-9':[[0,NaN,0,0]]}),null);
  assert.equal(model.keys({'3-14':[[1,20,0,0],[1,0,0,0]]}),null);
});
test('62 field and 32 GK motions, mirrored, different builds and free authoring',()=>{
  const solve=model.sampler(T,engine);
  assert.equal(engine.clips.filter(c=>c.group.side).length,32);
  assert.equal(new Set(engine.clips.map(c=>c.id)).size,94);
  for(const clip of [...engine.clips,engine.blank]){
    for(const mirror of [0,1])for(const u of [0,.13,clip.peak/clip.duration,.72,1]){
      const {p,ball,core}=solve(clip,{mirror},model.body({},mirror?{height:203,weight:96}:{height:155,weight:47}),u);
      for(const v of [core.part(p,p.head),core.boot(p),core.palm(p,1),ball.position])assert.ok(v.toArray().every(Number.isFinite),clip.name);
    }
  }
});
test('17 shooting patterns meet all six GK responses with both directions',()=>{
  const solve=model.sampler(T,engine);
  const shots=engine.clips.filter(c=>['shot','air'].includes(c.kind)&&c.id!=='clear');
  assert.equal(shots.length,17);
  for(const clip of shots)for(const mirror of [0,1])for(let reaction=1;reaction<=6;reaction++){
    const t=clip.peak+({free:1.07,chip:1.19,penalty:.52}[clip.id]||.62);
    const {core,p,ball}=solve(clip,{mirror,reaction,slot:3},model.body({}),t/clip.duration);
    assert.ok(Math.min(...[-1,1].map(s=>core.palm(p,s).distanceTo(ball.position)))<.24,clip.id);
  }
});
