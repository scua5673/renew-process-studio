'use strict';
// 3.440 프로필 경력 칸(studio/profile-career.js) — 해는 꼭 · 월은 골라서 · 기간 셈 · 옛 줄글 옮기기 · 커뮤니티 «새로».
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../studio/profile-career.js'),A=require('../studio/profile-app.js'),P=require('../studio/community-profiles.js');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const NOW=Date.parse('2026-12-13T03:00:00+09:00');
const U=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');

test('날짜: 해는 네 자리 · 월은 있어도 없어도 · 범위 밖은 비운다',()=>{
  assert.equal(C.okDate('2019',NOW),'2019');
  assert.equal(C.okDate('2019-03',NOW),'2019-03');
  assert.equal(C.okDate('2019-13',NOW),'');
  assert.equal(C.okDate('1949',NOW),'');
  assert.equal(C.okDate('2027',NOW),'2027','내년까지는 받는다');
  assert.equal(C.okDate('2028',NOW),'');
  assert.equal(C.okDate('19',NOW),'');
});

test('줄: 쓰는 중인 줄은 기기에 남고 · 팀과 시작 해가 있어야 보이고 올라간다',()=>{
  const rows=[{team:'프로세스FC U15',role:'GK 코치',from:'2023-03',to:'now'},{team:'',role:'',from:'2020',to:''},{team:'OO중학교',from:'',to:''},{},{team:'  ',role:' '}];
  assert.equal(C.keep(rows,NOW).length,3,'빈 줄만 버린다');
  assert.deepEqual(C.ready(rows,NOW).map(r=>r.team),['프로세스FC U15']);
  const sw=C.ready([{team:'OO FC',from:'2022',to:'2019-05'}],NOW)[0];
  assert.deepEqual([sw.from,sw.to],['2019-05','2022'],'끝이 시작보다 앞이면 바꾼다');
  const many=Array.from({length:20},(_,i)=>({team:'팀'+i,from:'2000'}));
  assert.equal(C.keep(many,NOW).length,C.MAX);
  assert.equal(C.ready([{team:'가'.repeat(60),role:'나'.repeat(60),from:'2020'}],NOW)[0].team.length,40);
  assert.deepEqual(Object.keys(C.keepAll('coach',{coachJobs:rows,teams:rows},NOW)),['coachJobs'],'코치는 지도 · 선수 경력만');
  assert.deepEqual(Object.keys(C.keepAll('player',{coachJobs:rows,teams:rows},NOW)),['teams'],'선수는 경력 하나');
});

test('기간: 월이 없으면 시작은 1월 · 끝은 12월 · 지금은 이번 달 · 겹친 기간은 한 번',()=>{
  assert.equal(C.months({from:'2023-03',to:'now'},NOW),46);
  assert.equal(C.dur(46),'3년 10개월');
  assert.equal(C.months({from:'2019',to:'2022'},NOW),48);
  assert.equal(C.months({from:'2019-03',to:'2019-03'},NOW),1);
  assert.equal(C.months({from:'2019',to:''},NOW),null,'끝이 없으면 세지 않는다');
  assert.equal(C.total([{from:'2019',to:'2022'},{from:'2021',to:'2022'}],NOW),48);
  assert.equal(C.total([{from:'2019-01',to:'2019-06'},{from:'2019-07',to:'2019-12'}],NOW),12,'이어진 기간');
  assert.equal(C.dur(12),'1년');assert.equal(C.dur(5),'5개월');assert.equal(C.dur(0),'');
  assert.equal(C.span({from:'2023-03',to:'now'}),'2023.3 – 지금');
  assert.equal(C.span({from:'2019',to:'2022-02'}),'2019 – 2022.2');
  assert.equal(C.span({from:'2019',to:''}),'2019');
  assert.equal(C.teams([{team:'OO FC'},{team:'oo fc'},{team:'프로세스FC'}]),2);
});

test('요약 한 줄: 지도 경력 · 팀 수 · 자격(코치만)',()=>{
  const jobs={coachJobs:[{team:'프로세스FC U15',role:'GK 코치',from:'2023-03',to:'now'},{team:'OO중학교 축구부',role:'수석코치',from:'2019-03',to:'2023-02'}]};
  assert.equal(C.summary('coach',jobs,'AFC B',NOW),'지도 경력 7년 10개월 · 팀 2곳 · AFC B');
  assert.equal(C.summary('player',{teams:[{team:'프로세스FC U15',role:'RB',from:'2024',to:'now'}]},'AFC B',NOW),'경력 3년 · 팀 1곳');
  assert.equal(C.summary('coach',{},'',NOW),'');
});

test('옛 줄글 → 줄: 흔한 모양을 읽고 못 읽는 줄은 남긴다',()=>{
  const f=l=>C.fromLine(l,NOW);
  assert.deepEqual(f('2023~ 프로세스FC U15 GK 코치'),{team:'프로세스FC U15',role:'GK 코치',from:'2023',to:'now'});
  assert.deepEqual(f('2019.3 - 2023.2 OO중학교 축구부 수석코치'),{team:'OO중학교 축구부',role:'수석코치',from:'2019-03',to:'2023-02'});
  assert.deepEqual(f('2015~현재 OO고 감독'),{team:'OO고',role:'감독',from:'2015',to:'now'});
  assert.deepEqual(f('2017-2019 OO FC U12 코치'),{team:'OO FC U12',role:'코치',from:'2017',to:'2019'},'나이대는 팀 이름에');
  assert.deepEqual(f('OO FC (2004~2010)'),{team:'OO FC',role:'',from:'2004',to:'2010'});
  assert.equal(f('패스 정확도가 좋다'),null,'해도 직책도 없으면 글로 남긴다');
  assert.deepEqual(f('OO중학교 축구부 수석코치'),{team:'OO중학교 축구부',role:'수석코치',from:'',to:''},'해 없는 직책 줄은 옮기고 해를 비운다');
  assert.equal(C.fromText('2019-2022 OO FC\n\n장점: 빠름',NOW).length,1);
});

test('편집: 해를 고르면 월을 붙이고 · 지금이면 끝을 비운다',()=>{
  let rows=[{team:'',role:'',from:'',to:''}];
  rows=C.edit(rows,0,'fy','2021',NOW);assert.equal(rows[0].from,'2021');
  rows=C.edit(rows,0,'fm','04',NOW);assert.equal(rows[0].from,'2021-04');
  rows=C.edit(rows,0,'fm','',NOW);assert.equal(rows[0].from,'2021','월은 비울 수 있다');
  rows=C.edit(rows,0,'tm','05',NOW);assert.equal(rows[0].to,'','끝 해 없이 월만은 안 적는다');
  rows=C.edit(rows,0,'ty','2023',NOW);rows=C.edit(rows,0,'tm','05',NOW);assert.equal(rows[0].to,'2023-05');
  rows=C.edit(rows,0,'now',true,NOW);assert.equal(rows[0].to,'now');
  rows=C.edit(rows,0,'now',false,NOW);assert.equal(rows[0].to,'');
  rows=C.edit(rows,0,'team','<b>OO FC</b>',NOW);assert.equal(rows[0].team,'<b>OO FC</b>','값은 그대로 · 그릴 때 이스케이프');
  const h=C.editorHTML(C.GROUPS.coach[0],rows,'',NOW);
  assert.match(h,/&lt;b&gt;OO FC/);assert.doesNotMatch(h,/<b>OO FC/);
  assert.match(h,/data-c="fm"[^>]*aria-label="시작 월"/);assert.match(h,/<option value="">월<\/option>/);
  assert.match(h,/data-jadd="coachJobs"/);
  const blank=C.editorHTML(C.GROUPS.player[0],[{team:'A',from:'2020'},{team:'',role:'',from:'',to:''}],'',NOW);
  assert.equal((blank.match(/class="pc-row"/g)||[]).length,2,'방금 더한 빈 줄도 그리고 · 번호는 저장된 줄과 같다');assert.match(blank,/data-c="team" data-j="teams" data-i="1"/);
  const old=C.editorHTML(C.GROUPS.coach[0],[],'2019~ OO FC',NOW);assert.match(old,/data-jconv="coachJobs"/);assert.match(old,/data-f="coaching"/);
});

test('그리기: 시간줄 · A4 표는 이스케이프하고 «지금» 꼬리표',()=>{
  const rows=[{team:'<img src=x onerror=1>',role:'GK 코치',from:'2023-03',to:'now'}];
  const t=C.timelineHTML(rows,NOW),s=C.sheetHTML(rows,NOW);
  assert.doesNotMatch(t+s,/<img/);assert.match(t,/class="pc-now"/);assert.match(t,/3년 10개월/);assert.match(s,/2023\.3/);
  assert.equal(C.timelineHTML([],NOW),'');
});

test('새로: 올린 지 7일 안 · 미래 시각은 아님 · 새로 먼저 줄 세우기',()=>{
  const d=n=>new Date(NOW-n*864e5).toISOString();
  assert.equal(C.fresh(d(2),NOW),true);assert.equal(C.fresh(d(8),NOW),false);
  assert.equal(C.fresh(new Date(NOW+864e5).toISOString(),NOW),false);assert.equal(C.fresh('',NOW),false);
  const row=(n,created,updated)=>({owner:U(n),name:'가상 '+n,created_at:created,updated_at:updated});
  const o=P.order([row(1,d(30),d(0)),row(2,d(3),d(3)),row(3,d(1),d(1)),row(4,d(40),d(1))],NOW).map(r=>r.name);
  assert.deepEqual(o,['가상 3','가상 2','가상 1','가상 4'],'새로 올린 것(created) 먼저 · 나머지는 받은 차례(updated 순) 그대로');
});

test('올리는 줄 · 목록: 경력은 자세한 칸과 함께 · 목록은 json 경로 별칭만',()=>{
  const local={id:'pf1',kind:'coach',f:{name:'가상 코치',position:'GK 코치',team:'프로세스FC',license:'AFC B',coaching:'옛 글'},jobs:{coachJobs:[{team:'프로세스FC U15',role:'GK 코치',from:'2023-03',to:'now'},{team:'',from:'2020'}]}};
  const r=P.pubFrom(local,{kind:'coach',status:'open',want:'',regions:['서울'],show:{detail:true,photo:false,birth:false,contact:false},consent:true});
  assert.deepEqual(r.body.coachJobs,[{team:'프로세스FC U15',role:'GK 코치',from:'2023-03',to:'now'}],'쓰는 중인 줄은 올리지 않는다');
  const off=P.pubFrom(local,{kind:'coach',status:'open',want:'',regions:['서울'],show:{detail:false,photo:false,birth:false,contact:false},consent:true});
  assert.equal(off.body.coachJobs,undefined,'자세한 칸을 끄면 경력도 안 보낸다');
  assert.match(P.LIST_COLS,/jc:body->coachJobs/);assert.doesNotMatch(P.LIST_COLS,/(^|,)body(,|$)/,'목록은 body 를 통째로 받지 않는다');
  const listed=P.rowsRead([{owner:U(1),kind:'coach',status:'open',name:'가상 코치',role:'GK 코치',team:'프로세스FC',regions:['서울'],has_contact:false,created_at:new Date(NOW-864e5).toISOString(),updated_at:new Date(NOW).toISOString(),expires_at:new Date(NOW+864e7).toISOString(),hidden_at:null,
    jc:[{team:'프로세스FC U15',role:'GK 코치',from:'2023-03',to:'now'}],jp:null,jt:null,lic:'AFC B'}])[0];
  const card=P.cardHTML(listed,NOW);
  assert.match(card,/class="pp-new">새로/);assert.match(card,/지도 경력 3년 10개월 · 팀 1곳 · AFC B/);
});

test('배선: 모듈이 두 화면 · 서비스 워커에 실린다 · 영어 사전',()=>{
  for(const f of ['studio/community.html','studio/profile.html']){const h=read(f);
    const a=h.indexOf('src="profile-career.js"'),b=h.indexOf('src="profile-app.js"');assert.ok(a>0&&a<b,f+' — profile-app.js 앞');}
  assert.match(read('sw.js'),/'\/studio\/profile-career\.js'/);
  assert.equal(typeof A.career,'object','PSProfileApp.career');
  const en=read('studio/i18n/en-common.js');
  for(const k of ['최근 것부터 · 월은 비워도 됩니다','줄마다 경력으로 옮기기','시작 월','팀 {}곳'])assert.ok(en.includes('"'+k+'"'),k);
  assert.ok(read('studio/i18n/en-community.js').includes('"프로필 {}개 · 이번 주 새로 {}"'));
});
