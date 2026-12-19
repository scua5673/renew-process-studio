'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../studio/day-routine.js'),'utf8');
function load(seed){
  const mem=new Map(Object.entries(seed||{})),pushes=[];
  const win={localStorage:{getItem:k=>mem.has(k)?mem.get(k):null,setItem:(k,v)=>mem.set(k,String(v))},console};
  win.parent={PSSync:{push:()=>pushes.push(1)}};
  vm.runInNewContext(src,{window:win,globalThis:win,console,Date,JSON,Object,Array,String,Math});
  return {R:win.PSRoutine,mem,pushes,win};
}
const KEY='cs_team_notice_v1';

test('3.441 rows are cleaned, capped and sorted with after-midnight times last',()=>{
  const {R}=load();
  const rows=R.sortRows(R.cleanRows([{t:'22:30',w:' 소등 '},{t:'0:30',w:'야식'},{t:'7:05',w:'기상',n:'숙소',g:'1학년'},{t:'25:00',w:'시각 틀림'},{t:'09:00',w:'   '},{w:'시각 없음'}]));
  assert.deepEqual(JSON.parse(JSON.stringify(rows)),[{t:'07:05',w:'기상',n:'숙소',g:'1학년'},{t:'22:30',w:'소등'},{t:'00:30',w:'야식'},{t:'',w:'시각 틀림'},{t:'',w:'시각 없음'}]);
  assert.equal(R.cleanRows(Array.from({length:40},(_,i)=>({t:'10:00',w:'줄'+i}))).length,24);
});

test('3.441 schedule rows merge in time order and keep their source',()=>{
  const {R}=load();
  const out=R.merge([{t:'18:30',w:'저녁식사'},{t:'13:40',w:'소집'}],[{t:'14:00',w:'필드 훈련',src:'tr'},{w:'',src:'tr'}]);
  assert.deepEqual(out.map(r=>[r.t,r.w,r.src||'']),[['13:40','소집',''],['14:00','필드 훈련','tr'],['18:30','저녁식사','']]);
});

test('3.441 a pasted table becomes rows — tabs, pipes, header and separators',()=>{
  const {R}=load();
  assert.deepEqual(JSON.parse(JSON.stringify(R.parsePaste('시간\t일정\t비고\n13:40\t운동장 소집\t보조구장 A\n14:00\t**필드 훈련**\t\n\n22:30\t소등 / 취침'))),
    [{t:'13:40',w:'운동장 소집',n:'보조구장 A'},{t:'14:00',w:'필드 훈련'},{t:'22:30',w:'소등 / 취침'}]);
  assert.deepEqual(JSON.parse(JSON.stringify(R.parsePaste('| 시간 | 일정 | 비고 |\n| --- | --- | --- |\n| 19:00 | 숙소 소집 | 폰 제출 |\n18:00 저녁식사'))),
    [{t:'19:00',w:'숙소 소집',n:'폰 제출'},{t:'18:00',w:'저녁식사'}]);
});

test('3.441 the current row is the last one already started',()=>{
  const {R}=load();
  const m=R.markNow([{t:'13:40',w:'a'},{t:'14:00',w:'b'},{t:'18:30',w:'c'}],14*60+20);
  assert.deepEqual(m.map(r=>[!!r.past,!!r.now]),[[true,false],[false,true],[false,false]]);
  assert.ok(R.markNow([{t:'13:40',w:'a'}],8*60).every(r=>!r.past&&!r.now));
});

test('3.441 saving writes only the routine field of the notice document and prunes old days',()=>{
  const today=new Date(),iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const t=iso(today),old=new Date(today);old.setDate(old.getDate()-90);
  const {R,mem,pushes}=load({[KEY]:JSON.stringify({items:[{id:'n1',text:'공지',at:1}],routine:{days:{[iso(old)]:[{t:'10:00',w:'옛 줄'}]},tpls:[{id:'t1',name:'훈련일',rows:[{t:'13:40',w:'소집'}]}]}})});
  assert.equal(R.saveDays({[t]:[{t:'18:30',w:'저녁식사'},{t:'',w:''}],[R.addDays(t,1)]:[]}),true);
  const doc=JSON.parse(mem.get(KEY));
  assert.deepEqual(doc.items,[{id:'n1',text:'공지',at:1}]);
  assert.deepEqual(Object.keys(doc.routine.days),[t]);
  assert.deepEqual(doc.routine.days[t],[{t:'18:30',w:'저녁식사'}]);
  assert.equal(doc.routine.tpls.length,1);assert.equal(pushes.length,1);
  assert.deepEqual(JSON.parse(JSON.stringify(R.rowsOf(t))),[{t:'18:30',w:'저녁식사'}]);
});

test('3.441 the card escapes text, shows nothing to players when the week is empty, and marks the schedule row',()=>{
  const day='2026-12-14';
  const empty=load();
  assert.equal(empty.R.cardHTML({iso:day,today:day,canEdit:false,derivedOf:()=>[{t:'14:00',w:'필드 훈련',src:'tr'}]}),'');
  assert.match(empty.R.cardHTML({iso:day,today:day,canEdit:true,derivedOf:()=>[]}),/일과 적기/);
  const {R}=load({[KEY]:JSON.stringify({items:[],routine:{days:{[day]:[{t:'13:40',w:'<b>소집</b>',n:'"A"'}]}}})});
  const html=R.cardHTML({iso:day,today:day,canEdit:false,now:new Date(2026,11,14,13,50),derivedOf:k=>k===day?[{t:'14:00',w:'필드 훈련',src:'tr'}]:[{src:'off',w:'OFF'}]});
  assert.ok(html.includes('&lt;b&gt;소집&lt;/b&gt;')&&!html.includes('<b>소집</b>'));
  assert.ok(html.includes('psrt-main')&&html.includes('오늘 · 12/14 월')&&html.includes('psrt-now'));
  assert.ok(!html.includes('data-psrt="edit"'),'players get no edit button');
  assert.ok(!html.includes('psrt-foot'),'an OFF tomorrow is not announced as a next item');
});

test('3.441 a row with a group or year chip reaches only that audience; coaches and ungrouped players see all',()=>{
  const day='2026-12-18';
  const {R}=load({[KEY]:JSON.stringify({items:[],routine:{days:{[day]:[{t:'14:00',w:'숙소 소집'},{t:'14:30',w:'워크숍 출발',g:'2학년',gk:'y:2'},{t:'15:30',w:'피지컬 훈련',g:'B팀',gk:'B팀'}]}}})});
  const ws=a=>R.rowsOf(day,a).map(r=>r.w);
  assert.deepEqual(ws(),['숙소 소집','워크숍 출발','피지컬 훈련']);
  assert.deepEqual(ws([]),['숙소 소집','워크숍 출발','피지컬 훈련']);
  assert.deepEqual(ws(['A팀','y:2','2학년']),['숙소 소집','워크숍 출발']);
  assert.deepEqual(ws(['B팀','y:1','1학년']),['숙소 소집','피지컬 훈련']);
  assert.deepEqual(ws(['2학년']),['숙소 소집','워크숍 출발'],'a label alone still matches rows written without a key');
  const html=R.cardHTML({iso:day,today:'2026-12-14',canEdit:false,audience:['A팀','y:1'],derivedOf:()=>[]});
  assert.ok(html.includes('숙소 소집')&&!html.includes('워크숍 출발')&&!html.includes('피지컬 훈련'));
  assert.equal(R.cleanRows([{w:'줄',gk:'y:2'}])[0].gk,undefined,'a key without a label is dropped');
});

test('3.441 the module is loaded by both screens, precached, and the build agrees',()=>{
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  assert.match(read('studio/scout.html'),/<script src="day-routine\.js\?v=3\.\d+"><\/script>/);
  assert.match(read('studio/idp.html'),/<script src="day-routine\.js\?v=3\.\d+"><\/script>/);
  assert.ok(read('sw.js').includes("'/studio/day-routine.js'"));
});

test('초등 고학년만 등록된 일과에서도 1~6학년을 선택하고 기존 조를 유지한다',()=>{
  const {R,win}=load();
  Object.assign(win,{PSTeamAudience:require('../studio/team-audience.js'),tmGroups:()=>['A팀'],tmGrpLabel:g=>g,
    tmOurs:()=>[4,5,6].map(schoolYear=>({schoolYear})),ntcCanWrite:()=>true});
  assert.deepEqual(Array.from(R.scoutOpts().groups,g=>g.k),['A팀','y:1','y:2','y:3','y:4','y:5','y:6']);
});
