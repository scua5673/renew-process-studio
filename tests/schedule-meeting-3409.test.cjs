/* 3.409 — 일정 «회의 자료» PDF(schedule-meeting.js): 셈 · 빈 곳 · 장 나누기 · 그리기 · 배선 */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const M=require('../studio/schedule-meeting.js');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const day=(d,o)=>Object.assign({d,date:'12.1',md:'',off:false,plan:false,match:null,extra:[],ses:[]},o);

test('부하 = RPE × 분 · 회복은 분 × 0.3 · RPE 나 분이 비면 세지 않는다',()=>{
  assert.equal(M.sesLoad({rpe:7,mins:60}),420);
  assert.equal(M.sesLoad({rec:true,mins:40}),12);
  assert.equal(M.sesLoad({rpe:0,mins:60}),0);
  assert.equal(M.sesLoad({rpe:8,mins:0}),0);
});
test('합계 — 세션 · 분 · 평균 RPE · 경기(추가 경기 포함) · 휴식 · 전적',()=>{
  const st=M.stats([day('월',{ses:[{rpe:6,mins:50,items:[]},{rec:true,mins:30,items:[]}]}),day('화',{ses:[{rpe:8,mins:40,items:[]},{orphan:true,mins:99,items:[{n:'x'}]}]}),
    day('토',{match:{opp:'A',load:810,res:'w'},extra:['친선 · vs B']}),day('일',{off:true}),null]);
  assert.equal(st.ses,3);assert.equal(st.min,120);assert.equal(st.avg,7);assert.equal(st.match,2);assert.equal(st.off,1);
  assert.equal(st.load,300+9+320+810);assert.deepEqual([st.w,st.d,st.l],[1,0,0]);
  assert.equal(M.stats([]).avg,null);
});
test('확인할 것 — 사실만: RPE · 시간 · 훈련 내용 · 상대 · 세션 없는 훈련 날',()=>{
  const c=M.checks([day('수',{date:'12.2',ses:[{time:'16:00',rpe:0,mins:50,items:[{n:'a'}]},{time:'10:00',rpe:7,mins:60,items:[{n:'a'}]},{rec:true,mins:0,items:[]}]}),
    day('목',{date:'12.3',plan:true}),day('토',{date:'12.5',match:{opp:''}})]);
  assert.deepEqual(c,['수 12.2 16:00 · RPE 비어 있음','수 12.2 · 시간 · 훈련 내용 비어 있음','목 12.3 · 훈련으로만 정함 · 세션 없음','토 12.5 · 경기 상대 미정']);
});
test('세션 표는 넘치면 다음 장으로 — 줄을 자르지 않는다',()=>{
  const rows=Array.from({length:10},(_,i)=>({h:100,html:String(i)}));
  const pg=M.paginate(rows,540);
  assert.deepEqual(pg.map(p=>p.length),[5,5]);
  assert.deepEqual(M.paginate([{h:900,html:'x'}],540).map(p=>p.length),[1]);
  assert.ok(M.rowH({items:[{n:'a',thumb:'<svg/>'}]})>=58);
});
test('그리기 — 값은 esc, 그림은 넘겨받은 거름망으로만',()=>{
  const d=day('화',{date:'12.1',ses:[{time:'16:00',topic:'<b>x</b>',rpe:7,mins:60,note:'<i>n</i>',items:[{n:'<img onerror=1>',lab:'3분 × 6',thumb:'<svg onload=1></svg>'},{n:'p',thumb:'javascript:1'}]}]});
  const html=M.sessionPages([d],'날짜별 세션','12월',s=>'[safe]').join('');
  assert.ok(!html.includes('<img onerror')&&!html.includes('<b>x</b>')&&!html.includes('<i>n</i>')&&!html.includes('onload=1')&&!html.includes('javascript:1'));
  assert.ok(html.includes('[safe]')&&html.includes('RPE 7')&&html.includes('60분'));
  assert.ok(!M.sessionPages([d],'t','s',null).join('').includes('<svg'),'거름망이 없으면 그림을 넣지 않는다');
  assert.ok(M.sessionPages([],'t','s').join('').includes('이 기간에 적힌 세션이 없습니다'));
  const a=M.availBox({ok:['a'],injury:['<u>k</u>'],rehab:[],out:[],rest:[],total:2});
  assert.ok(a.includes('1 / 2')&&a.includes('부상 1')&&!a.includes('<u>')&&!a.includes('재활'));
  assert.equal(M.availBox(null),'');
  const m=M.memoPage('회의 메모','s',Array.from({length:20},(_,i)=>'c'+i));
  assert.ok(m.includes('외 6곳')&&m.includes('논의 · 결정 사항 / 담당'));
  assert.ok(M.memoPage('회의 메모','s',null).includes('다음 회의'));
});
test('배선 — 스크립트 한 줄(본문 뒤) · sw CORE · 키 표 · 창은 원래 exportPDF 를 감싼다',()=>{
  const p=read('studio/process.html'),m=read('studio/schedule-meeting.js');
  assert.equal(p.split('<script src="schedule-meeting.js"></script>').length,2);
  assert.ok(p.indexOf('schedule-meeting.js')>p.indexOf('function exportPDF('));
  assert.ok(read('sw.js').includes("'/studio/schedule-meeting.js'"));
  assert.ok(read('studio/storage-keys.js').includes("['ps_sched_meet_avail','device','ls','pref'"));
  assert.ok(m.includes('orig.apply(this,arguments)')&&m.includes("['meet','회의 자료']")&&m.includes('base.rebuild(v)'));
  assert.ok(!/localStorage\.setItem\((?!KEY)/.test(m),'설정 키 하나만 쓴다');
});

test('3.409 날짜별 가용인원 — 그날 기록 · 앞날 예상 · OFF 는 휴식 · 졸업생 뺌', () => {
  const P=require('../studio/participation.js');
  const st=(p,t)=>p.status||'ok';
  const D=(y,m,d)=>new Date(y,m-1,d);
  const days=[
    {d:'월',date:'11.30',dt:D(2026,11,30),ses:[{}]},
    {d:'화',date:'12.1',dt:D(2026,12,1),ses:[],match:{opp:'<b>한빛</b>'}},
    {d:'수',date:'12.2',dt:D(2026,12,2),ses:[],off:true,offLabel:'OFF'},
    {d:'목',date:'12.3',dt:D(2026,12,3),ses:[{}]},
  ];
  const players=[{id:'a',name:'가'},{id:'b',name:'나',status:'injury'},{id:'c',name:'다'},{id:'g',name:'졸',grad:{season:'2025'}}];
  const meta={statusRuns:{b:[{s:'injury',from:'2026-12-01',to:'2026-12-02'}]},participationDays:{'2026-11-30':{c:{s:'rehab',kind:'train',at:1}}}};
  const rows=M.availDays(days,players,meta,P,st,'2026-12-02');
  assert.deepEqual(rows.map(r=>[r.k,r.total,r.ok,r.rehab,r.injury,r.rest,r.none,r.est]),[
    ['train',3,2,1,0,0,0,false],['match',3,2,0,1,0,0,false],['off',3,0,0,1,2,0,false],['train',3,2,0,1,0,0,true]]);
  assert.deepEqual(rows[0].who.rehab,['다']);
  const h=M.availPage(rows,'날짜별 가용인원','x');
  assert.ok(h.includes('전체 3명')&&h.includes('빠지는 선수')&&h.includes('&lt;b&gt;한빛')&&!h.includes('<b>한빛'));
  assert.ok(h.includes('<em>예상</em>'));
  assert.ok(h.includes('<th>전체</th>')&&h.includes('<td class="n tot">3</td>'),'날마다 전체 인원 칸');
  assert.equal(M.availPage([],'t','s'),'');
  const many=[];for(let i=0;i<20;i++)many.push(rows[0]);
  const h2=M.availPage(many,'t','s');assert.ok(h2.includes('pmr-two avd')&&!h2.includes('빠지는 선수'));
});
