const test=require('node:test');
const assert=require('node:assert/strict');
const API=require('../studio/board-scout-import.js');
const S=require('../studio/scouting-store.js');
const L=require('../studio/team-load.js');
function source(){return S.reconcile(null,{v:1,players:[
 {id:'p1',dbId:'one',name:'후보 하나',num:0,club:'프로세스FC',posId:'lw',scoutSt:'go'},
 {id:'p2',dbId:'one',name:'옛 이름',posId:'cm',scoutSt:'signed'},
 {id:'p3',name:'삭제 후보',posId:'cm'},
 {id:'p4',name:'숨긴 후보',_scoutHidden:true},
 {id:'p5',name:'복원 후보',_scoutMove:{at:300}},
 {id:'p6',name:'보관 후보'}]});}
const team={positions:[{id:'lw',name:'LW'},{id:'cm',name:'CM'}],meta:{posAbbr:{cm:'LCM'}}};
test('current canonical candidates appear once, with positions/stages and deletion rules preserved',()=>{
 const d=source();S.archive(d,'target:p6',100,{at:100,id:'archive'});
 d.scoutRegistry.candidates['db:unplaced']={id:'db:unplaced',info:{name:'미배치 후보'},source:{pos:['RW']}};
 const before=JSON.stringify(d),r=API.rows(d,team,{p3:200,p5:200},S,L.code);
 assert.deepEqual(r.map(p=>p.name),['후보 하나','복원 후보','미배치 후보']);
 assert.deepEqual(r[0].positions,['LW','LCM']);assert.equal(r[0].status,'mixed');assert.equal(r[0].no,'0');
 assert.equal(r[2].pos,'RW');assert.equal(JSON.stringify(d),before);
 assert.deepEqual(Object.keys(r[0]).sort(),['club','id','name','no','pos','positions','status'].sort(),'private notes, assessments, photos are never projected onto board data');
});
test('search, stage and any of a candidate’s positions can narrow the roster',()=>{
 const r=API.rows(source(),team,{},S,L.code);
 assert.equal(API.filter(r,'프로세스FC 0','mixed','LCM').length,1);
 assert.equal(API.filter(r,'프로세스FC','go','').length,0);
 assert.equal(API.filter(r,'없는 이름','','').length,0);
});
function win(){
 const raw={'cs_scout_targets_v1':JSON.stringify(source()),scout_tool_v1:JSON.stringify(team),cs_player_del_v1:'{}'};
 let permitted=true;const w={localStorage:{getItem:k=>raw[k]??null},storage:{get:async k=>raw[k]?{value:raw[k]}:null},PSStorage:{sharedReady:async()=>{},sharedVerified:async(k,v)=>{assert.equal(raw[k],v);}},PSScoutStore:{createClient:()=>({prepare:async()=>{if(!permitted)throw Error('denied');return JSON.parse(raw.cs_scout_targets_v1);},check:()=>{if(!permitted)throw Error('changed');}})}};
 return {w,raw,deny:()=>{permitted=false;}};
}
test('a prepared import rejects changes of permission, team roster or tombstones',async()=>{
 for(const key of ['scout_tool_v1','cs_player_del_v1']){const f=win(),r=await API.read(f.w);r.check();f.raw[key]='{} ';assert.throws(r.check,/명단이 바뀌/);}
 const f=win(),r=await API.read(f.w);f.deny();assert.throws(r.check,/changed/);await assert.rejects(API.read(f.w),/denied/);
});
test('durable-read failures and absent-mirror disagreements cannot produce an import',async()=>{
 const f=win();f.w.PSStorage.sharedVerified=async()=>{throw Error('durable mismatch');};await assert.rejects(API.read(f.w),/mismatch/);
 const g=win();delete g.raw.scout_tool_v1;g.w.storage.get=async()=>({value:'{"players":[]}'});await assert.rejects(API.read(g.w),/다시 불러/);
});
test('team rows preserve custom groups and zero numbers while excluding candidates and deleted players',()=>{
 const source={...team,meta:{...team.meta,grpLabels:{academy:'육성반'}},players:[{id:'a',name:'선수',num:0,posId:'cm',grp:'academy',status:'rehab',memo:'비공개 메모'},{id:'b',name:'삭제 선수'},{id:'c',name:'후보',type:'target'}]};
 const before=JSON.stringify(source),r=API.teamRows(source,{b:123},L.code);
 assert.equal(r.length,1);assert.equal(r[0].club,'육성반');assert.equal(r[0].no,'0');assert.equal(r[0].pos,'LCM');assert.equal(r[0].memo,undefined);assert.equal(JSON.stringify(source),before);
});
test('training counts distinguish availability from scouting stage',()=>{
 assert.deepEqual(API.trainingCounts([{pos:'GK',status:'go'},{pos:'CM'},{pos:'GK',availability:'rehab'},{pos:'LW',availability:'injury'},{pos:'CF',availability:'rest'}]),{gk:1,field:1,rehab:1,out:2});
});
test('team context rejects a changed owner and player role without requiring scouting authority',async()=>{
 const f=win();Object.assign(f.raw,{ps_sync_session:'{"uid":"u"}',ps_active_ws:'team',ps_cache_owner_v1:'{"uid":"u","wid":"team"}',ps_ws_list:'[{"id":"team","kind":"team"}]'});f.w.PSSync={dataUnlocked:()=>true};f.w.PSPerms={role:()=> 'staff'};
 const r=await API.read(f.w,'team');r.check();f.w.PSPerms.role=()=> 'player';assert.throws(r.check,/권한/);f.w.PSPerms.role=()=> 'staff';f.raw.ps_active_ws='another';assert.throws(r.check,/권한/);
});
/* 3.312 — 조건 칩 · 그날 상태 · 기기 기억 */
const P=require('../studio/participation.js');
test('day state follows the availability model — today is the current status, a future day its covering record or run, else current',()=>{
 const meta={participationDays:{'2026-11-18':{vp5:{s:'out',kind:'train',at:1,n:'개인 사정'}}},statusRuns:{vp6:[{s:'injury',from:'2026-11-17',to:'2026-11-22'}]}};
 const row=id=>({id,availability:'ok',until:''});
 assert.deepEqual(API.dayState(meta,row('vp5'),'2026-11-18','2026-11-17',P),{s:'out',label:'불참',note:'개인 사정'});
 assert.equal(API.dayState(meta,row('vp6'),'2026-11-18','2026-11-17',P).s,'injury');
 assert.equal(API.dayState(meta,row('vp6'),'2026-11-17','2026-11-17',P).s,'ok','today: current availability wins over a run');
 assert.equal(API.dayState(meta,{id:'vp7',availability:'rest',until:'2026-11-10'},'2026-11-17','2026-11-17',P).s,'ok','an expired daily state is available again');
 assert.equal(API.dayState(meta,{id:'vp8',availability:'rehab'},'2026-11-18','2026-11-17',P).s,'rehab','future day without record: current status');
 assert.equal(API.dayState(meta,{id:'vp8',availability:'rehab'},'2026-11-18','2026-11-17',null).s,'rehab','no participation module: current status');
 assert.equal(API.dayState(meta,{id:'vp9',availability:'weird'},'2026-11-17','2026-11-17',P).s,'ok','unknown status reads as available');
});
test('conditions narrow the pool and decide the default checks; training counts split chosen and left-out players',()=>{
 const list=[
  {id:'a',name:'가',pos:'GK',positions:['GK'],status:'A팀',year:'1',availability:'ok',kind:'team'},
  {id:'b',name:'나',pos:'CB',positions:['CB'],status:'A팀',year:'2',availability:'injury',kind:'team'},
  {id:'c',name:'다',pos:'CM',positions:['CM'],status:'B팀',year:'1',availability:'rehab',kind:'team'},
  {id:'d',name:'라',pos:'CF',positions:['CF'],status:'',year:'',availability:'ok',kind:'team'},
  {id:'e',name:'마',pos:'CF',positions:['CF'],status:'go',kind:'scout',availability:'ok'}];
 const base={src:'team',grp:'',stage:'',avail:'ok',pos:'',years:[]},ids=l=>l.map(p=>p.id);
 assert.deepEqual(ids(API.select(list,base).on),['a','d']);assert.equal(API.select(list,base).off,2);
 assert.deepEqual(ids(API.pool(list,{...base,grp:'A팀'})),['a','b']);
 assert.deepEqual(ids(API.pool(list,{...base,grp:'__none'})),['d']);
 assert.deepEqual(ids(API.pool(list,{...base,years:['1']})),['a','c']);
 assert.deepEqual(ids(API.pool(list,{...base,pos:'GK'})),['a']);
 assert.deepEqual(ids(API.pool(list,{...base,pos:'FIELD',src:'both'})),['b','c','d','e']);
 assert.deepEqual(API.pool(list,{...base,src:'scout',stage:'rep'}),[]);
 assert.deepEqual(ids(API.pool(list,{...base,src:'scout',stage:'go'})),['e']);
 assert.deepEqual(ids(API.select(list,{...base,src:'both',avail:'all'}).on),['a','b','c','d','e']);
 assert.deepEqual(API.poolCounts(API.pool(list,base),new Set(['a','d'])),{gk:1,field:1,rehab:1,out:1});
 assert.deepEqual(API.poolCounts(API.pool(list,base),new Set(['a','b'])),{gk:1,field:0,rehab:1,out:2},'a hand-checked injured player and an unchecked healthy one are both out');
 assert.deepEqual(API.groupsOf(list),['A팀','B팀','__none']);assert.deepEqual(API.yearsOf(list),['1','2']);
});
test('device memory keeps only known condition values',()=>{
 assert.deepEqual(API.memory(null),{src:'team',grp:'',stage:'',avail:'ok',pos:'',years:[]});
 assert.deepEqual(API.memory('{"src":"both","grp":"A팀","avail":"all","pos":"GK","years":[1,"3","9"],"stage":"go"}'),{src:'both',grp:'A팀',stage:'',avail:'all',pos:'GK',years:['1','3']});
 assert.deepEqual(API.memory('{"src":"x","avail":"maybe","pos":"CB","years":"1"}'),API.memory('garbage'));
});
test('team rows carry the school year and the daily-state expiry without leaking other fields',()=>{
 const r=API.teamRows({players:[{id:'a',name:'선수',schoolYear:2,status:'rest',statusUntil:'2026-11-10',memo:'비공개'}]},{},L.code);
 assert.equal(r[0].year,'2');assert.equal(r[0].until,'2026-11-10');assert.equal(r[0].availability,'rest');assert.equal(r[0].memo,undefined);
});

test('초등 훈련 명단은 등록 인원과 관계없이 1~6학년을 고를 수 있고 실제 선수만 불러온다',()=>{
 const list=['4','5','6'].map(year=>({kind:'team',year,name:year,availability:'ok'}));
 const grades=['1','2','3','4','5','6'];
 assert.deepEqual(API.yearsOf([{year:'4'}],{}),['1','2','3','4']);
 assert.deepEqual(API.yearsOf(list,{level:'elem'}),grades);
 assert.deepEqual(API.yearsOf([],{level:'elem'}),grades);
 assert.deepEqual(API.yearsOf(list,{}),grades,'학교급이 없지만 5·6학년이 있는 기존 명단');
 assert.deepEqual(API.yearsOf([...list,{year:'0'},{year:'9'},{kind:'scout',year:'1'}],{level:'elem'}),['0',...grades]);
 assert.deepEqual(API.yearsOf([{year:'1'},{year:'3'}],{level:'mid'}),['1','3']);
 assert.deepEqual(API.select(list,{src:'team',years:['1']}).on,[]);
 assert.deepEqual(API.select(list,{src:'team',years:['1','4']}).on,[list[0]]);
});
test('훈련 명단을 다시 열 때 신입생과 1~6학년을 모두 기억하고 잘못된 값은 뺀다',()=>{
 const m=API.memory(JSON.stringify({years:[0,'1',2,'3',4,'5','6','6','7','11','',null]}));
 assert.deepEqual(m.years,['0','1','2','3','4','5','6']);
});

test('training import filters by the chosen session and stops if the slot model is missing',()=>{
 const day='2026-12-21',p={id:'m1',name:'가상 선수',kind:'team',availability:'ok'};
 let meta=P.record({},p.id,day,'injury','train',1,day,'오전만 부상','오전');
 meta=P.record(meta,p.id,day,'ok','train',2,day,'오후 복귀','오후');
 function selectSlot(slot){
   const state=API.dayState(meta,p,day,day,P,slot);
   return API.select([{...p,availability:state.s}],{src:'team',avail:'ok'});
 }
 assert.equal(selectSlot('오전').on.length,0);assert.equal(selectSlot('오후').on.length,1);
 assert.equal(selectSlot('').on.length,1);
 assert.equal(API.dayState(meta,p,day,day,P,'새벽','off').s,'rest');
 assert.equal(API.dayState(meta,p,day,day,P,'오후','off').s,'ok');
 assert.throws(()=>API.dayState(meta,p,day,day,null,'오전'));
});
