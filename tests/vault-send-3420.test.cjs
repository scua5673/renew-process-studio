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
