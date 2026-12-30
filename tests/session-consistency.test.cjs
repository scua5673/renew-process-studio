const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const window={PSTeamAudience:require('../studio/team-audience.js')};
for(const key of ['session-players','session-composer']){
  vm.runInNewContext(fs.readFileSync(require.resolve('../studio/'+key+'.js'),'utf8'),{window});
}
const {goal,roster}=window.PSSessionPlayers;
const {stage,apply}=window.PSComposer;
test('기존 계획 시간과 직접 수정한 목표, 미설정 세션 구분',()=>{
  assert.equal(goal({planMinutes:90,sessionPlan:{status:{a:'out'}}}),90);
  assert.equal(goal({planMinutes:90,sessionPlan:{goal:75}}),75);
  assert.equal(goal({planMinutes:90,sessionPlan:{goal:'잘못된 값'}}),90);
  assert.equal(goal({planMinutes:720}),720);
  assert.equal(goal({planMinutes:90,sessionPlan:{goal:1441}}),90);
  assert.equal(goal({}),60);
});
test('미래 세션에서 참여 예측이 없어도 해당 조의 기존 상태를 읽는다',()=>{
  const players=[{id:'1',name:'가상',grp:'A',status:'rest'},{id:'2',name:'가상',grp:'B'}];
  const list=roster({players},'2099-01-01','오전',{grp:'A'},null);
  assert.equal(list.length,1);
  assert.equal(list[0].status,'rest');
});
test('조와 학년을 먼저 필터링하고 선택 세션의 상태만 적용',()=>{
  const players=Array.from({length:18},(_,i)=>({name:'가상',id:String(i),grp:i<12?'A':'B',schoolYear:i<8?'1':'2'}));
  const raw={players},before=JSON.stringify(raw);
  const get=(tr,day)=>roster(raw,'2026-12-30','오전',tr,null,day);
  const status={'0':'out','1':'out','14':'ok'};
  const team=get({grp:['A'],sessionPlan:{status}});
  assert.equal(team.length,12);
  assert.equal(team.filter(p=>p.status==='ok').length,10);
  assert.equal(get({grp:['A','B'],schoolYears:['2']}).length,10);
  assert.equal(get({grp:['A'],schoolYears:['2']}).length,4);
  assert.equal(get({}, {grp:'B'}).length,6);
  assert.equal(get({}).length,18);
  assert.equal(JSON.stringify(raw),before);
});
test('이전 세션 훈련명 해석, 명시한 단계 우선, 복사 원본 유지',()=>{
  for(const title of ['워밍업','웜업','Warm-up','준비 운동'])assert.equal(stage(title),0);
  assert.equal(stage('쿨다운'),2);
  assert.equal(stage('워밍업',{trainingPlan:{stage:1}}),1);
  const b={trains:[],trainData:[],trainSlot:[],trainThemes:[]};
  const row={name:'볼 돌리기',stage:0,data:{minutes:10,trainingPlan:{stage:1,id:4}}};
  apply(b,{slot:'b'},{plan:90,topic:'',rows:[row]});
  assert.equal(b.trainData[0].trainingPlan.stage,0);
  assert.equal(b.trainData[0].trainingPlan.id,4);
  assert.equal(row.data.trainingPlan.stage,1);
});

test('오늘과 훈련 구성은 주 포지션 기준으로 한 번씩 세고 미분류를 보존한다',()=>{
  const names=['골키퍼','왼쪽 풀백','RCB','윙백','수비형 미드필더','오른쪽 윙','CF','기타','미지정'];
  const positions=names.map((name,i)=>({id:'p'+i,name}));
  const players=positions.map(({id},i)=>({id:'v'+i,posId:id,name:'가상 '+i,grp:'A팀',subPosIds:['p0','p6']}));
  players.push({id:'none',name:'가상 선수',grp:'A팀'}, {id:'other',name:'다른 조',grp:'B팀',posId:'p0'});
  const raw={players,positions,meta:{posAbbr:{p7:'LM'}}},before=JSON.stringify(raw);
  const session={grp:['A팀'],sessionPlan:{status:{v2:'out',v6:'rehab'}}};
  const people=roster(raw,'2026-12-30','오전',session,null);
  const byLine=window.PSSessionPlayers.groups(people);
  assert.deepEqual(Object.fromEntries(byLine.map(r=>[r.key,Array.from(r.players,p=>p.id)])),{
    GK:['v0'],DF:['v1','v3'],MF:['v4','v7'],FW:['v5'],ETC:['v8','none']
  });
  assert.equal(people[0].gk,true);
  assert.equal(people[1].code,'LB');
  assert.equal(people[5].code,'RW');
  assert.equal(JSON.stringify(raw),before);
});
test('훈련 가능한 선수가 없을 때에도 네 포지션의 0명을 확인할 수 있다',()=>{
  const rows=window.PSSessionPlayers.groups([{line:'MF',status:'injury'},{line:'ETC',status:'rest'}]);
  assert.deepEqual(Array.from(rows,r=>[r.key,r.players.length]),[['GK',0],['DF',0],['MF',0],['FW',0]]);
});
