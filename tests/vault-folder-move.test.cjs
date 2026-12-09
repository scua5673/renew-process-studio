'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const move=require('../studio/vault-folder-move.js');

test('folder picker offers root and peers but never itself or its descendants',()=>{
  assert.deepEqual(move.destinations('공격',['공격','공격/측면','수비','세트피스/코너']),['','세트피스/코너','수비']);
  assert.deepEqual(move.destinations('세트피스/코너',['세트피스','세트피스/코너','세트피스/코너/공격']),['','세트피스']);
});

test('the scoped folder menu opens the picker with its scoped move functions',()=>{
  const board=fs.readFileSync(path.join(__dirname,'../studio/board.html'),'utf8');
  const start=board.indexOf('function folderMenu('),end=board.indexOf('function vaultDelFolder(',start),menu=board.slice(start,end);
  assert.match(menu,/mi\("폴더 이동…"/);
  assert.match(menu,/PSVaultFolderMove\.openOrder\(\{src:full,folders:folderOrderPaths\(\)/);
  assert.match(menu,/leaf:folderLeaf,onMove:function\(mode,source,target,after\)\{if\(mode==="inside"\)vaultMoveFolder\(source,target\);else vaultReorderFolder\(source,target,after\);\}/);
});


test('folder order picker reorders siblings and supports held nesting',()=>{
  assert.deepEqual(move.reorder(['원본','대상','다음'],'원본','대상',true),['대상','원본','다음']);
  assert.deepEqual(move.reorder(['원본','대상','다음'],'다음','대상',false),['원본','다음','대상']);
  assert.equal(move.reorder(['원본','대상'],'원본','원본',true),null);
  const module=fs.readFileSync(path.join(__dirname,'../studio/vault-folder-move.js'),'utf8');
  assert.match(module,/setTimeout\(function\(\)\{readyNest=true/);
  assert.match(module,/data-drag-path/);
  assert.match(module,/var paths=\(o\.folders\|\|\[\]\)\.filter/);
  assert.ok(!module.includes('맨 아래에 놓기'),'the picker does not render manual order actions');
  assert.ok(module.includes("className='ps-folder-live'"),'dragging shows the live destination and action');
  assert.ok(module.includes('드래그해 놓으면 이동 위치를 미리 봅니다'),'the picker explains the two drop zones');
  assert.match(module,/,center=e\.clientX>=cx&&e\.clientX<=dx&&e\.clientY>=cy&&e\.clientY<=dy/,'nesting requires holding in the folder center');
  const board=fs.readFileSync(path.join(__dirname,'../studio/board.html'),'utf8');
  assert.match(board,/folderOrder\.move\(parent,folderChildrenView\(parent\)/);
  assert.match(board,/vaultReorderFolder\(src,target,after\)/);
});
