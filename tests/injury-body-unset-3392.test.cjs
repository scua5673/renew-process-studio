'use strict';
/* 3.392 — 부위를 적은 부상이 없는 선수의 개인 한 장에도 몸 그림(사용자 12/1 실사용 화면 사진 «여기에도 부위가 보이게 해줘야지»).
   3.386 의 irBodyHTML 은 부위 있는 부상이 하나도 없으면 '' 를 돌려 카드가 통째로 빠졌다.
   화면 글루(injury-report.js 의 irBodyHTML)를 본문 그대로 잘라 vm 으로 돌린다 — 그림 · 셈은 모듈을 그대로 부른다. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const B=require('../studio/injury-body.js'),R=require('../studio/injury-report.js');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const SRC=read('studio/injury-report.js'),a=SRC.indexOf('function irNum('),b=SRC.indexOf('function irMemoForm(');
assert.ok(a>0&&b>a,'irBodyHTML 구간');
const ctx={window:{PSInjuryBody:B},PSInjuryReport:R,esc:s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))};
vm.createContext(ctx);vm.runInContext(SRC.slice(a,b)+';this.irBodyHTML=irBodyHTML;',ctx);
const html=(m,can)=>ctx.irBodyHTML({id:'p7'},m,can);
const ep=(from,open,part,side,z)=>({from,to:open?'2026-11-30':'2026-04-04',open,days:13,injury:13,rehab:0,part:part||'',side:side||'',z:z||'',when:'',memo:'',missed:{train:1,match:0},log:[],added:[]});
const model=(episodes,o)=>Object.assign({who:{id:'p7',num:'7',name:'가상 선수 7'},teamName:'프로세스FC',today:'2026-11-30',status:'injury',until:'',focus:'',episodes},o||{});
const count=(s,re)=>(s.match(re)||[]).length,from=s=>/data-from="([^"]*)"/.exec(s)[1];
const ASK='그림에서 다친 곳을 누르면 부위를 적는 창이 열립니다.';

test('부위 미정뿐인 선수: 그림 둘 · 표식 없음 · 누르라는 한 줄 — 건수 칸 · 풀이 줄은 두지 않는다',()=>{
  const m=model([ep('2026-11-18',true)]),h=html(m,true);
  assert.equal(count(h,/class="ib-fig"/g),2,'앞 · 뒤 그림');assert.ok(count(h,/role="button"/g)>20,'부위마다 누르는 자리');
  assert.equal(count(h,/data-ib-n=/g),0,'표식 없음');assert.equal(from(h),'2026-11-18','그림을 누르면 이 부상에 적힌다');
  assert.ok(h.includes('<small>부상 1건 · 부위 미정</small>'));assert.ok(!h.includes('ir-lg'),'풀이 줄 없음');
  assert.ok(h.includes('<p class="ir-ask">'+ASK+'</p>'));assert.ok(h.includes('<b class="ir-dim">부위 미정</b>'));
  assert.ok(!h.includes('ir-binfo')&&!h.includes('ir-hint')&&!h.includes('확대 그림이 나옵니다'),'같은 말을 두 번 하지 않는다');
  assert.equal(count(h,/<div/g),count(h,/<\/div>/g),'div 짝');
  const two=html(model([ep('2026-11-18',true),ep('2026-03-14',false)]),true);assert.ok(two.includes('부상 2건 · 부위 미정'));assert.equal(from(two),'2026-11-18','여럿이면 가장 최근 부상');
});

test('보기만 하는 사람: 그림은 보이고 누르는 표시 · 누르라는 글은 없다',()=>{
  const h=html(model([ep('2026-11-18',true)]),false);
  assert.equal(count(h,/class="ib-fig"/g),2);assert.equal(count(h,/role="button"/g),0);
  assert.ok(!h.includes('ir-ask'));assert.ok(h.includes('<small>부위를 적으면 확대 그림이 나옵니다.</small>'));
});

test('지난 부상엔 부위 · 지금 부상은 부위 미정: 적는 사람에게는 지금 부상이 먼저 잡힌다',()=>{
  const eps=()=>[ep('2026-11-18',true),ep('2026-03-14',false,'햄스트링','R','가운데 바깥쪽')];
  const can=html(model(eps()),true);
  assert.equal(from(can),'2026-11-18','그림을 누르면 지금 부상에 — 지난 기록을 바꾸지 않는다');assert.ok(can.includes(ASK)&&!can.includes('ib-zoom'));
  assert.ok(can.includes('data-ib-n="2"'),'지난 부상의 번호는 그림에');assert.ok(can.includes('<li class="ir-pc-none"><b>부위 미정</b><span class="ir-n">1건</span></li>'),'건수 칸의 합 = 부상 수');
  assert.ok(can.includes('부상 2건 · 숫자는 아래 기록 번호'));assert.ok(can.includes('지난 부상')&&!/<\/i>지금/.test(can),'그림에 지금 부상의 표식이 없으면 «지금» 풀이도 없다');
  assert.ok(!can.includes('ir-hint'),'누르라는 말은 한 번');assert.equal(count(can,/<div/g),count(can,/<\/div>/g));
  const ro=html(model(eps()),false);
  assert.equal(from(ro),'2026-03-14','보기 전용은 예전처럼 부위 있는 부상의 확대');assert.ok(ro.includes('ib-zoom')&&!ro.includes('ir-ask'));
  const picked=html(model(eps(),{focus:'2026-03-14'}),true);
  assert.equal(from(picked),'2026-03-14','사람이 고른 부상이 이긴다');assert.ok(picked.includes('ib-zoom')&&picked.includes('ir-hint')&&!picked.includes('ir-ask'));
  const done=html(model([ep('2026-11-18',false),ep('2026-03-14',false,'햄스트링','R')]),true);
  assert.equal(from(done),'2026-03-14','끝난 부위 미정 부상은 먼저 잡지 않는다');
});

test('부위를 다 적은 선수는 3.386 그대로 · A4 는 부위 미정뿐이면 그림 줄 없이',()=>{
  const h=html(model([ep('2026-11-18',true,'무릎','L','안쪽'),ep('2026-03-14',false,'햄스트링','R')]),true);
  assert.equal(from(h),'2026-11-18');assert.ok(h.includes('ib-zoom')&&h.includes('ir-hint')&&h.includes('</i>지금'));
  assert.ok(!h.includes('ir-ask')&&!h.includes('ir-pc-none'));
  const pages=R.playerPages(model([ep('2026-11-18',true)]),(s,size)=>String(s).length*size*0.62);
  assert.equal(pages.length,1);assert.equal(pages[0].ops.filter(o=>o.t==='fig').length,0,'종이는 예전 그대로');
});

test('배선: 판 번호 · 업데이트 소식 · 영어 사전 · 브라우저 시험 등록',()=>{
  const build=/window\.PS_BUILD='([^']+)'/.exec(read('studio/app.html'))[1];
  assert.ok(read('sw.js').includes("const CACHE = 'process-"+build+"'"));
  assert.ok(read('studio/release-notes.js').includes('부위를 아직 적지 않은 부상에도 사람 그림'));
  const en=read('studio/i18n/en-common.js');
  assert.ok(en.includes('"'+ASK+'"')&&en.includes('"부상 {}건 · 부위 미정"'));
  assert.ok(read('tests/browser/run-critical.mjs').includes("suites.idp.push('injury-body-unset-3392')"));
  assert.ok(!/코치 메모/.test(SRC.slice(a,b)),'화면 글은 «메모»');
});
