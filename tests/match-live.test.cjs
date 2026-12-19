'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const L=require('../studio/match-live.js');
const home=require('../studio/match-home.js');

test('시계는 절대 시각으로 재구성하고 정지·휴식 시간은 세지 않는다',()=>{
  const l=L.create('8');
  assert.equal(l.minutes,25);
  assert.equal(L.clock(l,'start',100),true);
  assert.equal(L.clock(l,'start',999),false);
  const recovered=JSON.parse(JSON.stringify(l));
  assert.equal(L.elapsed(recovered,13100),13000);
  L.clock(recovered,'pause',13200);
  assert.equal(L.elapsed(recovered,92000),13100);
  L.clock(recovered,'start',101000);
  assert.equal(L.elapsed(recovered,103900),16000);
  L.clock(recovered,'end',104000);
  assert.equal(recovered.status,'break');
  assert.equal(L.elapsed(recovered,210000),0);
  L.clock(recovered,'reopen',220000);
  assert.equal(L.elapsed(recovered,230000),16100);
  assert.equal(recovered.period,1);
  assert.equal(recovered.status,'paused');
});

test('첫 1분과 추가시간은 초 단위로 보존하며 후반 분 표기는 설정한 구간 길이를 기준으로 한다',()=>{
  const l=L.create('11'),m={goals:[]};
  l.minutes=35;
  assert.equal(L.goal(m,l,'us',0,'a'),false);
  L.clock(l,'start',0);
  L.goal(m,l,'us',7300,'a');
  L.goal(m,l,'them',36*60000+3000,'b');
  L.clock(l,'end',37*60000);
  assert.equal(L.goal(m,l,'us',38*60000,'c'),false);
  L.clock(l,'start',45*60000);
  L.goal(m,l,'us',45*60000+12000,'c');
  assert.deepEqual(m.goals.map(g=>[g.side,g.min,L.label(l,g.live.period),L.time(g.live.seconds)]),
    [['us','1','전반','00:07'],['them','37','전반','36:03'],['us','36','후반','00:12']]);
  L.clock(l,'end',80*60000);
  assert.equal(l.status,'finished');
  assert.equal(L.goal(m,l,'them',81*60000,'d'),false);
  assert.equal(L.clock(l,'start',82*60000),false);
  assert.equal(L.clock(l,'reopen',83*60000),true);
  assert.equal(l.period,2);
  assert.equal(L.elapsed(l,90*60000),35*60000);
});

test('쿼터 사이 쉬는 동안에는 시작할 때까지 시계가 멈춘다',()=>{
  for (const count of [3,4]) {
    const l=L.create('8');
    l.count=count;
    l.minutes=13;
    for(let i=0;i<count;i++){
      const at=i*20*60000;
      assert.equal(L.label(l),(i+1)+'Q');
      assert.equal(L.clock(l,'start',at),true);
      assert.equal(L.stamp(l,at).min,String(13*i+1));
      L.clock(l,'end',at+780000);
      assert.equal(l.status,i+1===count?'finished':'break');
    }
  }
});

test('여러 교체를 미리 준비하고 중복과 재실행을 막는다. 선발 원본은 그대로 남는다',()=>{
  const l=L.create('11'),players=['a','b','c','d'];
  l.starters=['b','a',''];
  const a={id:'1',out:'a',in:'c'},b={id:'2',out:'b',in:'d'};
  assert.ok(L.prepare(l,a,players));
  assert.ok(!L.prepare(l,{out:'b',in:'c'},players));
  assert.ok(!L.prepare(l,{out:'a',in:'d'},players));
  assert.ok(!L.prepare(l,{out:'b',in:'a'},players));
  assert.ok(!L.prepare(l,{out:'b',in:'missing'},players));
  assert.ok(L.prepare(l,b,players));
  assert.ok(!L.execute(l,'1',players,10));
  assert.deepEqual(L.lineup(l,l.starters),l.starters);
  L.clock(l,'start',1100);
  assert.ok(!L.execute(l,'1',['a','b'],3200));
  assert.ok(L.execute(l,'1',players,10300));
  assert.ok(!L.execute(l,'1',players,10400));
  assert.equal(l.changes[0].seconds,9);
  assert.deepEqual(L.lineup(l,l.starters),['b','c','']);
  L.clock(l,'end',45000);
  assert.ok(L.execute(l,'2',players,63000));
  assert.equal(l.changes[1].period,2);
  assert.equal(l.changes[1].seconds,0);
  assert.deepEqual(L.lineup(l,l.starters),['d','c','']);
  assert.deepEqual(l.starters,['b','a','']);
});

test('기존 점수는 시간 미상으로 전환하고 기록이 있는 경우 중복 추가하지 않는다',()=>{
  const m={scoreUs:'2',scoreThem:'1'};
  assert.deepEqual(L.carry(m).map(g=>[g.side,g.min]),[['us',''],['us',''],['them','']]);
  assert.deepEqual(L.carry({...m,goals:[{side:'us'}]}),[]);
  assert.equal(L.carry({...m,scoreUs:'?' }),null);
  assert.equal(home.describe(m,'live').stage,'live');
});

test('상대 배치는 분석 원본을 바꾸지 않고 경계 안에서 이동한다',()=>{
  const forms={pair:[[6,50],[40,65]]},slots={pair:[['GK',1],['ST',9]]};
  const team=L.layout('pair',forms,slots,false),other=L.layout('pair',forms,slots,true);
  assert.ok(team[0].x<team[1].x && other[0].x>other[1].x);
  assert.deepEqual(L.point(-1,108),{x:5,y:93});
  assert.equal(team[1].x+other[1].x,100);
  assert.equal(team[1].y+other[1].y,100);
  assert.deepEqual(forms.pair,[[6,50],[40,65]]);
});

const F=require('../studio/match-formats.js');
const P=require('../studio/board-phone-board.js');
test('11·8·풋살·팀별 인원과 모든 자유 대형의 인원 및 좌표',()=>{
  assert.deepEqual(F.sizes({},'11'),{us:11,them:11});
  assert.deepEqual(F.sizes({},'8'),{us:8,them:8});
  assert.deepEqual(F.sizes({},'futsal'),{us:5,them:5});
  assert.deepEqual(F.sizes({fmtCounts:{us:6,them:7}},'custom'),{us:6,them:7});
  assert.deepEqual(F.sizes({fmtCounts:{us:0,them:7}},'custom'),{us:11,them:11});
  const forms={}, slots={};
  F.extend(forms,slots);
  for(let n=1;n<=22;n++){
    if(n===11)continue;
    const keys=F.formsFor(n,forms,slots);
    assert.ok(keys.length);
    for(const key of keys){
      const tokens=L.layout(key,forms,slots,false);
      assert.equal(tokens.length,n);
      assert.equal(new Set(tokens.map(p=>p.x+','+p.y)).size,n);
      assert.ok(tokens.every(p=>p.x>=5 && p.x<=95 && p.y>=7 && p.y<=93));
    }
  }
});
test('세트피스 4종은 좌우가 대칭이고 시계와 등번호는 공유한다',()=>{
  const l=L.create('futsal');
  assert.equal(l.minutes,20);
  const forms={}, slots={}; F.formsFor(5,forms,slots);
  const pos={coords:L.layout('121',forms,slots,false),opp:L.layout('121',forms,slots,true),form:'121'};
  L.clock(l,'start',100);
  const balls=new Set();
  for(const phase of Object.keys(L.phases).filter(L.setPiece)){
    assert.ok(L.switchPhase(l,phase,pos));
    balls.add(l.ball.x+','+l.ball.y);
    assert.equal(l.home.length,5);
    assert.equal(l.opp.length,5);
    assert.ok(l.home[0].x<l.opp[0].x);
    assert.equal(l.since,100);
  }
  assert.equal(balls.size,4);
  const opp=l.opp.map(t=>({...t,num:'9'}));
  L.switchPhase(l,'attack',{...pos,opp});
  assert.ok(l.opp.every(p=>p.num==='9'));
  assert.equal(l.ball,undefined);
  assert.equal(l.form,'121');
});
test('큰 인원의 보드도 마지막 선수까지 작전판으로 저장한다',()=>{
  const players=Array.from({length:44},(_,i)=>({team:i<22?'us':'op',num:String(i+1),name:'A',x:20+i,y:50}));
  const item=L.vaultItem(P,{at:99,name:'test',players,fmt:'custom',size:2,format:'22v22',portrait:true});
  assert.equal(item.snap.players.length,44);
  assert.equal(item.snap.players.at(-1).num,'44');
  assert.equal(item.snap.tokenScale,0.69);
  assert.equal(item.phone,undefined);
  assert.equal(item.snap.orientation,'v');
});
