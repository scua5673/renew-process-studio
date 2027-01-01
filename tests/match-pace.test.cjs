const test=require('node:test');
const assert=require('node:assert/strict');
const pace=require('../studio/motion/pace.js');
const stream=require('../studio/motion/stream.js');
const broadcast=require('../studio/board-broadcast.js');
test('an export reads continuous or paused playback from each selected page',()=>{
  const a={matchPace:true,dur:1},b={...a,cut:true,pauseBetween:true};
  const pages=[a,a,b,a,{cut:true,dur:1},{dur:1}];
  const flat=pace.pageFlow(pages,false),field=pace.pageFlow(pages,true);
  assert.deepEqual(flat,[true,true,false,false,false,false]);
  assert.deepEqual(field,[true,true,false,false,true,true]);
  for(const [flow,seconds] of [[flat,8],[field,7]]){
    const movie=stream.timeline(pages,30,flow,()=>1);
    assert.equal(movie.length,seconds*30);
    assert.equal(movie[0].moving,true);
    assert.equal(movie[60].moving,false);
    assert.equal(movie[90].moving,true);
    assert.equal(movie[150].moving,flow[4]);
    assert.ok(movie.every(f=>!f.moving||f.i%2===0))
  }
});
const env={units:10,cx:555,cy:370,broadcast,specs:{
  fifa:{len:105,goal:7.32},grid20:{blank:true,m:20},futsal:{len:40,goal:3}
}};
const point=(x,y=0,id=1)=>({id,x:555+x*10,y:370+y*10});
const at=(ball,players=[],pitchSpec='fifa',equipment=[])=>({
  snap:{ball,players,pitchSpec,equipment},matchPace:true,dur:1
});
function seconds(a,b,curves){
  if(curves)a.curves=curves;else delete a.curves;
  pace.sync([a,b],env);
  return a.dur
}
test('short and longer grounded passes include contact time only when there is a kicker',()=>{
  const pass=d=>seconds(at(point(0)),at(point(d)));
  assert.equal(pass(5),.455);
  assert.equal(pass(10),.833);
  assert.equal(pass(25),1.667);
  assert.equal(seconds(at(point(0),[point(0)]),at(point(10),[point(0)])),.936);
  assert.equal(seconds(at(point(0)),at(point(10)),{acts:{1:'kick'}}),.936);
  assert.equal(seconds(at(point(0),[point(0)]),at(point(10),[point(0)]),{acts:{1:'none'}}),.833);
});
test('short movement, sprint and dribble use different speeds and protect the longest simultaneous run',()=>{
  const run=d=>seconds(at(null,[point(0)]),at(null,[point(d)]));
  assert.equal(run(1),.3);
  assert.equal(run(5),.926);
  assert.equal(run(20),2.778);
  assert.equal(seconds(at(point(0),[point(0)]),at(point(10),[point(10)])),1.786);
  assert.equal(seconds(at(point(0),[point(2),point(7,3,2)]),at(point(5),[point(27,3,2),point(3)])),run(20));
});
test('a cross needs flight time, a finish inside the goal uses shot speed on either side',()=>{
  assert.equal(seconds(at(point(0)),at(point(10)),{ball:{air:3}}),1.883);
  for(const side of [-1,1]){
    assert.equal(seconds(at(point(side*41.5)),at(point(side*52.5)),{ball:{air:1}}),.5);
    assert.ok(seconds(at(point(side*41.5)),at(point(side*52.5,6)))>.8);
  }
  assert.equal(seconds(at(point(9),[],'futsal'),at(point(20),[],'futsal')),.5);
});
test('rewriting the endpoint, bending a path, or changing grid scale updates the base duration',()=>{
  const a=at(null,[point(0)]),b=at(null,[point(10)]);
  assert.equal(seconds(a,b),1.389);
  assert.ok(seconds(a,b,{1:{mx:0,my:50}})>1.9);
  b.snap.players[0]=point(0);
  assert.equal(seconds(a,b,{1:{mx:0,my:50}}),1.389);
  assert.equal(seconds(at(null,[point(0)],'grid20'),at(null,[point(52.5)],'grid20')),1.389);
  assert.equal(seconds(a,b),1);
});
test('training equipment balls are timed, moving a coach, a cone, or unrelated IDs is not',()=>{
  const prop=(x,team)=>({...point(x),team});
  const frame=(x,team)=>at(null,[{...point(x),coach:true},point(0,0,x+2)],'fifa',[prop(x,team)]);
  assert.equal(seconds(frame(0,'ball'),frame(10,'ball')),.833);
  assert.equal(seconds(frame(0,'cone'),frame(10,'cone')),1);
  assert.equal(seconds(at(null,[{}]),at(null,[point(20)])),1);
});
test('legacy durations, page boundaries, cuts and the stored speed override are preserved',()=>{
  const a=at(point(0)),b=at(point(10));
  a.dur=4.2;a.moveSpeed=.5;delete a.matchPace;
  assert.equal(seconds(a,b),4.2);
  a.matchPace=true;b.cut=true;
  assert.equal(seconds(a,b),4.2);
  delete b.cut;
  assert.equal(seconds(a,b,{sceneCut:true}),4.2);
  b.snap.pitchSpec='grid20';
  assert.equal(seconds(a,b),4.2);
  b.snap.pitchSpec='fifa';
  assert.equal(seconds(a,b),.833);
  assert.equal(stream.duration(a),1.666);
  a.moveSpeed=2;
  assert.equal(stream.duration(a),.4165);
  const copy=JSON.parse(JSON.stringify([a,b]));
  pace.sync(copy,env);
  assert.deepEqual(copy,[a,b]);
  assert.equal(stream.timeline(copy,60,true,()=>.6).length,61);
});
test('token playback keeps the one-second beat for automatic runs and passes without rewriting stored durations',()=>{
  for(const metres of [2,10,36,70]){
    for(const ball of [false,true]){
      const snap=x=>({players:ball?[]:[point(x)],ball:ball?point(x):null});
      const frames=[{snap:snap(0),matchPace:true},{snap:snap(metres)}];
      pace.sync(frames,env);
      const f=Object.freeze(frames[0]);
      assert.equal(pace.playbackDuration(f,true),1);
      assert.equal(pace.playbackDuration(f,false),f.dur);
      assert.equal(pace.playbackDuration({...f,tokenMatch:true},true),f.dur);
      if(metres===36&&!ball)assert.equal(f.dur,5);
    }
  }
  assert.equal(pace.playbackDuration({dur:1.78},true),1.78);
  assert.equal(pace.playbackDuration({dur:2,matchPace:true,curves:{sceneCut:true}},true),2);
});
