'use strict';
// 3.123 — 오류 제보 b4578ca1: «보드 가져오기»가 장면 29개를 만든 페이지를 덮었다.
// 이제 지금 페이지에 내용이 있으면 새 페이지로 가져온다(board-import-safe.js). 화면 흐름은 tests/browser/board-import-safe-3123.mjs.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const S=require('../studio/board-import-safe.js');
const root=path.join(__dirname,'..');

test('지킬 내용: 선수 · 장비 · 그림 · 장면 2개 이상', ()=>{
  const blank={players:[],equipment:[],drawings:[],ball:null};
  assert.equal(S.hasContent(blank,{frames:[]}),false,'새 빈 페이지');
  assert.equal(S.hasContent(blank,{frames:[{snap:blank}]}),false,'장면 하나는 판 그대로');
  assert.equal(S.hasContent(blank,null),false);
  assert.equal(S.hasContent({...blank,players:[{id:1}]},null),true,'선수');
  assert.equal(S.hasContent({...blank,equipment:[{id:1}]},null),true,'장비');
  assert.equal(S.hasContent({...blank,drawings:[{id:1}]},null),true,'그림');
  assert.equal(S.hasContent(blank,{frames:[{},{}]}),true,'장면 둘');
  assert.equal(S.hasContent(null,null),true,'판을 모르면 지킨다');
});

test('안내 글: 새 동작 · 맥이 아니면 Ctrl+Z', ()=>{
  const desc='보관함의 작전판만 보입니다 · 지금 페이지에 올리고, «보드 저장»하면 이 자료도 같은 내용으로 저장돼요(연결 표시의 ×로 끊기) · ⌘Z 로 되돌리기';
  const mac=S.texts(desc,true),win=S.texts(desc,false);
  assert.match(mac,/지금 페이지에 내용이 있으면 새 페이지로 가져와요\(원래 페이지는 그대로\) · 가져온 페이지는 «저장»하면 이 자료도/);   // 3.137 — 단추 이름은 «저장»(3.077)
  assert.match(mac,/⌘Z 로 되돌리기/);
  assert.match(win,/Ctrl\+Z 로 되돌리기/);
  assert.doesNotMatch(win,/⌘Z/);
  assert.equal(S.texts('보관함에 저장한 작전판을 골라 지금 페이지에 올립니다 (⌘Z 로 되돌리기)',true),'보관함에 저장한 작전판을 골라 가져옵니다 — 지금 페이지에 내용이 있으면 새 페이지로 (⌘Z 로 되돌리기)');
  assert.equal(S.texts('«판» 가져옴 · ⌘Z 되돌리기',false),'«판» 가져옴 · Ctrl+Z 되돌리기','알림');
  assert.equal(S.texts(null,false),'');
});

test('맥 판정', ()=>{
  assert.equal(S.isMac({platform:'MacIntel'}),true);
  assert.equal(S.isMac({platform:'iPhone'}),true);
  assert.equal(S.isMac({platform:'Win32'}),false);
  assert.equal(S.isMac({platform:'',userAgent:'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'}),true);
  assert.equal(S.isMac(null),false);
});

test('작전판이 이 모듈을 읽고, 앱이 오프라인에도 싣는다', ()=>{
  const html=fs.readFileSync(path.join(root,'studio/board.html'),'utf8');
  assert.ok(html.includes('<script src="board-import-safe.js"></script>'));
  // board.html 본문이 감쌀 대상을 그대로 가지고 있다 — 이름이나 글이 바뀌면 이 모듈도 고친다
  assert.ok(/async function openBoardImport\(\)/.test(html),'openBoardImport 는 함수 선언(window 속성)');
  assert.ok(html.includes('지금 페이지에 올리고, «보드 저장»하면 이 자료도'),'창 안내 글');
  assert.ok(html.includes('보관함에 저장한 작전판을 골라 지금 페이지에 올립니다'),'단추 설명 글');
  assert.ok(html.includes('add1.textContent="＋ "+_pw;'),'«＋ 페이지» 단추');
  const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
  assert.ok(sw.includes("'/studio/board-import-safe.js'"));
});

test('3.137 — 여러 페이지 작전판은 1페이지 장면으로 가져온다(제보 0917a39f 조사 · 옛 저장본은 d.frames 가 다른 페이지 것)', ()=>{
  const toFrames=a=>(a&&Array.isArray(a.frames)&&a.frames.length>1)?a.frames.map(f=>({...f})):null;
  const pg=n=>({snap:{players:[{id:n}]},anim:{frames:Array.from({length:n},(_,i)=>({snap:{i}}))}});
  const d={libId:'V1',type:'board',name:'판',snap:pg(6).snap,frames:pg(29).anim.frames,pages:[pg(6),pg(16),pg(29)]};
  const o=S.pageOneItem(d,toFrames);
  assert.notEqual(o,d,'사본');assert.equal(d.frames.length,29,'원본은 그대로');
  assert.equal(o.frames.length,6,'1페이지 장면');assert.equal(o.libId,'V1');assert.equal(o.pages,d.pages);
  assert.deepEqual(S.pageOneItem({...d,pages:[{snap:{},anim:{frames:[{}]}}]},toFrames).frames,[],'1페이지에 장면이 없으면 빈 목록');
  const one={libId:'V2',type:'board',snap:{},frames:[{},{}]};
  assert.equal(S.pageOneItem(one,toFrames),one,'한 페이지 작전판은 그대로');
  const tr={type:'train',pages:[pg(3)],frames:[]};assert.equal(S.pageOneItem(tr,toFrames),tr,'작전판만');
});

test('3.142 — 여러 페이지 작전판은 저장된 페이지와 애니메이션 전체를 가져온다', ()=>{
  const pg=n=>({snap:{players:[{id:n}]},anim:{frames:Array.from({length:n},(_,i)=>({snap:{i}}))}});
  const pages=[pg(6),pg(16),pg(14)];
  const d={type:'board',snap:pages[0].snap,pages};
  assert.deepEqual(S.importPages(d),pages,'페이지와 애니메이션을 손실 없이 페이지 관리자에 넘긴다');
  assert.equal(S.importPages(d)[0],pages[0],'페이지 객체는 변형하지 않는다');
  assert.deepEqual(S.importPages(d).map(p=>p.anim.frames.length),[6,16,14]);
  assert.equal(S.importPages({type:'board',snap:{},pages:[pg(6)]}),null,'한 페이지는 기존 가져오기 동작');
  assert.equal(S.importPages({type:'train',snap:{},pages}),null,'작전판만');
  assert.equal(S.importPages({type:'board',snap:{},pages:[pg(6),null]}),null,'유효한 페이지가 둘 이상일 때만');
});

test('3.440 — 한 장뿐인 작업 보드의 첫 장에 선수만 있어도 여러 페이지 가져오기가 그 장을 걷지 않는다', async ()=>{
  // 실제 install → 가져오기 창의 줄을 감싼 단추를 누른다. book.append 의 둘째 인자 = 첫 장을 지킬까
  const calls=[],said=[];
  const btn={textContent:'여러 장 가져오기',onclick(){ assert.fail('여러 페이지 자료는 원래 동작(지금 페이지에 올리기)으로 가지 않는다'); },querySelector:()=>({textContent:'여러 장'})};
  const ov={querySelectorAll:s=>s==='button'?[btn]:[],remove(){}};
  const doc={readyState:'complete',body:{classList:{contains:()=>false}},getElementById:id=>id==='bdImportOverlay'?ov:null};
  const pg=n=>({snap:{players:[{id:n}]}});
  const item={type:'board',snap:pg(1).snap,pages:[pg(1),pg(2)]};
  const win={document:doc,navigator:{platform:'MacIntel'},toast:m=>said.push(m),libGet:async()=>[item],_animToFrames:()=>null,
    __psPages:{pg:()=>null,book:{append:(arr,keepFirst)=>{calls.push([arr.length,keepFirst]);return arr.length;}}}};
  win.openBoardImport=async function(){ await win.libGet(); };
  S.install(win);
  const blank={players:[],equipment:[],drawings:[]};
  try{
    await win.openBoardImport();
    assert.equal(btn.onclick.__psSafe,true);
    global.state={...blank,players:[{id:'w1'}]};global.anim={frames:[]};btn.onclick();
    global.state={...blank};btn.onclick();
    global.state={...blank,drawings:[{id:'d'}]};btn.onclick();
    global.state={...blank};global.anim={frames:[{},{}]};btn.onclick();
  }finally{ delete global.state;delete global.anim; }
  assert.deepEqual(calls,[[2,true],[2,false],[2,true],[2,true]],'선수만 · 빈 장 · 그림 · 장면 둘');
  assert.equal(said.length,4);assert.match(said[0],/«여러 장» 2페이지를 가져왔습니다/);
  // board.html — 둘째 인자가 있으면 첫 장을 걷지 않는다. 패턴북의 «작전판에서 가져오기»는 인자 하나(빈 첫 시퀀스를 걷는 예전 동작 그대로)
  const html=fs.readFileSync(path.join(root,'studio/board.html'),'utf8');
  assert.ok(html.includes('append:function(arr,k){'));
  assert.ok(html.includes('if(at===1&&!k&&_bkBlank(pages[0])){ pages.splice(0,1); at=0; }'));
  assert.ok(html.includes('try{ n=p.append(seqs); }catch(_){ n=0; }'),'패턴북 쪽은 그대로');
  assert.ok(fs.readFileSync(path.join(root,'tests/browser/run-critical.mjs'),'utf8').includes("'board-import-keep-first-3440'"),'브라우저 시험이 CI 묶음에 있다');
});

test('3.137 — 보관함 저장의 대표 장면 = 1페이지(board.html)', ()=>{
  const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','studio','board.html'),'utf8');
  assert.ok(html.includes('if(pages&&pages[0]){ try{ frames=_animToFrames(pages[0].anim); }catch(_){ frames=null; } }'),'여러 페이지면 1페이지 장면(패턴북만이 아니다)');
  assert.ok(!html.includes('if(window.__vaultBook&&pages&&pages[0]){ try{ frames=_animToFrames'),'패턴북만 고르던 옛 조건이 없다');
});
