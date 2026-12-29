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
