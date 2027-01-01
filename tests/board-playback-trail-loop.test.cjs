const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(require.resolve('../studio/board.html'),'utf8');
const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
for(const flow of [true,false])test('short repeated playback keeps only current pass trails, continuous='+flow,()=>{
 const player={id:1,trail:5,x:0,y:1};
 const frames=[0,100,200].map(x=>({snap:{x},dur:1}));
 let step,colors=0;
 const ctx=vm.createContext({
   window:{__trailLayer:{appendChild(){}},PSMotionMarks:require('../studio/board-motion-marks.js'),PSBoardMotion:{flow:()=>flow,start(){}},PSMatchStream:require('../studio/motion/stream.js')},
   state:{players:[player]},anim:{frames},animPlaying:false,animPaused:null,animLoop:true,animActive:0,animHold:.1,
   performance:{now:()=>0},requestAnimationFrame:f=>step=f,retime(){},captureSnap(){},updatePlayUI(){},clearOnion(){},_mpClear(){},
   _animCapShow(){},highlightFrame(){},easeInOut:u=>u,_tokScaleOf:()=>1,_gridInk:()=>'',el(){},_tokDiscCol(){colors++},
   renderInterp(a,b,u){player.x=a.x+(b.x-a.x)*u;ctx.trailTick()}
 });
 vm.runInContext(slice('function animMoveSpeed(','function defaultMatchPace(')+slice('var _trail={};','try{ new MutationObserver')+slice('var animRangeFrom=','function playAnimRange')+slice('function playAnim(){','function stopAnim(){'),ctx);
 ctx.playAnim();
 let peak=0;
 for(let i=1;i<=300;i++){step(i*100);peak=Math.max(peak,ctx._trail[1].length)}
 assert.ok(peak<=22,'peak samples for two 10-tick moves: '+peak);
 assert.equal(colors,0,'normal tapered trail skips fallback path construction');
});
test('later scenes with accumulated drawings compare each drawing once and keep duplicates in order',()=>{
 const ctx=vm.createContext({dc:x=>JSON.parse(JSON.stringify(x))});
 vm.runInContext(slice('function _drawKey(d){','function renderInterp('),ctx);
 const key=ctx._drawKey;
 let calls=0;
 ctx._drawKey=d=>{calls++;return key(d)};
 const a=Array.from({length:100},(_,x)=>({x})),b=[...a,{x:2},{x:1}];
 const out=ctx._interpDrawings(a,b,.5);
 assert.deepEqual(Array.from(out,d=>d.x),b.map(d=>d.x));
 assert.equal(calls,a.length+b.length);
});
