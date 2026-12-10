'use strict';
/* 3.425 — 보관함 «선택» 띠의 «삭제»: 고른 자료를 한 번에 지운다(사용자 12/10 «선택 누르고 삭제 버튼도 만들어서 한번에 지울수도 있게»).
   내 자료만 · 한 차례(libTurn 한 번) · 삭제 기록(ps_tomb_v1 — 한 개 삭제 delFromLib 와 같은 칸) · board.html 은 그대로. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const M=require('../studio/board-vault-multi.js');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const src=read('studio/board-vault-multi.js'),board=read('studio/board.html'),en=read('studio/i18n/en-board.js');
const lib=()=>[{libId:'a',name:'가'},{libId:'b',name:'나',createdBy:'me'},{libId:'c',name:'다',createdBy:'you'},{libId:'d',name:'라',_teamSource:'team'},{libId:'e',name:'마',_teamOwner:'me'},{libId:'f',name:'바'}];
test('지울 것 셈 — 팀 공간에서는 내 자료만, 남의 자료는 수만 센다',()=>{
  const p=M.delPlan(lib(),['a','b','c','d','e','zz'],'me',true);
  assert.deepEqual(p.mine.map(x=>x.libId),['a','b','e']);assert.equal(p.other,2);
  const r=M.delFrom(lib(),['a','b','c','d','e'],'me',true);
  assert.deepEqual(r.gone,['a','b','e']);assert.deepEqual(r.lib.map(x=>x.libId),['c','d','f'],'남의 자료 · 고르지 않은 자료는 남는다');assert.equal(r.other,2);
  assert.deepEqual(M.delFrom(lib(),['c'],'me',true).gone,[],'남의 자료만 고르면 아무것도 안 지운다');
  assert.deepEqual(M.delFrom(lib(),['c'],'me',false).gone,['c'],'개인 공간은 모두 내 자료');
  assert.deepEqual(M.delFrom(null,['a'],'me',true),{lib:[],gone:[],other:0});
});
test('삭제 기록 — delFromLib 와 같은 모양 {id,at} · 90일 지난 것은 걷는다',()=>{
  const now=Date.now(),t=M.tombAdd([{id:'old',at:now-91*864e5},{id:'x',at:now-1000}],['a','b'],now);
  assert.deepEqual(t,[{id:'x',at:now-1000},{id:'a',at:now},{id:'b',at:now}]);
  assert.deepEqual(M.tombAdd('깨진 값',['a'],now),[{id:'a',at:now}]);
  assert.ok(board.includes('localStorage.getItem("ps_tomb_v1")')&&board.includes('_tb.push({id:libId,at:Date.now()});var _cut=Date.now()-7776e6;'),'한 개 삭제의 기록 칸 · 기간이 그대로다');
  assert.ok(src.includes("TOMB = 'ps_tomb_v1'")&&src.includes('7776e6'));
});
function fake(items,opt){
  opt=opt||{};const calls={turn:0,get:0,write:[],touch:0,toast:[],render:[]},ls={},nodes={};
  const doc={addEventListener(){},removeEventListener(){},getElementById:id=>nodes[id]||null,querySelectorAll:()=>[],querySelector:()=>null,body:null,head:null};
  let tail=Promise.resolve(),store=items;
  const w={document:doc,localStorage:{getItem:k=>k in ls?ls[k]:null,setItem:(k,v)=>{ls[k]=String(v);}},
    libTurn:task=>{calls.turn++;const run=tail.then(()=>task());tail=run.then(()=>{},()=>{});return run;},
    libGet:async()=>{calls.get++;return JSON.parse(JSON.stringify(store));},
    libWrite:async l=>{if(opt.failWrite)throw new Error('quota');calls.write.push(l.map(x=>x.libId));store=l;},
    libTouch:()=>{calls.touch++;},toast:m=>calls.toast.push(m),psMyUid:()=>'me',psIsTeamWs:()=>true,
    renderLib:()=>calls.render.push('lib'),renderLibDock:()=>calls.render.push('dock'),renderDrillFiles:()=>calls.render.push('files')};
  return {w,calls,ls,now:()=>store};
}
test('한 차례에 지운다 — libTurn 한 번 · 쓰기 한 번 · 삭제 기록 · 다시 그리기 · 알림',async()=>{
  const f=fake(lib());M.mount(f.w);
  const res=await M.delNow(['a','b','c']);
  assert.deepEqual(res.gone,['a','b']);assert.equal(f.calls.turn,1,'한 차례');assert.deepEqual(f.calls.write,[['c','d','e','f']],'쓰기 한 번');assert.equal(f.calls.touch,1);
  assert.deepEqual(JSON.parse(f.ls.ps_tomb_v1).map(t=>t.id),['a','b']);
  assert.deepEqual(f.calls.render,['lib','dock','files']);
  assert.deepEqual(f.calls.toast,['2개를 삭제했습니다 · 다른 코치의 자료 1개는 그대로']);
  // 남의 자료만 — 쓰지 않는다
  const r2=await M.delNow(['c','d']);
  assert.deepEqual(r2.gone,[]);assert.equal(f.calls.write.length,1,'지울 것이 없으면 쓰지 않는다');assert.equal(f.calls.touch,1);
  assert.deepEqual(JSON.parse(f.ls.ps_tomb_v1).map(t=>t.id),['a','b'],'기록도 그대로');
  assert.equal(f.calls.toast[1],'삭제할 자료가 없습니다 · 다른 코치의 자료 2개는 그대로');
});
test('쓰기에 실패하면 기록을 남기지 않고 알린다',async()=>{
  const g=fake(lib(),{failWrite:true});
  /* 모듈은 창 하나에 한 번만 붙는다 — 새 가짜 창으로 다시 싣는다 */
  delete require.cache[require.resolve('../studio/board-vault-multi.js')];const M2=require('../studio/board-vault-multi.js');M2.mount(g.w);
  assert.equal(await M2.delNow(['a']),null);assert.equal(g.ls.ps_tomb_v1,undefined);assert.deepEqual(g.calls.toast,['삭제하지 못했습니다 · 잠시 뒤 다시 해 주세요']);
  assert.deepEqual(g.now().map(x=>x.libId),['a','b','c','d','e','f']);
});
test('배선 — 띠의 «삭제» · 확인 창 · 감시자 안에서 글자를 견주지 않는다 · board.html 그대로 · 영어 사전',()=>{
  assert.ok(src.includes("dl.setAttribute('data-vp', 'del')")&&src.includes("ov.id = 'psVaultDelMany'"));
  assert.ok(src.includes("el.querySelector('[data-vp=del]').disabled = !n"),'고른 것이 없으면 꺼짐');
  assert.ok(src.includes('p.mine.slice(0, 8)'),'이름은 여덟까지');
  assert.ok(!/\.hidden\s*=\s*[^;]*\bdl\b|dl\.hidden/.test(src),'단추를 hidden 으로 숨기지 않는다');
  assert.ok(!/textContent\s*!==\s*(DEL|PICK|DONE)/.test(src),'화면 글자를 한국어 원문과 견주지 않는다(3.420 함정)');
  assert.ok(!board.includes('psVaultDelMany')&&!board.includes('data-vp'),'board.html 에는 넣지 않는다');
  assert.ok(Buffer.byteLength(board)<=2560000);
  for(const k of ['지금은 삭제할 수 없습니다','고른 자료는 다른 코치의 자료입니다 · 내 자료만 삭제합니다','삭제하면 보관함에서 완전히 사라집니다','삭제할 자료가 없습니다','삭제하지 못했습니다 · 잠시 뒤 다시 해 주세요','자료 {}개를 삭제할까요?','외 {}개','다른 코치의 자료 {}개는 그대로 둡니다','{}개를 삭제했습니다','{}개를 삭제했습니다 · 다른 코치의 자료 {}개는 그대로'])assert.ok(en.includes('"'+k+'":'),k);
});
