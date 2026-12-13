const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('fs'),path=require('path');
const board=fs.readFileSync(path.join(__dirname,'..','studio','board.html'),'utf8');

/* 3.017 — 사용자 «토큰 크기가 다른 작업물들 불러올 때 막 변경되는데 변경되지 않게 · 작업물마다 보드 설정 했던 것들 전부 각각 저장되게» */
test('3.017 moving between pages of one work keeps the board settings; opening a work uses its own',()=>{
  /* 3.440 — 한 작업물 안에 «설정 묶음»이 생겼다(board-look-group.js): 같은 묶음일 때만 지금 설정을 둔다. 묶음이 없으면 예전 그대로 */
  assert.match(board,/function loadIdx\(i,keep\)\{ try\{ window\.loadSnap\(pages\[i\]\.snap\|\|\{\},PSLookGroup\.keep\(pages,i,keep\)\?\{keepLook:true\}:undefined\);/);
  assert.match(board,/if\(keep\)_lookStampPages\(\); \}/,'the page and its scenes get the current settings');
  for(const s of [
    'idx++; loadIdx(idx,true);clearHistory(1);',                        // ＋ 페이지(3.271 — 추가 · 복제 · 삭제는 기록을 비우는 대신 표식 1: board-page-history 가 되돌리기 한 줄로 적는다)
    'pages.splice(i+1,0,_cp); idx=i+1; loadIdx(idx,true);',              // 복제
    '/* 2.990 — 시퀀스를 고르면 국면 지도는 걷힌다 */ idx=i; loadIdx(idx,true);', // 고르기
    'else if(idx===i)idx=Math.max(0,i-1); loadIdx(idx,true);',           // 지우기
    '      idx=at+1; loadIdx(idx,true);clearHistory();render();persist();', // 미팅 세트
    'pages.splice(_at,0,p); idx=_at; loadIdx(idx,true);',                // 패턴북 시퀀스 더하기
    '        idx=at; loadIdx(idx,true);clearHistory();render(); _bkTouch(); return arr.length; },' // 작전판에서 가져온 시퀀스
  ])assert.ok(board.includes(s),s);
  /* 작업물을 새로 열 때는 그 작업물의 설정 */
  assert.ok(board.includes('window.__pendingBoardPages=null; PSBoardDraft.restorePage(window,loadIdx,idx);clearHistory();'),'reload applies that work through the stored-page guard without keepLook');
  assert.match(board,/if\(reloadFirst\)loadIdx\(idx\); \}/,'opening vault pages');
  assert.match(board,/if\(pages\)loadIdx\(idx\);\n/,'«↶ 이전 보드» restores that work as it was');
});

test('3.017 every page (and its scenes) carries the one setting of the work',()=>{
  const fn=/function _lookStampPages\(\)\{[\s\S]*?\n    try\{ window\.__lookStampScenes&&window\.__lookStampScenes\(\); \}catch\(_\)\{\} \}/.exec(board);assert.ok(fn,'_lookStampPages');
  assert.match(fn[0],/pages\.forEach\(function\(p\)\{ if\(!p\|\|!PSLookGroup\.same\(p,pages\[idx\]\)\)return; st\(p\.snap\); try\{ if\(p\.anim&&Array\.isArray\(p\.anim\.frames\)\)p\.anim\.frames\.forEach\(function\(f\)\{ if\(f\)st\(f\.snap\); \}\); \}catch\(_\)\{\} \}\);/,'3.440 — 같은 묶음의 페이지에만');
  assert.match(board,/pages\[idx\]\.snap=snap;pages\[idx\]\.thumb=thumb;pages\[idx\]\.anim=animation;\n    PSLookGroup\.on\(pages\[idx\]\);if\(pages\.length>1\)_lookStampPages\(\);/,'stamped whenever the current page is captured (save · export · thumbnails)');
  assert.match(board,/window\.__lookStampScenes=function\(\)\{ lookStampScenes\(\); \};/);
});

/* 3.440 — 뒤집혔다(사용자 12/13 «보드 가져오기 하면 토큰이 너무 크게 나와 — 보관함에서 볼 때와 똑같이 보이게»).
   가져온 페이지는 그 자료의 설정 그대로 · 원래 있던 페이지는 그대로. 행동은 tests/board-look-group-3440.test.cjs · browser board-import-own-look-3440 */
test('3.440 «보드 가져오기» brings the work as the vault shows it — its own settings, on its own pages',()=>{
  const fn=/async function openBoardImport\(\)\{[\s\S]*?\n\}\n/.exec(board);assert.ok(fn);
  assert.match(fn[0],/try\{ PSLookGroup\.load\(window,snap\); \}catch\(_\)\{\}/);
  assert.ok(!/keepLook/.test(fn[0]),'the current board’s settings are no longer forced on the imported page');
  assert.match(fn[0],/__animLoad\(d\.frames\); \} else if\(window\.__animReset\)\{ __animReset\(\); \} \}catch\(_\)\{\}\n      try\{ lookStampScenes\(\); \}catch\(_\)\{\}/,'imported scenes play at the imported page’s size');
});

test('3.017 the «보드 저장» write-back keeps the linked work’s own settings',()=>{
  assert.match(board,/function lookKeepOf\(dst,src\)\{ if\(!dst\|\|typeof dst!=="object"\|\|!src\)return dst; lookKeys\(\)\.concat\(\["tokV"\]\)\.forEach\(function\(k\)\{ if\(Object\.prototype\.hasOwnProperty\.call\(src,k\)\)dst\[k\]=src\[k\]; else delete dst\[k\]; \}\); return dst; \}/);
  const fn=/async function boardLinkWriteBack\(onlyCurrent\)\{[\s\S]*?\n\}\n/.exec(board);assert.ok(fn);
  assert.match(fn[0],/snap=lookKeepOf\(dc\(snap\),_own\);/,'a copy — the board’s own page is not touched');
  assert.match(fn[0],/anim=dc\(anim\); anim\.frames\.forEach\(function\(f\)\{ if\(f\)lookKeepOf\(f\.snap,_own\); \}\);/);
  assert.match(fn[0],/frames=dc\(frames\); frames\.forEach\(function\(f\)\{ if\(f\)lookKeepOf\(f\.snap,_own\); \}\);/);
  assert.match(fn[0],/if\(JSON\.stringify\(lookOf\(snap\)\)!==_lb\)\{ try\{ var _t=window\.__snapToThumb&&window\.__snapToThumb\(snap\); if\(_t\)thumb=_t; \}catch\(_\)\{\} \}/,'thumbnail redrawn in that work’s settings');
});
