'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../studio/match-period-roster.js');
const L = require('../studio/match-live.js');
const positions = l=>({
  starters:l.starters,
  coords:l.home || [{x:5,y:50},{x:30,y:20},{x:30,y:80}],
  us:l.homeForm || '2'
});

test('오전·오후 경기와 시간 미정 경기를 같은 날짜 안에서 구분하고 원래 순서는 유지',()=>{
  const game={id:'midday',date:'2026-11-30',time:'12:00',opponent:'가상'};
  const pending={...game,id:'pending',time:''};
  const earlier={...game,id:'first',time:'9:00'};
  const midnight={...game,id:'night',time:'00:00'};
  const matches=Object.freeze([game,pending,earlier,midnight,{...game,date:'2026-11-29',id:'past'}]);
  assert.deepEqual(R.sameDay(game,matches).map(m=>m.id),['night','first','midday','pending']);
  assert.equal(R.kickoff(game).label,'오후 12:00');
  assert.equal(R.kickoff(earlier).label,'오전 9:00');
  assert.equal(R.kickoff(midnight).label,'오전 00:00');
  assert.equal(R.kickoff({time:'24:00'}).label,'시간 미정');
  assert.deepEqual(R.sameDay({id:1},[{id:2}]),[{id:1}]);
});

test('전후반, 3·4쿼터, 예전 구간 점수의 사용자 지정 이름',()=>{
  assert.deepEqual(R.labels({live:L.create('8')}),['전반','후반']);
  assert.deepEqual(R.labels({live:{count:3}}),['1쿼터','2쿼터','3쿼터']);
  assert.equal(R.labels({live:{count:4}})[3],'4쿼터');
  assert.deepEqual(R.labels({periods:[{label:'1Q'},{label:'연장'}]}),['1쿼터','연장']);
  assert.deepEqual(R.labels({}),[]);
});

test('구간마다 종료 당시 포메이션과 교체가 보이며 교체 대기자, 미래 교체는 반영되지 않음',()=>{
  const l={...L.create('11'),count:4,starters:['a','b','c']};
  const ids=['a','b','c','d','e'];
  assert.equal(L.prepare(l,{id:'a1',out:'a',in:'d'},ids),true);
  assert.equal(L.prepare(l,{id:'b2',out:'b',in:'e'},ids),true);
  L.clock(l,'start',1000);
  L.execute(l,'a1',ids,1100);
  l.periodLayouts={1:R.capture(l,positions)};
  L.clock(l,'end',2200);
  L.execute(l,'b2',ids,2400);
  l.homeForm='11';
  const current=R.capture(l,positions);
  const before=structuredClone(l);
  const first=R.periodView(l,1,current), second=R.periodView(l,2,current);
  assert.deepEqual(first.ids,['d','b','c']);
  assert.equal(first.layout.form,'2');
  assert.equal(first.state,'종료 시점');
  assert.deepEqual(first.changes.map(c=>c.id),['a1']);
  assert.deepEqual(second.ids,['d','e','c']);
  assert.equal(second.layout.form,'11');
  assert.equal(second.state,'시작 전 배치');
  assert.deepEqual(second.changes.map(c=>c.id),['b2']);
  assert.equal(R.periodView(l,3,current),null);
  assert.deepEqual(l,before);
  l.changes.pop();
  assert.deepEqual(R.periodView(l,2,current).ids,['d','b','c']);
});

test('직접 배치 좌표는 독립적으로 보존하고 구간을 다시 열면 새 배치 우선',()=>{
  const l={...L.create('11'),period:2,status:'running',phase:'defense',starters:['a','b','c']};
  l.home=positions(l).coords;
  l.home[1].num='99';
  l.periodLayouts={2:R.capture(l,positions)};
  L.clock(l,'end',1000);
  l.home[1].x=42;
  l.starters[1]='d';
  const prior=R.periodView(l,2,R.capture(l,positions));
  assert.equal(prior.layout.form,'');
  assert.equal(prior.layout.phase,'defense');
  assert.equal(prior.ids[1],'b');
  assert.deepEqual(prior.layout.coords[1],{x:30,y:20});
  L.clock(l,'reopen',2000);
  assert.equal(R.periodView(l,2,R.capture(l,positions)).layout.coords[1].x,42);
});

test('이전 경기의 과거 좌표를 추측하지 않고 코너킥 배치는 일반 포메이션에서 제외',()=>{
  const l={...L.create('8'),period:2,status:'finished',starters:['a','b','c'],phase:'attackLeft'};
  l.changes=[{period:1,out:'b',in:'d'},{period:2,out:'c',in:'e'}];
  assert.equal(R.capture(l,positions),null);
  l.boards={attack:{homeForm:'11'}};
  const current=R.capture(l,positions);
  assert.equal(current.form,'11');
  const first=R.periodView(l,1,current);
  assert.deepEqual(first.ids,['a','d','c']);
  assert.equal(first.layout,null);
  assert.equal(R.periodView(l,2,current).layout.form,'11');
  assert.equal(R.periodView(undefined,1,current),null);
  const invalid={...current,coords:[null,{},{}]};
  l.periodLayouts={1:invalid};
  assert.equal(R.periodView(l,1,current).layout,null);
  assert.equal(R.capture({...l,phase:'attack',home:[{x:NaN,y:5},{},{}]},positions),null);
});

test('planned starters and substitutes swap slots without duplicates or mutating other periods',()=>{
  const first={start:['a','b','c'],res:['d','e']};
  const next=R.movePlayer(first,'d',1);
  assert.deepEqual(next,{start:['a','d','c'],res:['e','b']});
  assert.deepEqual(R.movePlayer(next,'a',2),{start:['c','d','a'],res:['e','b']});
  assert.deepEqual(R.movePlayer(next,'d','bench'),{start:['a','','c'],res:['e','b','d']});
  assert.deepEqual(R.movePlayer(next,'b','remove'),{start:['a','d','c'],res:['e']});
  assert.deepEqual(first,{start:['a','b','c'],res:['d','e']});
  assert.equal(R.movePlayer(first,'d',-1),first);
});
test('resizing plans keeps overflow on the bench and leaves empty slots in place',()=>{
  const line={start:['a','','c','d'],res:['d','e','a']};
  assert.deepEqual(R.lineupFor(line,3),{start:['a','','c'],res:['d','e']});
  assert.deepEqual(R.lineupFor(line,5),{start:['a','','c','d',''],res:['e']});
});
