// 3.430 — 훈련 함께 고치기(studio/train-coedit.js): 폴더 스위치 판정 · 동기화 올리기 규칙 · 블록 셋 합치기 · 배선
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const C=require('../studio/train-coedit.js');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const J=v=>JSON.parse(JSON.stringify(v));

test('coOn: 공유를 켠 가장 가까운 폴더의 coEdit 를 따른다',()=>{
  const meta={'12월':{shared:true,coEdit:true},'12월/론도':{},'세트피스':{shared:true},'개인':{coEdit:true}};
  assert.equal(C.coOn(meta,'12월'),true);
  assert.equal(C.coOn(meta,'12월/론도'),true,'하위 폴더는 물려받는다');
  assert.equal(C.coOn(meta,'세트피스'),false,'공유만 켠 폴더');
  assert.equal(C.coOn(meta,'개인'),false,'공유를 안 켠 폴더의 coEdit 는 뜻이 없다');
  assert.equal(C.coOn(meta,''),false);
  assert.equal(C.coOn({'a':{shared:true,coEdit:true},'a/b':{shared:true}},'a/b'),false,'가까운 공유 폴더가 정한다');
  assert.equal(C.switchable(meta,'12월/론도'),false);assert.equal(C.switchable(meta,'12월'),true);
});

test('plan: 함께 고치기 폴더의 고친 훈련만 주인 그대로 올린다',()=>{
  const meta={'12월':{shared:true,coEdit:true}};
  const it={type:'train',folder:'12월'},s={owner_id:'A',private:false,saved_at:1000};
  assert.deepEqual(C.plan(it,s,{h:'old',s:1000},'new',2000,3000,true,meta),{t:2000});
  assert.deepEqual(C.plan(it,s,{h:'old',s:1000},'new',900,3000,true,meta),{t:3000,bump:1},'시각이 안 바뀐 편집은 지금 시각');
  assert.equal(C.plan(it,s,{h:'same',s:1000},'same',2000,3000,true,meta),null,'안 고쳤으면 예전 길');
  assert.equal(C.plan(it,{owner_id:'A',private:false,saved_at:5000},{h:'old',s:1000},'new',2000,6000,true,meta),null,'서버가 더 새것이면 받는다');
  assert.equal(C.plan({type:'board',folder:'12월'},s,{h:'o',s:1},'n',2000,3000,true,meta),null,'훈련만');
  assert.equal(C.plan({type:'train',folder:'세트'},s,{h:'o',s:1},'n',2000,3000,true,meta),null,'스위치 꺼진 폴더');
  assert.equal(C.plan(it,{owner_id:'A',private:true,saved_at:1},{h:'o',s:1},'n',2000,3000,true,meta),null,'비공개 행');
  assert.equal(C.plan(it,{owner_id:'A',saved_at:1,deleted_at:2},{h:'o',s:1},'n',2000,3000,true,meta),null,'지운 행');
  assert.equal(C.plan(it,s,{h:'o',s:1},'n',2000,3000,false,meta),null,'비공개 백업이 없는 서버');
  assert.equal(C.plan(it,s,null,'n',2000,3000,true,meta),null,'처음 보는 자료');
});

const blk=(tid,name,min)=>({tid,name,minutes:min,snap:{p:[name]},thumb:'<svg>'+name+min+'</svg>'});

test('merge: 한쪽만 고친 블록은 고친 쪽 · 둘 다 남는다',()=>{
  const base=[blk('a','웜업',10),blk('b','론도 4대2',15),blk('c','게임',20)];
  const theirs=J(base);theirs[1].minutes=20;theirs[1].snap={p:['론도 4대2','x']};
  const mine=J(base);mine[2].minutes=25;mine[2].snap={p:['게임','y']};
  const r=C.merge(base,theirs,mine,'박코치');
  assert.deepEqual(r.trs.map(t=>[t.tid,t.minutes]),[['a',10],['b',20],['c',25]]);
  assert.deepEqual(r.theirs,['론도 4대2']);assert.equal(r.both,0);
});

test('merge: 같은 블록을 둘 다 다르게 — 두 판 모두 · 남의 판은 이름 뒤에',()=>{
  const base=[blk('a','웜업',10),blk('b','론도',15)];
  const theirs=J(base);theirs[1].minutes=20;
  const mine=J(base);mine[1].minutes=12;
  const r=C.merge(base,theirs,mine,'박코치');
  assert.equal(r.trs.length,3);assert.equal(r.both,1);
  assert.equal(r.trs[1].minutes,12);assert.equal(r.trs[2].name,'론도 (박코치)');assert.equal(r.trs[2].minutes,20);
  assert.notEqual(r.trs[2].tid,'b','두 판은 다른 tid');
  assert.equal(new Set(r.trs.map(t=>t.tid)).size,3);
});

test('merge: 새 블록 · 지운 블록 · 썸네일만 다른 것',()=>{
  const base=[blk('a','웜업',10),blk('b','론도',15),blk('c','게임',20)];
  const theirs=J(base);theirs.splice(1,0,blk('n','패스',8));   /* 남이 웜업 뒤에 넣음 */
  theirs.forEach(t=>{t.thumb='<svg>다시 그림</svg>';});
  const mine=J(base);mine.splice(2,1);                          /* 나는 게임을 지움 */
  const r=C.merge(base,theirs,mine,'박코치');
  assert.deepEqual(r.trs.map(t=>t.name),['웜업','패스','론도'],'남이 넣은 블록은 그 차례에 · 내가 지운 블록은 빠짐');
  /* 남이 지우고 나는 안 고침 → 빠짐 */
  const t2=J(base).slice(0,2),m2=J(base);
  assert.deepEqual(C.merge(base,t2,m2,'x').trs.map(t=>t.name),['웜업','론도']);
  /* 남이 지우고 나는 고침 → 내 것 남음 */
  const m3=J(base);m3[2].minutes=30;
  assert.deepEqual(C.merge(base,t2,m3,'x').trs.map(t=>t.name),['웜업','론도','게임']);
});

test('merge: tid 없는 옛 훈련은 자리로 잇고 tid 를 붙인다',()=>{
  const old=[{name:'웜업',minutes:10},{name:'론도',minutes:15}];
  const theirs=[{tid:'x1',name:'웜업',minutes:10},{tid:'x2',name:'론도',minutes:18}];   /* 남은 새 판으로 저장 — tid 가 붙었다 */
  const mine=J(old);mine[0].minutes=12;
  const r=C.merge(old,theirs,mine,'박코치');
  assert.deepEqual(r.trs.map(t=>[t.name,t.minutes]),[['웜업',12],['론도',18]]);
  assert.ok(r.trs.every(t=>t.tid),'모든 블록에 tid');
  const st=C.stampTids([{name:'a'},{tid:'k',name:'b'}]);assert.ok(st[0].tid&&st[1].tid==='k');
});

test('changed · ago',()=>{
  const base=[blk('a','웜업',10),blk('b','론도',15)];
  const cur=J(base);cur[1].minutes=20;cur.push(blk('c','게임',5));
  assert.deepEqual(C.changed(base,cur),['론도','게임']);
  assert.deepEqual(C.changed(base,J(base).slice(0,1)),['삭제 — 론도']);
  assert.equal(C.ago(1000,1000+30e3),'방금');assert.equal(C.ago(0,4*6e4),'4분 전');assert.equal(C.ago(0,3*36e5),'3시간 전');
});

test('배선: board.html 은 고치기 문만 열고 · 동기화는 주인 그대로 올린다',()=>{
  const b=read('studio/board.html');
  assert.ok(b.includes('function canEditItem(d,c){')&&b.includes('PSCoEdit.ok(d)'));
  ['function openItemEdit(d){ if(!psVaultRequireLogin())return;if(!canEditItem(d,1))','if(canEditItem(d,1))openItemEdit(d);','if(canEditItem(d,1)&&!psPhoneBoardReadOnly())mi("편집"',"(canEditItem(d,1)?'<button data-vx-edit>","if(canEditItem(d,1)){ var bEdit=",'_own=canEditItem(d,1)']
    .forEach(x=>assert.equal(b.split(x).length-1,1,x));
  /* 삭제 · 이름 · 공유는 예전 판정 */
  assert.ok(b.includes('if(canEdit)mi("제목 변경"'),'제목 변경은 만든 사람만');
  assert.ok(b.includes('if(psIsTeamWs()&&canEditItem(d))mi(itemShared(d)'),'공유는 만든 사람만');
  const save=b.slice(b.indexOf('else if(editorLibId!=null){const lid=editorLibId;'));
  assert.ok(save.indexOf('PSCoEdit.capture(lid)')>=0&&save.indexOf('PSCoEdit.capture(lid)')<save.indexOf('await libTurn('));
  assert.ok(save.includes('var _co=window.PSCoEdit&&PSCoEdit.pre(d,coBase);applyToCard(d);_co&&_co(d);await libWrite(lib);'));
  assert.ok(b.includes('PSCoEdit.menu(full,mi,setFolderMeta,fmetaOf,'));
  assert.match(b,/<script src="train-coedit\.js\?v=\d+\.\d+"><\/script>/);
  const sy=read('studio/sync.js');
  assert.ok(sy.includes('PSCoEdit.plan(it,s,rec,h,t,now,teamOnly&&priv,libFolderMeta())')&&sy.includes('cr.owner_id=s.owner_id'));
  const a=read('studio/app.html');
  assert.ok(a.indexOf('<script src="train-coedit.js"></script>')>0&&a.indexOf('<script src="train-coedit.js"></script>')<a.indexOf('<script src="sync.js'),'셸은 동기화 전에 싣는다');
  assert.ok(read('sw.js').includes("'/studio/train-coedit.js'"));
});

test('merge: 편집기 모양(baseMine)으로 내 쪽을 견준다 — 손대지 않은 블록은 남의 수정을 받는다',()=>{
  const base=[blk('a','웜업',10),blk('b','론도',15),blk('c','게임',20)];
  const ser=J(base).map(t=>Object.assign(t,{focus:'',rpe:5,gmPhases:[]}));   /* 편집기가 칸을 더한 모양 */
  const theirs=J(base);theirs[1].minutes=20;
  const mine=J(ser);mine[2].minutes=25;
  const r=C.merge(base,theirs,mine,'박코치',ser);
  assert.deepEqual(r.trs.map(t=>[t.name,t.minutes]),[['웜업',10],['론도',20],['게임',25]]);
  const r2=C.merge(base,theirs,mine,'박코치');   /* baseMine 이 없으면(임시본으로 다시 연 판) 남긴다 — 잃지 않는 쪽 */
  assert.equal(r2.trs.length,4);
});

test('여는 중(편집기 표시 전)에 감시가 돌아도 연 때의 판을 지우지 않는다 — 느린 기기',async()=>{
  const cls=new Set(),els={};
  const D={body:{classList:{contains:c=>cls.has(c)}},createElement:()=>({}),head:{appendChild(){}},getElementById:id=>els[id]||null};
  let release;const gate=new Promise(r=>{release=r;});
  const W={document:D,localStorage:{getItem:()=>null},setInterval:()=>0,
    libGet:async()=>[{libId:'co1',type:'train',trainings:[{tid:'a',name:'웜업'}]}],
    openLibDrawEditor:async function(){await gate;cls.add('editing');}};
  C.state.W=null;C.state.base=null;C.state.opening=0;
  assert.equal(C.mountBoard(W),true);
  const p=W.openLibDrawEditor('co1',false);
  await new Promise(r=>setTimeout(r,10));
  assert.ok(C.state.base&&C.state.base.id==='co1','연 때의 판을 잡았다');
  C.watch();
  assert.ok(C.state.base,'여는 중 감시가 판을 지우지 않는다');
  release();await p;
  assert.equal(C.state.opening,0);
  cls.delete('editing');C.watch();
  assert.equal(C.state.base,null,'편집기를 닫으면 지운다');
});

test('기다리던 훈련 저장은 닫힌 편집기의 기준으로 합치고 새 편집기는 건드리지 않는다',()=>{
  const before=[blk('a','웜업',10),blk('b','론도',15),blk('c','게임',20)];
  const other=J(before);other[1].minutes=20;
  const mine=J(before);mine[2].minutes=25;
  const previous={...C.state};
  try{
    C.state.W={document:{getElementById:()=>null,body:{classList:{contains:()=>false}}},
      psIsTeamWs:()=>true,psMyUid:()=>'A',psDisplayName:()=>'A',
      localStorage:{getItem:()=>JSON.stringify({'공유':{shared:true,coEdit:true}})}};
    C.state.base={id:'one',trs:before,mine:J(before)};
    const pinned=C.capture('one');assert.equal(C.capture('other'),null);
    C.watch();assert.equal(C.state.base,null);
    const next=C.state.base={id:'one',trs:J(other)};
    const item={libId:'one',folder:'공유',type:'train',_editBy:'B',trainings:other};
    assert.throws(()=>C.pre(item,null),/training_base_missing/);
    assert.throws(()=>C.pre({...item,libId:'two'},pinned),/training_item_changed/);
    const apply=C.pre(item,pinned);
    item.trainings=mine;apply(item);
    assert.deepEqual(item.trainings.map(t=>t.minutes),[10,20,25]);
    assert.equal(item._editBy,'A');assert.equal(item.minutes,55);
    assert.equal(C.state.base,next);
  }finally{Object.assign(C.state,previous);}
});
