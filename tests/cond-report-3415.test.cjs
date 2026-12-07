'use strict';
/* 3.415 — 선수 «내 몸»(키 · 몸무게 유지 · 목표) + 코치 컨디션 리포트. 셈 · 쪽 나누기 · 배선 */
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const R=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const B=require('../studio/idp-body.js'),C=require('../studio/condition-report.js');
const at=s=>Date.parse(s+'T09:00:00+09:00');
const doc={v:1,growth:{'2026-10-19':{h:183,w:76.4,at:at('2026-10-21')},'2026-11-30':{w:77,at:at('2026-12-01')}},bodyGoal:{h:'186',w:500},
  log:{'2026-12-04':{t:'match',sleepq:2,body:3,rpe:8,pain:['종아리',7,''],memo:' 후반  당김 '}}};

test('키 · 몸무게는 가장 최근 값이 유지된다(따로 찾고, 그날까지만)',()=>{
  const l=B.latest(doc);assert.deepEqual([l.h,l.hOn,l.w,l.wOn,l.on],[183,'2026-10-21',77,'2026-12-01','2026-12-01']);
  assert.equal(B.latest(doc,'2026-11-20').w,76.4,'지난 날 리포트는 그날까지 적은 값');
  assert.equal(B.latest({log:{'2026-11-01':{w:70}}}).w,70,'옛 일지의 몸무게도 읽는다');
  assert.deepEqual(B.latest({}),{h:null,hOn:'',w:null,wOn:'',on:''});
  assert.equal(B.latest({growth:{'2026-11-30':{h:999,w:'x'}}}).h,null,'범위 밖 값은 읽지 않는다');
});
test('목표 · 차이 · 한 달 알림',()=>{
  assert.deepEqual(B.goal(doc),{h:186,w:null});assert.deepEqual(B.goal({}),{h:null,w:null});
  assert.equal(B.diffText(183,186),'3 남음');assert.equal(B.diffText(80,77.5),'2.5 넘음');assert.equal(B.diffText(77,77),'도달');assert.equal(B.diffText(null,77),'');
  assert.equal(B.stale(doc,'2026-12-31'),0);assert.equal(B.stale(doc,'2027-01-01'),31);assert.equal(B.stale({},'2027-01-01'),0);
});
test('저장 모양 — 그 주 기록 위에, 빈 값은 적지 않는다',()=>{
  assert.deepEqual(B.record({h:180,w:70,at:1},'181.26','',9),{h:181.3,w:70,at:9});
  assert.equal(B.record(null,'',''),null);assert.equal(B.record(null,'50',''),null,'범위 밖');
  assert.deepEqual(B.goalRecord('','73',5),{at:5,w:73});assert.equal(B.goalRecord('','',5),null);
});
test('카드 — 값이 있으면 보기, 없으면 입력, 건너뛴 주는 숨김',()=>{
  B.ui.mode='';
  const v=B.card(doc,{today:'2027-01-05',wk:'2027-01-04'});
  for(const x of ['data-bdy-mode="view"','내 몸','12/1(화)에 적음','목표 186','3 남음','목표 없음','적은 지 35일','data-bdy="goal"','data-bdy="edit"'])assert.ok(v.includes(x),x);
  const e=B.card({},{today:'2027-01-05'});assert.ok(e.includes('data-bdy-mode="edit"')&&e.includes('id="msH"')&&e.includes('data-bdy="skip"'));
  assert.equal(B.card({},{skip:true}),'');
  B.ui.mode='goal';assert.ok(B.card(doc,{}).includes('id="bdyGH"'));B.ui.mode='';
});
const rows=[C.row({id:'a',name:'가',num:'4'},'LCB',doc,'2026-12-04'),C.row({id:'b',name:'나',num:'1',status:'injury'},'GK',{v:1,log:{}},'2026-12-04'),
  C.row({id:'c',name:'다',num:'9'},'ST',null,'2026-12-04'),C.row({id:'d',name:'라',num:'8'},'CM',{log:{'2026-12-04':{solo:1,sleepq:5,body:9,rpe:10}}},'2026-12-04')];
test('줄 — 선수가 적은 값만, 모르는 값은 버린다',()=>{
  const a=rows[0];assert.deepEqual([a.att,a.sleepq,a.body,a.rpe,a.pain,a.memo,a.h,a.w,a.gh,a.gw,a.wrote,a.fam],['match',2,3,8,['종아리'],'후반 당김',183,77,186,null,true,'센터백']);
  assert.deepEqual([rows[1].att,rows[1].wrote,rows[1].linked],['injury',false,true],'적지 않은 날은 선수단 상태(부상 · 재활)만 비친다');
  assert.equal(rows[2].linked,false);assert.deepEqual([rows[3].att,rows[3].body,rows[3].rpe],['solo',0,10],'범위 밖 컨디션은 버린다');
  assert.deepEqual(['GK','RWB','CAM','LM','RW','CF','리베로',''].map(C.fam),['GK','풀백','미드필더','미드필더','윙','공격수','리베로','미지정']);
});
test('요약 — 평균은 적은 선수만, 살펴볼 선수는 사실만',()=>{
  const m=C.model(rows),t=m.total;
  assert.deepEqual([t.n,t.wrote,t.sleep,t.body,t.rpe,t.pain],[4,2,8,3,9,1]);assert.equal(m.unlinked,1);
  assert.deepEqual(m.fams.map(f=>f.name),['GK','센터백','미드필더','공격수']);
  assert.deepEqual(m.dist,{sleep:[0,1,0,0,1],body:[0,0,1,0,0],rpe:[0,0,1,1]});
  assert.deepEqual(m.watch.map(w=>w[1]),[['4 가 · 6~7시간'],[],['4 가 · 종아리'],['8 라 · 10'],['1 나'],['1 나 · 부상']]);
  assert.deepEqual(C.sorted(rows,'rpe',1).map(r=>r.id),['d','a','b','c']);assert.deepEqual(C.sorted(rows,'rpe',-1).map(r=>r.id),['a','d','b','c'],'빈 값은 늘 아래');
  assert.deepEqual(C.sorted(rows,'',1).map(r=>r.id),['a','d','b','c'],'처음 차례 — 적은 선수 먼저, 번호순');
});
test('A4 — 표가 길면 다음 쪽, 마지막은 요약 한 쪽',()=>{
  const measure=(s,z)=>String(s).length*z*0.55;
  assert.equal(C.pages(C.model(rows),{day:'2026-12-04',team:'가상FC'},measure).length,2);
  const many=[];for(let i=0;i<70;i++)many.push(C.row({id:'p'+i,name:'가상 '+i,num:String(i)},'CM',doc,'2026-12-04'));
  const pg=C.pages(C.model(many),{day:'2026-12-04'},measure);assert.equal(pg.length,4);
  pg.forEach(p=>p.ops.forEach(o=>{assert.ok(o.y<=C.H&&o.x>=0&&o.x<=C.W,'종이 안');}));
  assert.ok(pg[0].ops.some(o=>o.s==='컨디션 기록'));assert.ok(pg[3].ops.some(o=>o.s==='살펴볼 선수'));
  assert.deepEqual(C.PX,[2480,3508]);
});
test('개인 한 장 — 최근 14일(적지 않은 날도 줄) · 종이 안 · PDF 계획은 팀 / 개인별 / 한 명',()=>{
  const measure=(s,z)=>String(s).length*z*0.55,m=C.model(rows),meta={day:'2026-12-04',team:'가상FC',sub:'A팀'};
  const h=C.history(doc,'2026-12-04',14);assert.equal(h.length,14);assert.equal(h[0].day,'2026-12-04');assert.equal(h[13].day,'2026-11-21');
  assert.deepEqual([h[0].sleepq,h[0].rpe,h[0].wrote],[2,8,true]);assert.equal(C.history(null,'2026-12-04',14).filter(e=>e.wrote).length,0);
  assert.equal(rows[0].hist.length,14);
  const pg=C.playerPages(rows[0],m,meta,measure);assert.equal(pg.length,1);
  pg[0].ops.forEach(o=>{assert.ok(o.y<=C.H&&o.x>=0&&o.x<=C.W,'종이 안');});
  const txt=pg[0].ops.filter(o=>o.t==='text').map(o=>o.s);
  assert.ok(txt.includes('컨디션 기록 · 4 가'));assert.ok(txt.includes('팀 평균과 나란히'));assert.ok(txt.includes('최근 14일'));assert.ok(txt.some(s=>s.includes('가상FC · A팀')));
  const team=C.pdfPlan(m,meta,'team','',measure),each=C.pdfPlan(m,meta,'each','',measure),one=C.pdfPlan(m,meta,'one','d',measure);
  assert.equal(team.name,'컨디션 리포트 · 가상FC · A팀 2026-12-04');assert.equal(team.pages.length,2);
  assert.equal(each.name,'컨디션 개인별 · 가상FC · A팀 2026-12-04');assert.equal(each.pages.length,4,'선수마다 한 쪽');
  assert.equal(one.name,'컨디션 기록 · 8 라 2026-12-04');assert.equal(one.pages.length,1);
  assert.equal(C.pdfPlan(m,meta,'one','없는 선수',measure),null);
  assert.equal(C.row({id:'z',name:'가'},'CM',null,'2026-12-04','g1').grp,'g1');
});
test('화면 — 조가 둘 이상이면 범위 칩, 줄마다 개인 PDF 단추',()=>{
  const m=C.model(rows),meta={day:'2026-12-04',team:'가상FC'};
  const plain=C.html(m,meta),chips=C.html(m,meta,null,{groups:[{key:'a',name:'A팀'},{key:'b',name:'<B>'}],scope:'a'});
  assert.ok(!plain.includes('data-cr-scope'));assert.equal((plain.match(/data-cr-one=/g)||[]).length,4);
  assert.ok(plain.includes('data-cr="pdf"')&&plain.includes('data-cr="pdf-each"'));
  assert.equal((chips.match(/data-cr-scope=/g)||[]).length,3);assert.ok(chips.includes('data-cr-scope="a" aria-pressed="true"'));assert.ok(chips.includes('&lt;B&gt;')&&!chips.includes('<B>'));
});
test('화면 글은 선수 입력을 그대로 넣지 않는다',()=>{
  const bad=C.row({id:'x"><img>',name:'<b>가</b>',num:'1'},'<i>',{log:{'2026-12-04':{memo:'<script>1</script>',pain:['<u>'],body:3}}},'2026-12-04');
  const h=C.html(C.model([bad]),{day:'2026-12-04',team:'<팀>'});
  for(const x of ['<b>가','<script>','<u>','<i>','<팀>','"><img>'])assert.ok(!h.includes(x),x);
});
test('배선 — idp.html 은 모듈에 맡기고, 리포트는 읽기만',()=>{
  const I=R('studio/idp.html'),S=R('sw.js'),CR=R('studio/condition-report.js');
  assert.ok(I.includes('<script src="idp-body.js?v=')&&I.includes('<script src="condition-report.js?v='));
  assert.ok(I.includes('PSIdpBody.card(doc,')&&I.includes('PSIdpBody.bind(wrap,')&&I.includes('PSCondReport.open(window,'));
  assert.ok(I.includes('if(_isTodayDay||(_wed&&_thisWk))h+=rMeasureCard();'));
  assert.ok(S.includes("'/studio/idp-body.js'")&&S.includes("'/studio/condition-report.js'"));
  assert.ok(!/localStorage|setItem|XMLHttpRequest|fetch\(/.test(CR),'리포트 모듈은 저장 · 요청을 하지 않는다');
  assert.ok(R('tests/browser/run-critical.mjs').includes("'cond-report-3415'"));
});
