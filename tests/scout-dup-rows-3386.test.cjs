// 3.386 — 스카우팅 후보 줄이 겹쳐 쌓이지 않는다(제보 a1e2b866 «자꾸 중복이 뜨기도 합니다»).
// ① 화면에 올릴 때 겹친 «자리 없음» 줄을 접는 규칙(PSScoutStore.spare · fold) — 문서는 손대지 않는다
// ② 지금만 못 읽는 다시 읽기에서 화면의 후보 줄을 지키는 규칙(PSScoutStore.keeper)
// ③ scout.html 배선 — 프로필 열기 · 자리에 붙이기는 문서에서 다시 찾은 뒤에만 새 줄을 만든다
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const S=require('../studio/scouting-store.js');
const scout=fs.readFileSync(path.join(__dirname,'../studio/scout.html'),'utf8');
const clone=x=>JSON.parse(JSON.stringify(x));
const row=(id,cid,posId,more)=>Object.assign({id,dbId:cid,type:'target',name:'가상 후보 '+cid,club:'가상 팀',grade:'B',num:'',foot:'',posId,levels:{},memo:'',profile:{}},more||{});
const ids=rows=>rows.map(p=>p.id);
const doc=players=>S.reconcile(null,{v:1,players});

test('운영에서 본 모양: 자리에 붙은 줄 하나 + 자리 없는 겹친 줄 둘 → 자리에 붙은 줄만 보인다',()=>{
  const d=doc([row('a','c1','pos_RB',{scoutSt:'done',scout:{},sbSeat:0}),row('b','c1',''),row('c','c1','',{scoutSt:'done',scout:{}})]);
  assert.deepEqual(Object.keys(S.spare(d.players)).sort(),['b','c']);
  assert.deepEqual(ids(S.fold(d.players)),['a']);
});

test('자리 없는 빈 줄만 여럿이면 먼저 만든 줄 하나 · 적힌 것이 있는 줄이 있으면 그 줄',()=>{
  const six=doc(['a','b','c','d','e','f'].map(id=>row(id,'c1','')));
  assert.deepEqual(ids(S.fold(six.players)),['a']);
  /* 운영의 여섯 줄: 다섯은 비었고 마지막 하나에 영입 단계 */
  const real=doc([row('a','c1',''),row('b','c1',''),row('c','c1',''),row('d','c1',''),row('e','c1','',{scout:{}}),row('f','c1','',{scoutSt:'done'})]);
  assert.deepEqual(ids(S.fold(real.players)),['f'],'영입 단계가 적힌 줄을 남긴다');
});

test('다른 내용이 적힌 줄은 접지 않는다 — 메모 · 평가 · 영입 단계 · 모르는 칸',()=>{
  const memo=doc([row('a','c1','',{memo:'왼발 크로스'}),row('b','c1','',{memo:'제공권'}),row('c','c1','')]);
  assert.deepEqual(ids(S.fold(memo.players)),['a','b'],'메모가 다른 두 줄은 둘 다 · 빈 줄만 접힘');
  const placed=doc([row('a','c1','pos_CF',{scoutSt:'go'}),row('b','c1','',{scoutSt:'done'}),row('c','c1','',{levels:{technical:4}}),row('d','c1','',{later:{x:1}})]);
  assert.deepEqual(ids(S.fold(placed.players)),['a','b','c','d'],'자리에 붙은 줄과 값이 다르면 그대로');
  const same=doc([row('a','c1','pos_CF',{memo:'같은 메모',levels:{technical:4}}),row('b','c1','',{memo:'같은 메모'}),row('c','c1','',{memos:['',' ']})]);
  assert.deepEqual(ids(S.fold(same.players)),['a'],'같은 값이 다른 줄에 있으면 접힘 · 빈칸뿐인 값은 빈 것');
  const zero=doc([row('a','c1','pos_CF'),row('b','c1','',{watched:0})]);
  assert.deepEqual(ids(S.fold(zero.players)),['a','b'],'숫자 0 은 적힌 값으로 본다');
});

test('자리에 붙은 줄 · 줄이 하나인 후보 · 다른 후보는 건드리지 않는다 · 순서 그대로',()=>{
  const d=doc([row('a','c1','pos_CF'),row('b','c1','pos_RW'),row('x','c2',''),row('c','c1',''),row('y','c3','pos_GK'),row('z','c3','')]);
  assert.deepEqual(ids(S.fold(d.players)),['a','b','x','y']);
  assert.deepEqual(S.spare([]),{});assert.deepEqual(S.fold(null),[]);
});

test('접기는 읽기만 한다 — 문서의 줄 · 값은 그대로이고 다시 맞춰도(reconcile) 줄이 남는다',()=>{
  const d=doc([row('a','c1','pos_RB',{scoutSt:'done'}),row('b','c1',''),row('c','c1','',{scoutSt:'done'})]),before=clone(d);
  const shown=S.fold(d.players);assert.deepEqual(d,before);
  /* 화면은 접힌 목록만 저장에 보낸다 — 문서에는 빠진 줄이 그대로 남는다(지움은 표식으로만) */
  const next=S.copy(d);next.players=S.copy(shown);
  const saved=S.reconcile(d,next);
  assert.deepEqual(ids(saved.players).sort(),['a','b','c']);
  assert.ok(saved.players.every(p=>!p._scoutHidden),'숨김 표식도 붙이지 않는다');
  assert.deepEqual(ids(S.fold(saved.players)),['a'],'다음에 읽어도 같은 줄');
});

test('보관을 풀어 모든 줄이 다시 보이게 돼도 화면에는 한 줄',()=>{
  const d=doc([row('a','c1','pos_RB'),row('b','c1',''),row('c','c1','')]);
  S.archive(d,'db:c1',100,{at:100,id:'x'});assert.ok(d.players.every(p=>p._scoutHidden));
  S.archive(d,'db:c1',0,{at:200,id:'y'});assert.ok(d.players.every(p=>!p._scoutHidden),'복원은 줄을 모두 푼다');
  assert.deepEqual(ids(S.fold(d.players.filter(p=>!p._scoutHidden))),['a']);
});

test('투영된 줄(화면이 한 번 읽은 문서의 줄)에서도 같은 판정',()=>{
  const d=doc([row('a','c1','pos_RB',{scoutSt:'done'}),row('b','c1',''),row('c','c1','',{scoutSt:'done'})]);
  d.players.forEach(p=>S.project(d,p,()=>{}));
  assert.deepEqual(ids(S.fold(d.players)),['a']);
});

test('keeper: 지금만 못 읽을 때(scout_not_ready) 같은 계정 · 같은 팀의 화면 줄만 돌려준다',()=>{
  const fail=code=>Object.assign(new Error('확인 중'),{psCode:code});
  const prev=[{id:'t1',type:'target'},{id:'t2',type:'target'},{id:'o1',type:'ours'}],now=[{id:'o1'},{id:'t2'}];
  const k=S.keeper();
  assert.deepEqual(k.back(prev,now,'A'),[],'한 번도 읽은 적 없으면 없음');
  k.ok('A');assert.deepEqual(k.back(prev,now,'A'),[],'읽을 수 있을 때는 문서가 기준');
  assert.deepEqual(k.lost(fail('scout_not_ready')),[],'읽기 실패의 목록은 빈 목록 그대로');
  assert.equal(k.why(),'scout_not_ready');
  assert.deepEqual(ids(k.back(prev,now,'A')),['t1'],'후보 줄만 · 이미 있는 줄은 빼고');
  assert.deepEqual(k.back(prev,now,'B'),[],'계정이나 팀이 바뀌면 돌려주지 않는다');
  assert.deepEqual(k.back(prev,now,''),[]);
  for(const code of ['scout_role','scout_session','scout_locked','scout_owner',undefined]){
    k.ok('A');k.lost(code?fail(code):new Error('모름'));
    assert.deepEqual(k.back(prev,now,'A'),[],'권한 · 계정 · 잠금으로 못 읽는 것은 지키지 않는다: '+code);
  }
  k.ok('A');k.lost(fail('scout_not_ready'));k.ok('A');
  assert.deepEqual(k.back(prev,now,'A'),[],'다시 읽히면 풀린다');
});

test('scout.html 배선 — 새 줄은 문서에서 다시 찾은 뒤에만 · 다시 읽기는 화면 줄을 지킨다',()=>{
  const between=(a,b)=>{const i=scout.indexOf(a),j=scout.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return scout.slice(i,j);};
  const find=between('function scRowOf(cid,free){','function scOpenCandidate(cid){');
  assert.match(find,/if\(!data\.players\.some\(f\)\)scAdoptTargets\(\);/,'화면 목록에 없으면 문서에서 다시 읽는다');
  const open=between('function scOpenCandidate(cid){','function scAdoptTargets(){');
  assert.match(open,/scStore\(\)\.check\(\);var p=scRowOf\(cid\);if\(!p\)\{p=scMakePlacement\(cid,''\)/);
  const attach=between('function attach(posId){','window.__scOpenAttach=openSheet;');
  assert.match(attach,/var t=scRowOf\(p\.id,1\);\s*if\(!t\)\{t=scMakePlacement\(p\.id,posId\)/);
  /* 새 줄을 만드는 곳은 이 둘뿐 — 늘면 여기에 같은 규칙을 건다 */
  assert.equal(scout.split('scMakePlacement(').length-1,3,'정의 하나 + 부르는 곳 둘');
  const read=between('function loadTargets(){','let data={');
  assert.match(read,/scStore\(\)\.read\(\);scKeep\.ok\(scEventScope\(\)\);/);
  assert.match(read,/return PSScoutStore\.fold\(t\.players\.filter\(/);
  assert.match(read,/catch\(e\)\{return scKeep\.lost\(e\);\}/);
  const load=between('function load(){','/* 계정·팀을 확인한 기기 보관본만');
  assert.match(load,/_pt=\(data\.players\|\|\[\]\)\.filter\(isTargetPl\);/,'다시 읽기 전 화면의 후보 줄');
  assert.ok(load.indexOf('_pt=(data.players')<load.indexOf('data=d;'),'문서를 바꿔 끼우기 전에 쥔다');
  assert.match(load,/else if\(_pt\.length&&canSeeTargets\(\)\)data\.players=data\.players\.concat\(scKeep\.back\(_pt,data\.players,scEventScope\(\)\)\);/);
  assert.ok(load.indexOf('scKeep.back(')<load.indexOf('posSelfHeal();'),'자리 잇기(posSelfHeal) 앞에서 돌려놓는다');
});
