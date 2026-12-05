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
  assert.deepEqual(n.sum,['예상 포메이션 — 4-4-2'],'상대 BEST 장의 메모');
  assert.deepEqual(n.t,{sum:['결론 — 결론','예상 포메이션 — 4-4-2'],rec:['11/30 A · 1:0 승'],key:[],plan:[]},'글 장에 채울 줄');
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

test('글 장 다섯 — 양식 차례로 끼우고, 표지와 같은 모양(slide.cover) + textPage 표식', () => {
  assert.deepEqual(F.OPP_TEXT.map(e=>e.t),['한 장 요약','최근 경기','핵심 선수','경기 계획','오늘 세 가지']);
  const sn={pitchSpec:'fifa',players:[{id:1,team:'blue',num:'1',pos:'GK',x:100,y:370}],ball:null};
  const list=['BEST 11','하이블록','미드블록','빌드업','전진 · 전개','침투 · 마무리','로우블록','코너킥 수비','코너킥 공격'].map(t=>({title:t,raw:sn,snap:sn}));
  const out=F.oppSlides(list,{us:'433',op:'433'},'11',{mpp:10,cx:555,cy:370},null);
  assert.deepEqual(out.map(e=>e.title),['한 장 요약','최근 경기','상대 BEST 11','핵심 선수','상대 빌드업','상대 전진 · 마무리','상대 압박','상대 블록 · 골문 수비','상대 수비→공격','상대 공격→수비','상대 세트피스 공격','상대 세트피스 수비','경기 계획','오늘 세 가지']);
  out.filter(e=>e.text).forEach(e=>assert.deepEqual(e.snap.players,[],'글 장의 판은 빈 판'));
  const c=F.textCover(F.OPP_TEXT[0],false),p=F.textCover(F.OPP_TEXT[0],true,['결론 — 가상',' ','강점 — 가상']);
  // 3.409 — 줄 하나 = 카드 하나: 글(첫 칸부터) → 꼬리표 → 제목 → 영문 머리. 어두운 바탕 · 도형(shapes)
  assert.equal(c.v,1);assert.equal(c.format,'landscape');assert.equal(c.background,'#0c111c');
  assert.deepEqual(c.blocks.slice(0,5).map(b=>b.text),['','','','',''],'빈 장 — 줄 글은 비어 있고');
  assert.deepEqual(c.blocks.slice(5,10).map(b=>b.text),['결론','강점','약점','우리가 노릴 곳','조심할 것'],'꼬리표가 길잡이');
  assert.equal(c.blocks[10].text,'한 장 요약');assert.equal(c.blocks[11].text,'SUMMARY');
  assert.ok(c.shapes.length>=6,'줄 카드 다섯 + 제목 옆 막대');
  assert.equal(p.format,'portrait');assert.deepEqual(p.blocks.slice(0,4).map(b=>b.text),['가상','가상','결론','강점'],'적은 줄이 있으면 그 줄');
  assert.deepEqual(F.textRows(F.OPP_TEXT[4],['1. 가','2) 나']).map(r=>r.tag+r.text),['1가','2나'],'번호 줄 — 앞 번호는 걷는다');
  const long=F.textCover(F.OPP_TEXT[0],false,['결론 — '+'가'.repeat(200)]);assert.ok(long.blocks[0].size<22,'긴 줄은 글자를 줄여 카드 안에');
  const C=require('../studio/board-meet-cover.js');
  assert.ok(C.isCover({cover:c,textPage:true})&&!C.isTitle({cover:c,textPage:true})&&C.isTitle({cover:c}),'글 장은 표지가 아니다');
  assert.deepEqual(C.normalize(c).blocks.map(b=>b.text),c.blocks.map(b=>b.text),'표지 모델 그대로');
  assert.equal(C.normalize(c).shapes.length,c.shapes.length,'도형은 남고');assert.ok(!('shapes' in C.normalize({blocks:[]})),'옛 표지엔 칸이 없다');
  assert.ok(C.svg(c).indexOf('pointer-events="none"')>0,'도형은 글자 뒤 · 누르지 않는다');
  const b=read('studio/board.html');
  assert.ok(b.includes('points:t.points||[],cover:t.cover,textPage:t.textPage}); });'),'경기 길 — 글 장을 받는다');
});

test('부팅 때 경기 문서를 읽지 않는다 — matchGet/matchLoad 는 일정 병합 · 저장을 해서 선수단 · 스카우팅 저장 확인과 겹친다', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../studio/match-opp-plus.js'), 'utf8');
  const hook = src.slice(src.indexOf('function hook()'), src.indexOf("if (doc.readyState === 'loading')")).replace(/\/\/.*$/gm, '');
  assert.ok(hook.length > 50);
  assert.ok(!/\bcur\(\)|matchGet|matchLoad|midNow\(\)/.test(hook), '부팅 길에서 경기 문서를 읽지 않는다');
  assert.match(hook, /matchWorkspace/);
});
