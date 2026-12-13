// 3.440 — 사용자(12/13) «작업 보드에서 보드 가져오기 하면 토큰이 너무 크게 나와 — 보관함에서 볼 때와 똑같이 보이게».
// 가져온 페이지는 그 자료의 보드 설정 그대로 · 원래 있던 페이지는 그대로 → 한 작업물 안의 «설정 묶음»(studio/board-look-group.js).
// 화면 흐름은 tests/browser/board-import-own-look-3440.mjs
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const G=require('../studio/board-look-group.js');

/* board.html 의 페이지 묶음이 하는 일만 흉내 낸다: capture(지금 판을 페이지에 담고 같은 묶음에 설정을 적는다) · loadIdx(페이지를 올린다) */
function book(pages,look){
  const b={pages,idx:0,look};
  b.capture=()=>{ b.pages[b.idx].look=b.look; G.on(b.pages[b.idx]); b.pages.forEach(p=>{ if(G.same(p,b.pages[b.idx]))p.look=b.look; }); };
  b.load=(i,keep)=>{ if(!G.keep(b.pages,i,keep))b.look=b.pages[i].look; b.idx=i; if(keep)b.pages.forEach(p=>{ if(G.same(p,b.pages[b.idx]))p.look=b.look; }); };
  b.go=i=>{ b.capture(); b.load(i,true); };
  return b;
}

test('가져온 적 없는 작업물은 예전 그대로 — 표식이 생기지 않고, 페이지를 넘겨도 지금 설정을 둔다(3.017)',()=>{
  const b=book([{look:'S'},{look:'old'}],'S');
  b.go(1);
  assert.equal(b.look,'S','넘겨도 그대로');
  assert.deepEqual(b.pages.map(p=>p.look),['S','S'],'모든 페이지가 한 설정');
  assert.ok(b.pages.every(p=>!('lookG' in p)),'표식 없음');
  assert.equal(G.keep(b.pages,0,false),false,'작업물을 새로 열 때는 그 페이지의 것');
});

test('여러 페이지를 가져오면 — 가져온 페이지들은 한 묶음으로 제 설정, 원래 페이지는 그대로',()=>{
  const b=book([{look:'BIG',name:'페이지 1'}],'BIG');
  const src=[{look:'small',name:'전체선수'},{look:'small',name:'신입생'}];
  const mine=G.own(b.pages,src);
  assert.ok(src.every(p=>!('lookG' in p)),'보관함에서 읽은 원본은 건드리지 않는다');
  assert.equal(b.pages[0].lookG,G.BASE,'있던 페이지는 바탕 묶음으로 못 박힌다');
  assert.equal(mine[0].lookG,mine[1].lookG,'한 번에 가져온 페이지는 한 묶음');
  assert.notEqual(mine[0].lookG,G.BASE);
  // book.append 가 하는 일: capture → 끝에 붙임 → 첫 것으로
  b.capture(); mine.forEach(p=>b.pages.push(p)); b.load(1,true);
  assert.equal(b.look,'small','가져온 페이지는 보관함에서 보던 설정');
  assert.deepEqual(b.pages.map(p=>p.look),['BIG','small','small']);
  b.go(0); assert.equal(b.look,'BIG','원래 페이지는 그대로');
  b.go(2); assert.equal(b.look,'small');
  // 묶음 안에서는 3.017 그대로 — 한 페이지에서 바꾸면 같은 묶음이 함께, 다른 묶음은 그대로
  b.look='mid'; b.go(1);
  assert.equal(b.look,'mid'); assert.deepEqual(b.pages.map(p=>p.look),['BIG','mid','mid']);
  b.go(0); b.look='HUGE'; b.go(1);
  assert.deepEqual(b.pages.map(p=>p.look),['HUGE','mid','mid']);
});

test('새 페이지(＋ · 미팅 세트)는 보던 페이지의 묶음을 잇고, 복제는 원본의 묶음',()=>{
  const b=book([{look:'BIG'}],'BIG');
  b.capture(); G.own(b.pages,[{look:'small'}]).forEach(p=>b.pages.push(p)); b.load(1,true);
  const g=b.pages[1].lookG;
  // 가져온 페이지에서 «＋ 페이지» — blankSnap 은 지금 설정을 싣는다
  b.capture(); b.pages.splice(2,0,{look:b.look}); b.load(2,true);
  assert.equal(b.pages[2].lookG,g,'보던 묶음');
  assert.equal(b.look,'small');
  // 바탕 페이지에서 «＋ 페이지»
  b.go(0); b.capture(); b.pages.splice(1,0,{look:b.look}); b.load(1,true);
  assert.equal(b.pages[1].lookG,G.BASE); assert.equal(b.look,'BIG');
  // 표식 없는 페이지가 여럿(미팅 세트 8장)이어도 한 번에 잇는다
  b.capture(); b.pages.push({look:b.look},{look:b.look}); b.load(b.pages.length-2,true);
  assert.deepEqual(b.pages.slice(-2).map(p=>p.lookG),[G.BASE,G.BASE]);
});

test('묶음을 가진 자료를 가져오면 묶음마다 새 이름으로 — 그 안의 나뉨은 그대로, 지금 작업물의 묶음과 섞이지 않는다',()=>{
  const mine=G.own([{lookG:'gA'}],[{lookG:'gA',n:1},{n:2},{lookG:'gA',n:3},{lookG:G.BASE,n:4}]);
  assert.equal(mine[0].lookG,mine[2].lookG); assert.equal(mine[1].lookG,mine[3].lookG,'표식 없음 = 바탕 묶음');
  assert.notEqual(mine[0].lookG,mine[1].lookG);
  assert.ok(mine.every(p=>p.lookG!=='gA'&&p.lookG!==G.BASE),'새 이름');
  assert.notEqual(G.fresh(),G.fresh());
});

test('실패해도 페이지는 열린다 — keep 은 던지지 않는다',()=>{
  assert.equal(G.keep(null,0,true),false); assert.equal(G.keep([null],0,true),false);
  const bad=[{}]; Object.defineProperty(bad,'some',{value(){ throw new Error('x'); }});
  assert.equal(G.keep(bad,0,true),true,'예전 값');
});

/* 지금 페이지에 가져오기(한 페이지 자료 · 빈 페이지) + ⌘Z · 다시 실행 */
function win(pages,idx){
  const w={loaded:[],__psPages:{pg:()=>pages,book:{idx:()=>idx}}};
  w.loadSnap=(s,o)=>w.loaded.push([s,o]);
  w.undoLast=()=>{ if(!global.undoStack.length)return; global.redoStack.push({board:'now'}); global.undoStack.pop(); };
  w.redoLast=()=>{ if(!global.redoStack.length)return; global.undoStack.push({board:'now'}); global.redoStack.pop(); };
  return w;
}
test('지금 페이지에 가져오기 — 그 자료의 설정으로 올리고(keepLook 없이) 이 페이지만 새 묶음, ⌘Z 하면 묶음도 돌아간다',()=>{
  global.undoStack=[{board:'before import'}]; global.redoStack=[];
  try{
    const pages=[{name:'페이지 1',snap:{tokenScale:0.5,players:[1]},anim:{frames:[{snap:{tokenScale:0.5}}]}},{name:'새 페이지',snap:{tokenScale:0.5}},{name:'다른 묶음',lookG:'gX',snap:{tokenScale:0.9}}],w=win(pages,1),snap={tokenScale:0.36};
    w.__lookNow=()=>({tokenScale:0.7,tokV:2});   // 이 페이지에서 방금 0.7 로 바꿨다 — 아직 1페이지에 안 적혔다
    G.wrapHistory(w);
    G.load(w,snap);
    assert.deepEqual(w.loaded,[[snap,undefined]],'그 자료의 설정으로');
    assert.deepEqual([pages[0].snap.tokenScale,pages[0].anim.frames[0].snap.tokenScale,pages[0].snap.players.length],[0.7,0.7,1],'떠나기 전에 같은 묶음에 지금 설정을 적는다 — 사람은 그대로');
    assert.equal(pages[2].snap.tokenScale,0.9,'다른 묶음은 건드리지 않는다');
    assert.equal(pages[0].lookG,G.BASE,'다른 페이지는 못 박는다');
    const g=pages[1].lookG; assert.ok(g&&g!==G.BASE,'이 페이지는 새 묶음');
    w.undoLast();
    assert.equal(pages[1].lookG,G.BASE,'되돌리면 원래 묶음으로');
    w.redoLast();
    assert.equal(pages[1].lookG,g,'다시 실행하면 가져온 묶음으로');
    w.undoLast();
    assert.equal(pages[1].lookG,G.BASE,'또 되돌려도');
    // 되돌리기 줄은 JSON 사본으로 오간다(보관함이 판을 빌릴 때) — 표식은 글자뿐이라 사본에서도 산다 · 페이지를 통째로 물고 다니지 않는다
    w.redoLast(); assert.equal(pages[1].lookG,g);
    assert.deepEqual(Object.keys(global.undoStack[global.undoStack.length-1].__lookG).sort(),['redo','undo']);
    assert.ok(JSON.stringify(global.undoStack).length<200,'기록에 페이지가 실리지 않는다');
    global.undoStack=JSON.parse(JSON.stringify(global.undoStack));
    w.undoLast(); assert.equal(pages[1].lookG,G.BASE,'사본이 된 줄로도 되돌린다');
    // 다른 줄을 되돌릴 때는 건드리지 않는다
    global.undoStack.push({board:'move a token'}); pages[1].lookG='keep';
    w.undoLast(); assert.equal(pages[1].lookG,'keep');
    // 그 페이지가 이미 다른 묶음이면(표식과 안 맞는다) 건드리지 않는다
    global.redoStack.length=0; global.redoStack.push({board:'import again',__lookG:{undo:G.BASE,redo:'gZ'}}); pages[1].lookG='other';
    w.redoLast(); assert.equal(pages[1].lookG,'other');
  }finally{ delete global.undoStack; delete global.redoStack; }
});
test('한 장짜리 보드(페이지 묶음이 없다)에 가져오면 표식 없이 — 보드 전체가 그 설정',()=>{
  global.undoStack=[{board:'x'}]; global.redoStack=[];
  try{
    const w={loaded:[],__psPages:{pg:()=>null,book:{idx:()=>0}},loadSnap(s,o){ this.loaded.push([s,o]); }};
    G.load(w,{a:1});
    assert.deepEqual(w.loaded,[[{a:1},undefined]]);
    assert.equal(global.undoStack[0].__lookG,undefined);
  }finally{ delete global.undoStack; delete global.redoStack; }
});

test('연결 — board.html 은 네 군데로 잇고, 모듈은 페이지 묶음보다 먼저 실린다 · 서비스워커 목록',()=>{
  const html=fs.readFileSync(path.join(root,'studio/board.html'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
  const tag=html.indexOf('<script src="board-look-group.js"></script>');
  assert.ok(tag>0&&tag<html.indexOf('window.__psPagesInit=1'),'페이지 묶음 스크립트보다 앞');
  for(const s of ['PSLookGroup.on(pages[idx]);','PSLookGroup.keep(pages,i,keep)','PSLookGroup.same(p,pages[idx])','PSLookGroup.load(window,snap)'])assert.equal(html.split(s).length,2,s);
  assert.ok(sw.includes("'/studio/board-look-group.js'"));
  const safe=fs.readFileSync(path.join(root,'studio/board-import-safe.js'),'utf8');
  assert.match(safe,/LG\.own\(win\.__psPages\.pg\(\), pages\)/,'여러 페이지 자료는 묶음 표식을 달아 붙인다');
  assert.ok(fs.readFileSync(path.join(root,'tests/browser/run-critical.mjs'),'utf8').includes("'board-import-own-look-3440'"),'브라우저 시험이 CI 묶음에 있다');
  const build=fs.readFileSync(path.join(root,'studio/app.html'),'utf8').match(/window\.PS_BUILD='([0-9.]+)'/)[1];assert.ok(Number(build)>=3.44,'3.440 이 판을 올렸다');
  assert.ok(require('../studio/release-notes.js').entries().some(e=>/^v3\.440 · /.test(e.title)));
});
