'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {project}=require('../studio/weekly-notice-data.js');
const audience=require('../studio/team-audience.js');
const vacation=require('../studio/schedule-vacation.js');
const storage=fs.readFileSync(require.resolve('../studio/storage.js'),'utf8');
function part(a,b){return storage.slice(storage.indexOf(a),storage.indexOf(b,storage.indexOf(a)));}
const schedule=vm.runInNewContext(part('function hasMatch(day)','var seq=')+
  part('function groupKind(day,grp)','function effectiveDoc(d)')+
  '({groupDay,groupKind,groupList,hasMatch,dayKind,sessionActive,effectiveDay})');
function options(days,extra={}) {
  return {schedule,audience,vacation,group:'',years:[],common:false,label:g=>g==='A'?'U15':g,
    dateOf:i=>new Date(2027,0,4+i),wk:-1,
    week:Array.from({length:7},(_,i)=>days[i]||{rest:true,trainings:[]}),...extra};
}
test('selected week across years, multiple sessions, no private fields, no mutations',()=>{
  const input=options([{note:'secret',trainings:[
    {time:'17:00',place:'동쪽',players:['secret'],rpe:7,aims:'secret'},
    {time:'9:15',place:'서쪽',note:'secret',slot:'slot-1'}],
    board:{trains:['secret'],meets:['secret','secret'],meetSlot:['slot-1','slot-1']}},
    {off:true},{off:true,vac:true},{board:{sched:'훈련',time:'16:00',place:'구장',theme:'secret'}}]);
  const before=JSON.stringify(input),out=project(input);
  assert.deepEqual([out.start,out.end,out.scope],['2026-12-28','2027-01-03','전체']);
  assert.deepEqual(out.days[0].events.map(e=>[e.time,e.title,e.place]),[['09:15','팀 훈련','서쪽'],['17:00','팀 훈련','동쪽'],['','미팅','']]);
  assert.deepEqual(out.days.slice(1).map(d=>d.events[0]?.title),['휴식','휴가','훈련 예정',undefined,undefined,undefined]);
  assert.doesNotMatch(JSON.stringify(out),/secret|rpe|players|slot-1/);
  assert.equal(JSON.stringify(input),before);
});
test('team, grade, common and group overrides filter sessions and their meetings',()=>{
  const input=options([{trainings:[
    {grp:['A','B'],time:'15:00',schoolYears:['1']},{grp:'A',slot:'x',schoolYears:['2'],time:'16:00'},
    {grp:'B',time:'17:00'},{time:'18:00'}],board:{meets:['secret'],meetSlot:['x'],meet:'secret'}},
    {groupKinds:{A:'OFF'},vacGrp:{A:1},trainings:[{grp:'A'}]},
    {groupKinds:{B:'훈련'}},
    {grp:'B',board:{sched:'훈련',trains:['secret'],place:'secret'}},
    {grp:'A',trainings:[{schoolYears:['2']}],board:{sched:'훈련',trains:['secret']}}],
    {group:'A',years:['1']});
  const out=project(input);
  assert.equal(out.scope,'U15 · 1학년');
  assert.deepEqual(out.days.flatMap(d=>d.events.map(e=>e.time||e.title)),['15:00','휴가']);
  assert.deepEqual(project({...input,common:true}).days[0].events.map(e=>e.time),['15:00','18:00']);
});
test('multiple fixtures preserve correct kickoff and exact venue after promotion',()=>{
  const input=options([{match:{grp:'B',opp:'secret',time:'11:00'},board:{time:'11:00',opp:'secret'},
    matchAdd:[{grp:'A',opp:'동부'},{grp:'A',opp:'서부',time:'13:00',mid:'extra'}]}],
    {group:'A',matchDocs:[{sourceId:'schedx:extra',date:'2026-12-28',opponent:'서부',venue:'경기장'}]});
  assert.deepEqual(project(input).days[0].events.map(e=>[e.title,e.time,e.place]),
    [['경기 vs 서부','13:00','경기장'],['경기 vs 동부','','']]);
});
test('malformed filters stop generation',()=>{
  assert.throws(()=>project(options([],{years:['bad']})));
  assert.throws(()=>project(options([{trainings:[{grp:{}}]}])));
  assert.throws(()=>project(options([],{schedule:{}})));
});
test('classic script reads lexical wk and week bindings',()=>{
  const context={...options([{board:{sched:'경기',time:'9:00',opp:'가상팀'}}]),window:{}};
  const src=fs.readFileSync(require.resolve('../studio/weekly-notice-data.js'),'utf8');
  vm.runInNewContext('let wk=-1, week=rows;'+src,Object.assign(context,{rows:context.week,
    __schedYears:[],__schedGrp:'',schedGrpWithCommon:()=>false,schedGroupLabel:context.label,
    wkbdMatchDoc:()=>null,PSSchedule:schedule,PSTeamAudience:audience,PSVac:vacation}));
  assert.equal(context.window.PSWeeklyNoticeData.read().days[0].events[0].time,'09:00');
});
test('meeting exports only a strict 24-hour prefix, never free text',()=>{
  const out=project(options([{meeting:'15:30 영상 미팅'}, {board:{meet:'9:30 secret'}},
    {board:{meets:['25:30 secret','09:30 secret','10:30secret']}}, {meeting:'secret 18:00'}]));
  assert.deepEqual(out.days.flatMap(d=>d.events.map(e=>e.time)),['15:30','','09:30','','']);
  assert.doesNotMatch(JSON.stringify(out),/secret|영상/);
});
test('a team can train on an otherwise OFF day; resting teams leave a multi-team session',()=>{
  const days=project(options([
    {off:true,board:{sched:'OFF'},groupKinds:{A:'훈련'},trainings:[{grp:['A'],time:'16:00'}]},
    {board:{sched:'훈련'},groupKinds:{B:'OFF'},trainings:[{grp:['A','B'],time:'16:00'}]},
    {groupKinds:{A:'훈련'}},
    {groupKinds:{A:'OFF'},vacGrp:{A:1}},
    {groupKinds:{A:'훈련',B:'OFF'},trainings:[{grp:'A',schoolYears:['2']}]}
  ],{years:['1']})).days;
  const rows=i=>days[i].events.map(e=>[e.title,e.time,e.audience]);
  assert.deepEqual(rows(0),[['팀 훈련','16:00','U15'],['휴식','','U15 제외']]);
  assert.deepEqual(rows(1),[['팀 훈련','16:00','U15'],['휴식','','B']]);
  assert.deepEqual(rows(2),[['훈련 예정','','U15']]);
  assert.deepEqual(rows(3),[['휴가','','U15']]);
  assert.deepEqual(rows(4),[['휴식','','B']]);
});
test('group plans cannot inherit a match kickoff or venue; grade-filtered matches never inherit the primary time',()=>{
  const input=options([{groupKinds:{A:'훈련'},board:{sched:'경기',time:'15:00',place:'secret'},match:{grp:['B'],opp:'secret'}},
    {board:{sched:'경기',time:'17:00'},match:{grp:'A',schoolYears:['2'],opp:'secret'},matchAdd:[{grp:'A',schoolYears:['1'],opp:'동부'}]}],
    {group:'A',common:true,years:['1']});
  const out=project(input);
  assert.deepEqual(out.days.flatMap(d=>d.events.map(e=>[e.title,e.time,e.place])),[['훈련 예정','',''],['경기 vs 동부','','']]);
  assert.doesNotMatch(JSON.stringify(out),/secret/);
});
test('deleting a final session leaves a tentative plan and no old match time',()=>{
  const {days}=project(options([
    {trainings:[],board:{sched:'훈련',theme:'',trains:[],warms:[],meets:[],libs:[],time:'17:00',place:'old'}},
    {board:{sched:'훈련',trains:['secret'],time:'16:00',place:'구장'}}
  ]));
  assert.deepEqual(days.flatMap(d=>d.events.map(e=>[e.title,e.time,e.place])),
    [['훈련 예정','',''],['팀 훈련','','구장']]);
});
test('venues require unique primary and extra source links when opponents and dates coincide',()=>{
  const day={mid:'one',match:{opp:'동부'},matchAdd:[{opp:'동부',mid:'two'},{opp:'동부'},{opp:'동부',mid:'duplicate'}]};
  const matchDocs=['schedx:two','sched:one','schedx:duplicate','schedx:duplicate'].map((sourceId,i)=>({
    sourceId,date:'2026-12-28',opponent:'동부',venue:'구장'+i
  }));
  assert.deepEqual(project(options([day],{matchDocs})).days[0].events.map(e=>e.place),['구장1','구장0','','']);
});
