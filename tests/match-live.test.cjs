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

test('네 코너의 인스윙·아웃스윙 방향과 키커 발을 맞추고, 편집 가능한 패스선으로 보존한다',()=>{
  for (const phase of Object.keys(L.phases).filter(L.setPiece)) {
    const defend=phase.startsWith('defense'), left=phase.endsWith('Left');
    for (const swing of ['in','out']) {
      const l={phase,ball:L.cornerPoint(phase,97,4),corner:{swing,bend:3,aim:'near'}};
      const kick=L.delivery(l), inward=swing==='in';
      assert.equal(kick.rightFoot,(left!==defend)===inward);
      assert.equal(kick.end.x,defend?9:91);
      assert.equal(kick.end.y,left?40:60);
      const mid=(kick.start.x+kick.end.x)/2;
      assert.equal(kick.control.x<mid,inward!==defend);
      const bends=[1,2,3,4,5].map(bend=>Math.abs(L.delivery({...l,corner:{...l.corner,bend}}).control.x-mid));
      assert.ok(bends.every((b,i)=>!i || b>bends[i-1]));
      const item=L.vaultItem(P,{fmt:'11',players:[],format:'11 대 11',ball:l.ball,kick});
      const [curve]=item.snap.drawings;
      assert.equal(curve.type,'pass');
      assert.equal(curve.liveCorner,true);
      assert.equal(curve.pts.length,3);
      assert.deepEqual(curve.pts[0],item.snap.ball);
      assert.equal(curve.pts[2].x<(curve.pts[0].x+curve.pts[1].x)/2,inward!==defend);
      for (let i=0;i<=100;i++) {
        const t=i/100;
        const x=(1-t)**2*kick.start.x+2*(1-t)*t*kick.control.x+t*t*kick.end.x;
        assert.ok(x>=0 && x<=100);
      }
      l.corner.swing='off';
      assert.equal(L.delivery(l),null);
    }
  }
});
test('프로세스 보드의 그림과 도구는 상황별로 보존하고 새 선발은 같은 자리에 반영한다',()=>{
  const players=[{name:'교체 선수',team:'us',num:'20',x:55,y:35}];
  const process={players:[{id:1,name:'선발',color:'red'}],drawings:[{type:'run',pts:[{x:200,y:220},{x:400,y:200}]}],equipment:[{team:'cone',id:1000,x:20,y:30}],pitchTheme:'grass',orientation:'h'};
  const l={phase:'attack',process},pos={coords:players,opp:[],form:''};
  L.switchPhase(l,'defenseLeft',pos);
  assert.equal(l.process,undefined);
  L.switchPhase(l,'attack',pos);
  const {snap}=L.vaultItem(P,{fmt:'11',format:'11 대 11',players,process:l.process});
  assert.deepEqual(snap.drawings,process.drawings);
  assert.deepEqual(snap.equipment,process.equipment);
  assert.equal(snap.players[0].name,'교체 선수');
  assert.equal(snap.players[0].color,'red');
  assert.equal(process.players[0].name,'선발');
});

test('세트피스는 골문 쪽 반 코트로 열고 코너 바깥 좌표와 각 상황의 보기 범위를 저장한다',()=>{
  const tokens=Array.from({length:11},(_,i)=>({x:40,y:i*8,num:String(i+1)}));
  const pos={coords:tokens,opp:tokens,form:'442'},l=L.create('11');
  assert.equal(L.halfCourt(l),false);
  for (const phase of Object.keys(L.phases).filter(L.setPiece)) {
    assert.ok(L.switchPhase(l,phase,pos));
    assert.equal(L.halfCourt(l),true);
    const attacking=phase.startsWith('attack');
    const kicker=(attacking?l.home:l.opp).at(-1);
    assert.ok(phase.endsWith('Right') ? kicker.y>100 : kicker.y<0);
    const outside=L.livePoint(phase,attacking?104:-4,kicker.y);
    const scene={phase,fmt:'11',format:'11 대 11',players:[{team:'us',...outside}],ball:l.ball};
    const snap=L.vaultItem(P,scene).snap;
    assert.equal(snap.pitchView,'half');
    assert.equal(snap.namePos,'below');
    assert.equal(snap.pvSide,attacking?'opp':'own');
    assert.equal(snap.orientation,'v');
    assert.ok(attacking ? snap.players[0].x>1080 : snap.players[0].x<30);
    assert.equal(L.vaultItem(P,{...scene,fullCourt:true}).snap.pitchView,'full');
    l.fullCourt=phase==='attackLeft';
  }
  L.switchPhase(l,'attackLeft',pos);
  assert.equal(L.halfCourt(l),false);
  L.switchPhase(l,'defenseLeft',pos);
  assert.equal(L.halfCourt(l),true);
});
test('11인제·8인제·풋살의 반 코트와 골라인 밖 이동 범위는 좌우 대칭이다',()=>{
  const pitch=require('../studio/match-live-pitch.js');
  for (const [PW,PH] of [[1050,680],[650,480],[400,200]]) {
    const r={CX:555,CY:370,PW,PH,L:555-PW/2,R:555+PW/2,T:370-PH/2,B:370+PH/2};
    const left=pitch.bounds(r,false,false,true,false,true);
    const right=pitch.bounds(r,false,false,true,true,true);
    assert.ok(Math.abs(left[0]+right[0]+left[2]-1110)<.01);
    assert.ok(left[2]<PW && left[3]>PH && left[0]<r.L);
    const vertical=pitch.bounds(r,true,false,true,true,true);
    assert.ok(Math.abs(vertical[1]-left[0])<.01);
    const [x,y,w,h]=pitch.limits(r,true,true);
    assert.ok(x===555 && x+w>r.R && y<r.T && y+h>r.B);
  }
});

test('겹친 선수는 항상 우리 팀이 앞에 보이고 명단과 같은 팀 안의 순서는 유지한다',()=>{
  const pitch=require('../studio/match-live-pitch.js');
  const players=[{id:1,team:'blue',z:3},{id:2,team:'red',z:6},{id:3,team:'blue',z:1},{id:4,team:'red'}];
  pitch.homeOnTop(players);
  assert.deepEqual(players.map(p=>p.id),[1,2,3,4]);
  assert.deepEqual(players.slice().sort((a,b)=>a.z-b.z).map(p=>p.id),[2,4,3,1]);
  players[1].z=99;
  pitch.homeOnTop(players);
  assert.ok(players[2].z>players[1].z);
  const item=L.vaultItem(P,{fmt:'11',format:'11 대 11',players:[{team:'us',num:'7',x:43,y:32},{team:'op',num:'2',x:43,y:32}]});
  assert.ok(item.snap.players[0].z>item.snap.players[1].z);
  const svg=P.docSVG(P.docFrom(item),P.SPECS['11']);
  assert.ok(svg.indexOf('data-id="1"')>svg.indexOf('data-id="2"'));
});

test('예전 수비 세트피스의 자동 이름표만 바로잡고 좌표와 이후 직접 선택한 위치는 보존한다',()=>{
  const {setPieceNames}=require('../studio/match-live-pitch.js');
  const old={livePitch:'set',namePos:'above',pvSide:'own',players:[{id:1,x:88,y:370,pos:'GK'}]};
  const restored=setPieceNames(old);
  assert.equal(restored.namePos,'below');
  assert.equal(old.namePos,'above');
  assert.deepEqual(restored.players,old.players);
  assert.equal(setPieceNames({...restored,namePos:'above'}).namePos,'above');
  assert.equal(setPieceNames({...old,pvSide:'opp'}).namePos,'above');
});

test('교체 뒤의 골은 득점 순간의 명단과 시각을 보존하고 같은 선수의 자기 도움을 막는다',()=>{
  const l=L.create('8'),m={goals:[]};
  l.starters=['a','b'];l.changes=[{out:'b',in:'c'}];
  L.clock(l,'start',100);
  L.goal(m,l,'us',4100,'goal');
  const g=m.goals[0],a={id:'a',name:'동명이인'},c={id:'c',name:'동명이인'};
  l.changes.push({out:'c',in:'d'});
  assert.deepEqual(g.live.on,['a','c']);
  assert.ok(L.credit(g,'who',c));
  assert.equal(L.credit(g,'assist',c),false);
  assert.ok(L.credit(g,'assist',a));
  assert.equal(L.credit(g,'who',a),false);
  assert.equal(g.whoId,'c');assert.equal(g.assistId,'a');
  L.credit(g,'assist',null,true);
  assert.equal(g.assistNone,true);assert.equal(g.assistId,undefined);
  L.credit(g,'assist',a);
  assert.equal(g.assistNone,undefined);
  assert.equal(g.live.seconds,4);
  assert.equal(L.credit({side:'them'},'who',c),false);
  assert.equal(L.credit({side:'us',who:a.name},'assist',a),false);
});

test('실점 당시 번호를 보존하며 상대 득점자와 도움에 우리 팀 ID를 붙이지 않는다',()=>{
  const l=L.create('futsal'),m={goals:[]};
  l.opp=[{num:0},{num:'27'},{num:'8'},{num:'08'},{num:'GK'}];
  L.clock(l,'start',100);
  L.goal(m,l,'them',122100,'away');
  const g=m.goals[0];
  l.opp[1].num='9';
  assert.deepEqual(g.live.numbers,['0','8','27']);
  assert.ok(L.credit(g,'who',{id:'player',num:27}));
  for(const num of ['027','27','x','1234','-1','1.2','']) assert.equal(L.credit(g,'assist',{num}),false);
  assert.ok(L.credit(g,'assist',{num:'100'}));
  assert.equal(L.credit(g,'who',{num:'100'}),false);
  assert.deepEqual([g.who,g.assist,g.whoId,g.assistId],['27','100',undefined,undefined]);
  L.credit(g,'assist',null,true);
  assert.equal(g.assistNone,true);
  L.credit(g,'assist',{num:'0'});
  assert.equal(g.assist,'0');
  assert.equal(g.assistNone,undefined);
  assert.equal(g.live.seconds,122);
});

test('2D 골대는 양쪽 포스트에서 바깥으로만 뻗고 규격별 깊이와 폭을 유지한다',()=>{
  const pitch=require('../studio/match-live-pitch.js');
  for(const [depth,height] of [[2,7.32],[1.5,5.7],[1,3]]) for(const side of [-1,1]){
    const goal=pitch.goal(5,34,side,depth,height);
    const [,dx,dy]=goal.match(/scale\((\S+) ([^)]+)\)/);
    assert.ok(Math.abs(+dx*28-depth*side)<1e-9 && Math.abs(+dy*100-height)<1e-9);
    assert.match(goal,/class="pitch-goal-frame" d="M0 -50H28V50H0"/);
  }
});
