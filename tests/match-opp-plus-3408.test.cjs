// 3.408 — 팀 운영 › 경기 › 상대 분석을 자료실 «상대 분석 양식»과 같은 차례로(match-opp-plus.js) + 상대 분석 미팅 9장
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const P=require('../studio/match-opp-plus.js'),F=require('../studio/board-meet-form.js');

test('국면 여덟 — 예전 다섯 칸은 그대로, 새 칸 셋',()=>{
  assert.deepEqual(P.PHASES.map(p=>p.k),['oppAttack','oppAttackFinal','oppDefense','oppDefenseBlock','oppAttackTransition','oppDefenseTransition','oppSetPlay','oppSetPlayDef']);
  assert.deepEqual(P.PHASES.filter(p=>p.fresh).map(p=>p.k),['oppAttackFinal','oppDefenseBlock','oppSetPlayDef']);
  const s=read('studio/scout.html');
  P.PHASES.filter(p=>!p.fresh).forEach(p=>assert.ok(s.includes('data-match-field="'+p.k+'"'),p.k+' 는 scout.html 의 원래 칸'));
  assert.deepEqual([...new Set(P.PHASES.map(p=>p.ph))],['atk','def','ta','td','set'],'«장면 ›»은 원래 국면 보드 다섯');
  assert.equal(F.OPP_TPL.length,P.PHASES.length+1,'미팅은 예상 선발 + 국면 여덟');
});

test('최근 경기 — 표 ↔ 글(줄 = 경기 · 칸 = 탭)',()=>{
  const raw=P.recentJoin([['11/30','A FC','2:1 승','4-4-2','후반 압박 약함'],['','','','',''],['11/23','B\tUtd','0:0','',' '],null,['','','','','']]);
  assert.equal(raw,'11/30\tA FC\t2:1 승\t4-4-2\t후반 압박 약함\n\t\t\t\t\n11/23\tB Utd\t0:0\t\t');
  assert.deepEqual(P.recentParse(raw)[2],['11/23','B Utd','0:0','','']);
  assert.deepEqual(P.recentParse(''),[]);assert.equal(P.recentJoin([]),'');
  assert.deepEqual(P.recentLines(raw),['11/30 A FC · 2:1 승 · 4-4-2 · 후반 압박 약함','11/23 B Utd · 0:0']);
});

test('예상 선발 — 한 줄에서 번호 · 이름 · 포지션',()=>{
  assert.deepEqual(P.lineupParse('1 김가상 — GK\n\n10번 박가상\n이가상 - st'),[{num:'1',name:'김가상',pos:'GK'},null,{num:'10',name:'박가상',pos:''},{num:'',name:'이가상',pos:'ST'}]);
  assert.equal(P.linesJoin(['a ','','b','','']),'a\n\nb');
});

test('미팅 메모 — 첫 장에 포메이션 · 최근 경기, 새 국면 칸, 예상 선발은 상대 선수 이름으로',()=>{
  global.window={PSMatchOppPlus:P};
  const M=require('../studio/match-meet-parts.js');
  const n=M.oppNotes({oppConclusion:'결론',oppFormation:'4-4-2',oppRecent:'11/30\tA\t1:0 승\t\t',oppAttackFinal:'컷백',oppDefenseBlock:'낮은 블록',oppSetPlayDef:'지역',oppLineup:'1 김가상\n\n4 박가상'});
  delete global.window;
  assert.deepEqual(n.sum,['결론 — 결론','예상 포메이션 — 4-4-2','최근 경기 — 11/30 A · 1:0 승']);
  assert.deepEqual([n.fin,n.blk,n.setd],[['컷백'],['낮은 블록'],['지역']]);
  const pl=F.dressXI([{num:'1'},{num:'2'},{num:'3'}],n.xi);
  assert.deepEqual(pl,[{num:'1',name:'김가상'},{num:'2'},{num:'3',name:'박가상'}],'이름만 — 번호는 자리 번호 그대로');
});

test('배선 — scout.html 은 스크립트 한 줄 · 오프라인 목록 · 저장은 원래 길',()=>{
  const s=read('studio/scout.html'),m=read('studio/match-opp-plus.js');
  assert.ok(s.includes('<script src="match-opp-plus.js"></script>'));
  assert.ok(read('sw.js').includes("'/studio/match-opp-plus.js'"));
  assert.ok(m.includes('win.matchQueueSave()')&&m.includes('win.matchCanEdit()'),'원래 저장 길 · 권한');
  assert.ok(!/localStorage|catch\s*\(\s*_?\s*\)\s*\{\s*\}/.test(m),'새 저장 키 · 빈 catch 없음');
});

test('보관함 «＋ 만들기»에 «상대 분석» 카드 — 미팅 자료와 같은 길에 종류만 상대 분석', () => {
  const src = require('fs').readFileSync(require.resolve('../studio/board-meet-form.js'), 'utf8');
  assert.match(src, /function oppCard\(\)/);
  assert.match(src, /n\.textContent === '미팅 자료'/, '«미팅 자료» 카드를 찾아 그 뒤에');
  assert.match(src, /wantOpp = Date\.now\(\); meet\.click\(\)/, '그 카드를 대신 누른다');
  assert.match(src, /var k0 = wantOpp && Date\.now\(\) - wantOpp < 4000 \? 'opp' : 'prep'; wantOpp = 0;/, '한 번만 · 곧바로');
  assert.match(src, /tagPending\(k0\)/); assert.match(src, /canKind: true, kind: k0/);
});
