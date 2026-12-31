'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const bc=require('../studio/board-broadcast.js'),project=require('../studio/motion/replay/open.js');
const game=fs.readFileSync(require.resolve('../studio/motion/replay/game.js'),'utf8');
const makePlan=vm.runInNewContext(game+';makePlan',{
  THREE:require('../vendor/three/three.min.js'),PSMatchMotion:require('../studio/motion/match.js')
});
const pitch={fifa:{len:105,wid:68,goal:7.32}};
const film=(frames,natural=true)=>makePlan(project({anim:{frames}},0,null,-1,pitch),natural);
const frame=(players,ball,curves={})=>({snap:{players,ball},dur:2,moveSpeed:2,curves});
const player=(id,team,x,y,pos='CB')=>({id,num:id,team,x,y,pos});
for(const team of ['blue','red'])for(const dir of [-1,1]){
  const target=555+525*dir,keeper=player(1,team,target,370,'GK'),kick=player(8,team,555+375*dir,370);
  const players=[keeper,kick,player(3,team,kick.x,220)];
  const A={x:kick.x,y:370},B={x:target,y:375};
  test('Keeper plays return with feet even on goal line '+team+' '+dir,()=>{
    for(const air of [0,2])for(const acts of [{},{1:'diveHigh'},{1:'dive'},{1:'catch'}]){
      const a=frame(players,A,{ball:{air},acts}),b=frame(players,B),c=frame(players,{x:kick.x,y:220});
      const pass=bc.kick(a.snap,b.snap,10,a.curves);
      assert.ok(pass.backpass);assert.equal(pass.gks.length,0);
      const move=bc.motion(a.snap,b.snap,.94,a.curves,{mpp:10})[1];
      assert.ok(move.recv>0);assert.equal(move.dive,undefined);assert.equal(move.head,undefined);
      const plan=film([a,b,c]),k=plan.keys[1];
      assert.ok(k.backpass&&k.incoming&&k.launch&&!k.goal);
      assert.equal(plan.saves.length,0);
      assert.ok(plan.sample(k.time).ball.distanceTo(k.fix)<.001);
      assert.ok(k.fix.distanceTo(k.body[k.player])<.5)
    }
  });
  test('Opposing shots and non-shots '+team+' '+dir,()=>{
    const attack=[keeper,{...kick,team:team==='blue'?'red':'blue'}];
    const a=frame(attack,A);
    for(const [x,y,save] of [[target,387,true],[target-25*dir,380,false],[target,420,false]]){
      const b=frame(attack,{x,y}),p=film([a,b]);
      assert.equal(!!p.saves.length,save);assert.equal(!!bc.kick(a.snap,b.snap,10).gks.length,save);
      if(save){assert.equal(p.saves[0].dir,dir);assert.ok(p.saves[0].time<=p.keys[1].time)}
    }
    assert.equal(film([a,frame(attack.slice(1),B)]).saves.length,0);
    assert.equal(bc.kick({...a.snap,players},frame(players,{x:target-45*dir,y:370}).snap,10).gks.length,0)
  })
}
test('No ball, substitutions, curves, timing, no roster or board writes',()=>{
  const secret='private-value',x=player(7,'blue',190,400),y=player(9,'red',760,420);
  const a=frame([{...x,id:secret,name:secret,img:secret}],null,{[secret]:{my:25}});
  const b=frame([{...x,id:secret,x:290},y],null),c=frame([y],null);
  const page={anim:{frames:[a,b,c]},notes:secret},before=JSON.stringify(page);
  const data=project(page,1,null,-1,pitch);
  assert.ok(!JSON.stringify(data).includes(secret));assert.equal(data.pageNumber,2);
  const p=makePlan(data,false);
  assert.equal(p.keys[1].time,1);assert.equal(p.sample(.5).body[0].z,5.5);
  for(const [t,count] of [[0,1],[1,2],[2,1]]){
    const f=p.sample(t);
    assert.equal(f.hasBall,false);assert.equal(f.present.filter(Boolean).length,count)
  }
  assert.equal(JSON.stringify(page),before);
  assert.equal(project({anim:{frames:[a]}},0,null,-1,pitch),null)
});
test('A pass drawn ahead can be cushioned only in corrected playback',()=>{
  const players=[player(9,'red',765,230),player(1,'red',1050,370,'GK')];
  const a=frame(players,{x:765,y:230}),b=frame(players,{x:1002,y:370});
  const p=film([a,b]),raw=film([a,b],false);
  assert.ok(p.keys[1].backpass&&p.keys[1].incoming);
  assert.equal(p.saves.length,0);
  assert.ok(p.keys[1].fix.distanceTo(p.keys[1].body[1])<.5);
  assert.equal(raw.keys[1].fix.x,(1002-555)/10);
  assert.equal(film([a,b,b]).keys[1].player,-1);
  assert.equal(film([a,frame(players,{x:990,y:370})]).keys[1].player,-1)
});
