/* 3.421 — 같은 id 가 선수단 · 후보 문서에 함께 있던 줄(제보 a749a44d) */
const test=require('node:test'),assert=require('node:assert');
const fs=require('fs'),path=require('path');
const S=require('../studio/scouting-store.js');
const html=fs.readFileSync(path.join(__dirname,'../studio/scout.html'),'utf8');
function doc(){return S.reconcile(null,{v:1,players:[
  {id:'plA',type:'target',posId:'',dbId:'cand1',name:'가',club:'갑',_scoutRef:{id:'db:cand1',base:{}}},
  {id:'plB',type:'target',posId:'pos_CF',scoutSt:'go',name:'나',_scoutRef:{id:'target:plB',base:{}}},
  {id:'plC',type:'target',posId:'pos_GK',name:'다',_scoutRef:{id:'target:plC',base:{}}}],
  scoutRegistry:{v:1,meta:{},candidates:{
    'db:cand1':{id:'db:cand1',info:{name:'가',club:'갑'}},'target:plB':{id:'target:plB',info:{name:'나'}},'target:plC':{id:'target:plC',info:{name:'다'}}}}});}
const roster=()=>[{id:'plA',type:'ours',name:'가',posId:'pos_RB',posName:'RB',scoutSt:'done',dbId:'cand1'},{id:'plB',type:'ours',name:'나',posId:'pos_LW',scoutSt:'done'},{id:'plZ',type:'ours',name:'라'}];

test('untwin: 겹친 줄은 숨기고 새 id 로 — 빈 단계 · 포지션만 선수단 줄에서 옮긴다',()=>{
  const d=doc(),before=JSON.stringify(d),n=S.untwin(d,roster());
  assert.equal(JSON.stringify(d),before,'원문은 그대로');
  assert.ok(S.valid(n));
  const by=id=>n.players.find(p=>p.id===id);
  assert.equal(by('plA')._scoutHidden,true);assert.equal(by('plB')._scoutHidden,true);assert.ok(!by('plC')._scoutHidden);
  assert.equal(by('plAsc').scoutSt,'done');assert.equal(by('plAsc').posId,'pos_RB');assert.equal(by('plAsc').posName,'RB');
  assert.equal(S.idOf(by('plAsc')),'db:cand1');assert.ok(!by('plAsc')._scoutHidden);
  assert.equal(by('plBsc').scoutSt,'go','적혀 있던 단계는 그대로');assert.equal(by('plBsc').posId,'pos_CF');
  assert.equal(S.idOf(by('plBsc')),'target:plB');
  assert.equal(n.players.length,5);
});
test('untwin: 두 번 풀어도 · 다른 기기가 먼저 풀었어도 한 줄',()=>{
  const n=S.untwin(doc(),roster());
  assert.equal(S.untwin(n,roster()),null);
  const half=doc();half.players.push(Object.assign(S.copy(half.players[0]),{id:'plAsc',scoutSt:'rep'}));
  const m=S.untwin(half,roster());
  assert.equal(m.players.filter(p=>p.id==='plAsc').length,1);assert.equal(m.players.find(p=>p.id==='plAsc').scoutSt,'rep');
  assert.equal(m.players.find(p=>p.id==='plA')._scoutHidden,true);
});
test('untwin: 겹친 것이 없으면 null · 선수단의 옛 후보 줄(type target)은 세지 않는다',()=>{
  assert.equal(S.untwin(doc(),[{id:'plZ',type:'ours'}]),null);
  assert.equal(S.untwin(doc(),[{id:'plA',type:'target'}]),null);
  assert.equal(S.untwin(doc(),null),null);
});
test('reconcile: 화면 저장(숨긴 줄 없이)이 숨김을 되살리지 않는다',()=>{
  const n=S.untwin(doc(),roster());n.players.forEach(p=>{if(p._scoutHidden)p._scoutMove={at:5,id:'x'};});
  const prev=S.reconcile(doc(),n),screen={v:1,players:S.copy(prev.players.filter(p=>!p._scoutHidden))};
  const next=S.reconcile(prev,screen);
  assert.equal(next.players.find(p=>p.id==='plA')._scoutHidden,true);
  assert.equal(next.players.filter(p=>!p._scoutHidden).map(p=>p.id).sort().join(),'plAsc,plBsc,plC');
});
test('joinCopy · joined: 후보는 그대로 · 선수단엔 새 id',()=>{
  const p=doc().players[1],raw=JSON.stringify(p),c=S.joinCopy(p,'plNew',77);
  assert.equal(JSON.stringify(p),raw);
  assert.equal(c.id,'plNew');assert.equal(c.type,'ours');assert.equal(c.status,'ok');assert.equal(c.posId,'pos_CF');
  assert.deepEqual(c.joinedFrom,{at:77,cid:'target:plB',scoutSt:'go',grade:''});
  ['_scoutRef','_scoutHidden','_scoutMove','dbId','scoutSt'].forEach(k=>assert.ok(!(k in c),k));
  assert.equal(S.joined([c],'target:plB'),true);assert.equal(S.joined([c],'target:plC'),false);
  assert.equal(S.joined(roster(),'db:cand1'),true,'옛 방식으로 옮긴 줄(dbId)');
  assert.equal(S.joined(roster(),'target:plB'),true,'옛 방식으로 옮긴 줄(같은 id)');
  assert.equal(S.joined([Object.assign(c,{grad:{season:'2026'}})],'target:plB'),false,'졸업생은 세지 않는다');
});
test('배선: 구분 칩은 후보의 type 을 그 자리에서 바꾸지 않는다',()=>{
  assert.ok(html.includes('if(pl.type==="target"&&v==="ours")return scJoinRoster(pl);'));
  assert.ok(!html.includes('pl.type=$("plType").value;save()'));
  const u=html.slice(html.indexOf('function scUntwin('),html.indexOf('function scJoinRoster('));
  assert.ok(u.indexOf('c.check()')<u.indexOf('scoutStore.set(TKEY'),'확인 중엔 쓰지 않는다(재시도 없는 실패를 남기지 않는다)');
  assert.ok(html.includes('scTwinT=scTwinT||setTimeout(scUntwin,0);'));
  assert.ok(/function scJoinRoster[^\n]*save\(\{skipTargets:true\}\)/.test(html));
});
