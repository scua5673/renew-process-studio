'use strict';
/* 3.404 — 보관함 여러 개 선택 · 마우스 바로 끌기 · 두 번 눌러 제목 변경(제보 e0a86af0) · 로빙 패스 단축키(06a7eb5b) */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const M=require('../studio/board-vault-multi.js'),K=require('../studio/board-shortcuts.js');
const board=fs.readFileSync(path.join(__dirname,'../studio/board.html'),'utf8'),sw=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
test('고르기 셈 — 더하고 빼기 · 사이 · 끌어 옮길 것',()=>{
  assert.deepEqual(M.toggle(['a'],'b'),['a','b']);assert.deepEqual(M.toggle(['a','b'],'a'),['b']);
  assert.deepEqual(M.range(['a','b','c','d'],'d','b',['a']),['a','b','c','d']);
  assert.deepEqual(M.range(['a','b','c'],'zz','c',[]),['c'],'기준이 화면에 없으면 그 줄만');
  assert.deepEqual(M.range(['a','b'],'a','zz',['a']),['a']);
  assert.deepEqual(M.moving(['a','b','c'],['c','a'],'a'),['a','c'],'보이는 차례대로');
  assert.deepEqual(M.moving(['a','b','c'],['c','a'],'b'),['b'],'고르지 않은 줄을 끌면 그 줄만');
  assert.deepEqual(M.moving(['a','b','c'],['a','gone'],'a'),['a'],'화면에 없는 것은 세지 않는다');
  assert.equal(M.ids('x'),'x','고른 것이 없으면 그대로');
});
test('board.html 배선 — 한 차례에 여럿 · 남의 자료는 빼고 · 마우스 바로 끌기 · 두 번 눌러 제목 변경',()=>{
  assert.ok(board.includes('vaultMoveItemTo(PSVaultMulti.ids(dg.libId),z.dest)'));
  assert.ok(board.includes('var ids=[].concat(libId),n=0;lib.forEach(function(it){if(ids.indexOf(it.libId)>=0&&itemMine(it)){it.folder=dest||"";it.editedAt=Date.now();n++;}});'));
  assert.ok(board.includes('if(n)return libSet(lib)'),'옮긴 것이 없으면 쓰지 않는다');
  assert.ok(board.includes('if(e.pointerType==="mouse")_dgArm();else _dgStart=null;'));
  assert.ok(board.includes('card.ondblclick=function(e){if(canEdit&&!e.target.closest("button"))vaultRenameItem(d);};'));
  assert.ok(board.includes('var _dz0=dropZones;dropZones=[];')&&board.includes('dropZones=_dz0.concat(dropZones);return;'),'다시 그리지 않은 회차는 놓을 자리를 지킨다');
  assert.ok(board.includes('<script src="board-vault-multi.js"></script>'));assert.ok(sw.includes("'/studio/board-vault-multi.js'"));
  assert.ok(Buffer.byteLength(board)<=2560000);
});
test('로빙 패스 단축키 — 패스 도구가 아니면 로빙을 켠 채 패스 도구로',()=>{
  const calls=[];let clicks=0;
  const mk=(tool,lob)=>({state:{tool,drawLob:lob,drawings:[]},sel:null,multiSel:null,__csView:'board',toast:m=>calls.push(m),
    document:{body:{classList:{contains:()=>false}},activeElement:null,getElementById:()=>null,querySelector:s=>s==='[data-tool="pass"]'?{click(){clicks++;}}:null}});
  let w=mk('move',false);K.run(w,'passLobToggle');assert.equal(w.state.drawLob,true);assert.equal(clicks,1);
  w=mk('run',true);K.run(w,'passLobToggle');assert.equal(w.state.drawLob,true,'이미 로빙이어도 끄지 않고 도구만');assert.equal(clicks,2);
  w=mk('pass',true);K.run(w,'passLobToggle');assert.equal(w.state.drawLob,false,'패스 도구에서는 로빙 ↔ 땅볼');assert.equal(clicks,2);
  w=mk('pass',false);K.run(w,'passLobToggle');assert.equal(w.state.drawLob,true);assert.equal(clicks,2);
  const p={type:'pass'};w=mk('move',false);w.state.drawings=[p];w.sel={type:'drawing',ref:p};w.pushUndo=()=>{};
  K.run(w,'passLobToggle');assert.equal(p.lob,true,'고른 패스가 있으면 그 패스를 바꾸고 도구는 그대로');assert.equal(clicks,2);
});
