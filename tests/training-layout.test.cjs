'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {assign}=require('../studio/training-depth.js');
const {build,box,groupAt}=require('../studio/training-layout.js');
const win={PSTeamLoad:require('../studio/team-load.js'),PSTeams:require('../studio/board-teams.js')};
const pitch={L:50,T:30,R:1100,B:710,PW:1050,PH:680};
const view={pitch,nameSize:1,scale:p=>.705*(p.scale||1),ball:{x:575,y:370}};
const form=[[.045,.5,1,'GK'],[.15,.15,3,'LB'],[.15,.38,4,'LCB'],[.15,.62,5,'RCB'],[.15,.85,2,'RB'],
 [.30,.30,8,'LCM'],[.26,.50,6,'DM'],[.30,.70,10,'RCM'],[.45,.20,7,'LW'],[.46,.50,9,'ST'],[.45,.80,11,'RW']];
function load(n,players=[],side='blue',env=view,slots=form){
  const list=Array.from({length:n},(_,i)=>({name:'선수'+(i+1),pos:form[i%11][3],no:String(i+1)}));
  let id=players.reduce((v,p)=>Math.max(v,p.id),0);
  return build(win,players,side,assign(list,{},slots),env,()=>++id);
}
function verify(players,env=view){
  const taken=[{...env.ball,w:32,h:32}];
  for(const p of players){
    const b=box(p,env);
    assert.ok(b.x-b.w/2>=pitch.L&&b.x+b.w/2<=pitch.R&&b.y-b.h/2>=pitch.T&&b.y+b.h/2<=pitch.B);
    for(const q of taken)assert.ok(Math.abs(q.x-b.x)>(q.w+b.w)/2||Math.abs(q.y-b.y)>(q.h+b.h)/2,'labels, players and the ball do not overlap');
    taken.push(b);
  }
}
test('drop a group near the pointer in selection order, clear of existing labels, the ball and edges',()=>{
  const tokens=Array.from({length:11},(_,i)=>({name:'선수 '+(i+1)}));
  const obstacles=[{name:'기존 선수',x:490,y:370},{x:820,y:220}];
  const before=JSON.stringify([tokens,obstacles]);
  for(const env of [view,{...view,above:true,vertical:true},{...view,vertical:true,flip:true}]){
    for(const point of [{x:490,y:370},{x:60,y:700},{x:1099,y:35}]){
      const points=groupAt(tokens,point,env,obstacles);
      assert.equal(points.length,11);
      verify([...obstacles,...points.map((p,i)=>({...tokens[i],...p}))],env);
    }
  }
  const points=groupAt(tokens.slice(0,3),{x:550,y:150},view,[]);
  assert.equal(points[1].x,550);
  assert.ok(points[0].x<550&&points[2].x>550);
  assert.equal(groupAt(tokens,{x:0,y:0},{...view,pitch:{L:0,R:100,T:0,B:100}},[]),null);
  assert.equal(JSON.stringify([tokens,obstacles]),before);
});
test('full-pitch teams stay within all four touchlines and clear of other labels at different sizes',()=>{
  for(const n of [1,5,11,12,16,22,23,33,38,44,55,66]){
    for(const env of [view,{...view,above:true,vertical:true,flip:true,nameSize:1.25,scale:p=>.9*(p.scale||1)}]){
      const {players}=load(n,[],'blue',env);
      assert.equal(players.length,n);
      assert.equal(new Set(players.map(p=>p.id)).size,n);
      assert.equal(new Set(players.map(p=>p.bib)).size,Math.ceil(n/11));
      verify(players,env);
      if(n>=11&&n%11===0){
        const xs=players.map(p=>p.x),ys=players.map(p=>p.y);
        assert.ok(Math.max(...xs)-Math.min(...xs)>pitch.PW*.72);
        assert.ok(Math.max(...ys)-Math.min(...ys)>pitch.PH*.67);
      }
    }
  }
});
test('coincident saved cards still produce separate players and readable labels',()=>{
  const slots=form.map(s=>[.5,.5,s[2],s[3]]);
  const {players}=load(38,[],'blue',view,slots);
  verify(players);
});
test('reloading a smaller squad drops only its own old overflow, including in inactive scenes',()=>{
  const coach={id:91,team:'blue',coach:true,x:220,y:215},other={id:93,team:'red',name:'상대',x:410,y:120};
  const all=load(38,[coach,other]).players;
  const snap={players:all.map(p=>p.id===94?{...p,x:309}:p)};
  const original=JSON.stringify(snap),frames=[{snap},{snap,thumb:'old'}];
  const next=load(11,all);
  next.frames(frames,0);
  assert.equal(JSON.stringify(snap),original);
  assert.equal(next.players.length,13);
  assert.ok(next.players.includes(coach)&&next.players.includes(other));
  assert.equal(frames[1].snap.players.length,13);
  assert.equal(frames[1].snap.players.find(p=>p.id===94).x,309);
  assert.equal(frames[1].thumb,undefined);
  verify(next.players);
});
