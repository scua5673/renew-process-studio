'use strict';
/* 3.420 — 보관함 «다른 워크스페이스로 복사»(studio/board-vault-import.js)의 대기 칸 셈과 배선. */
const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const V=require('../studio/board-vault-import.js');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const pack=n=>({type:'process-studio-drillpack',version:1,date:'',drills:[{name:n,type:'train'}]});
const DAY=24*3600*1000,NOW=Date.now();
test('targets: every workspace but the current one; personal space gets its own label',()=>{
  const ws=[{id:'T1',kind:'team',name:'가상 FC'},{id:'P',kind:'personal',name:'x'},{id:'T2',kind:'team',name:''}];
  assert.deepStrictEqual(V.sendTargets(ws,'T1'),[{id:'P',label:'개인 공간'},{id:'T2',label:'팀'}]);
  assert.deepStrictEqual(V.sendTargets(ws,'P').map(t=>t.id),['T1','T2']);
  assert.deepStrictEqual(V.sendTargets(null,'P'),[]);
});
test('add: appends, drops entries older than 7 days, keeps at most 20',()=>{
  let q=V.sendAdd(JSON.stringify([{to:'A',at:NOW-8*DAY,pack:pack('옛')},{to:'A',at:NOW-DAY,pack:pack('어제')}]),{to:'B',from:'팀',name:'새',pack:pack('새')},NOW);
  assert.deepStrictEqual(q.map(x=>x.pack.drills[0].name),['어제','새']);
  assert.strictEqual(q[1].to,'B');assert.strictEqual(q[1].at,NOW);
  for(let i=0;i<30;i++)q=V.sendAdd(q,{to:'B',name:'n'+i,pack:pack('n'+i)},NOW);
  assert.strictEqual(q.length,20);assert.strictEqual(q[19].name,'n29');
});
test('take: only this workspace, expired entries vanish, the rest stays',()=>{
  const q=[{to:'A',at:NOW,pack:pack('a')},{to:'B',at:NOW,pack:pack('b')},{to:'A',at:NOW-9*DAY,pack:pack('old')}];
  const r=V.sendTake(q,'A',NOW);
  assert.deepStrictEqual(r.take.map(x=>x.pack.drills[0].name),['a']);
  assert.deepStrictEqual(r.rest.map(x=>x.pack.drills[0].name),['b']);
});
test('list: broken or foreign shapes are ignored',()=>{
  assert.deepStrictEqual(V.sendList('not json'),[]);
  assert.deepStrictEqual(V.sendList('{"a":1}'),[]);
  assert.deepStrictEqual(V.sendList([{to:'A'},null,{to:'A',pack:{drills:'x'}}]),[]);
});
test('wiring: the menu label it leans on exists, key is registered, no direct server write',()=>{
  const b=read('studio/board.html'),src=read('studio/board-vault-import.js'),keys=read('studio/storage-keys.js');
  assert.ok(b.includes('mi("'+V.EXPORT_LABEL+'"'),'⋯ 메뉴의 내보내기 줄 이름');
  assert.ok(b.includes('m.id="vMenu"'));
  assert.ok(keys.includes("'"+V.SEND_KEY+"'"));
  assert.ok(!/fetch\(|XMLHttpRequest|ps_library/.test(src),'다른 워크스페이스의 서버 자료에 직접 쓰지 않는다');
  assert.ok(/importDrillPack\(new win\.File/.test(src),'받는 쪽은 원래 가져오기 길');
});
test('many: picks library items in the chosen order, skips unknown ids, names the bundle',()=>{
  const lib=[{libId:'a',name:'가'},{libId:'b',name:'나'},{libId:'c',name:'다'},null];
  const p=V.sendPick(lib,['c','x','a']);
  assert.deepStrictEqual(p.drills.map(d=>d.name),['다','가']);
  assert.strictEqual(V.sendPick(lib,['x']),null);
  assert.strictEqual(V.sendName(p),'다 외 1개');
  assert.strictEqual(V.sendName(pack('하나')),'하나');
  const c=V.cleanPack(p);assert.strictEqual(c.drills.length,2);assert.strictEqual(c.drills[0].libId,undefined);
  assert.strictEqual(lib[2].libId,'c','보관함 원본은 그대로');
  assert.strictEqual(V.sendManyLabel(3),'고른 3개를 다른 워크스페이스로 복사…');
  const src=read('studio/board-vault-import.js'),multi=read('studio/board-vault-multi.js');
  assert.ok(/PSVaultMulti/.test(src)&&/picked: function/.test(multi),'3.404 다중 선택의 고른 것을 읽는다');
});
test('pick mode: the «선택» button module exposes the mode and hands the picked ids to sendIds',()=>{
  const M=require('../studio/board-vault-multi.js'),src=read('studio/board-vault-import.js'),multi=read('studio/board-vault-multi.js');
  assert.strictEqual(M.PICK,'선택');assert.strictEqual(M.DONE,'완료');assert.strictEqual(typeof M.mode,'function');
  assert.strictEqual(M.mode(),false);
  assert.ok(/sendIds: sendIds/.test(src)&&/m\.sendIds\(ids\)/.test(multi));
  assert.ok(/if \(!selecting\) \{ clear\(\); return; \}/.test(multi),'모드가 아니면 그냥 클릭은 예전처럼 해제');
});
test('folder move: only my items move, others stay; shown folders follow the vault rule',()=>{
  const M=require('../studio/board-vault-multi.js');
  const lib=[{libId:'a',folder:'',createdBy:'me'},{libId:'b',folder:'공격',createdBy:'me'},{libId:'c',folder:'',createdBy:'you'},{libId:'d',folder:'',_teamOwner:'you',createdBy:'me'},{libId:'e',folder:'',createdBy:'me'}];
  const r=M.moveInto(lib,['a','b','c','d'],'공격','me',true,123);
  assert.deepStrictEqual(r,{moved:1,other:2,same:1});
  assert.strictEqual(lib[0].folder,'공격');assert.strictEqual(lib[0].editedAt,123);
  assert.strictEqual(lib[2].folder,'');assert.strictEqual(lib[4].folder,'');assert.strictEqual(lib[1].editedAt,undefined);
  assert.strictEqual(M.moveInto([{libId:'x',folder:'',createdBy:'you'}],['x'],'f','me',false,1).moved,1,'개인 공간은 다 내 자료');
  const meta={'숨김':{hid:{me:1}},'남의것':{by:'you'},'공유':{by:'you',shared:true},'내것':{by:'me'}};
  assert.deepStrictEqual(M.shownFolders(['숨김','남의것','공유','내것','__mine',3],[{folder:'수비/압박'},{folder:'__x'}],meta,'me',true),['공유','내것','수비','수비/압박']);
  assert.deepStrictEqual(M.shownFolders(['남의것'],[],meta,'me',false),['남의것']);
  const src=read('studio/board-vault-multi.js');
  assert.ok(/data-vp', 'move'/.test(src)&&/turn\(function/.test(src)&&/write\(lib\)/.test(src),'읽고-쓰기 한 차례');
});
