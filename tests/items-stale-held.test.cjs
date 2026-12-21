'use strict';
// 3.295 — 보관된 선수 행(journal items-stale-device + 기기 묶음 영수증)은 «올릴 차례의 변경»이 아니다.
// sync-items-stale.js: archived(job) — 이 요청이 이미 활성 보관에 있다 · held(receipt) — 기기 묶음 영수증이 모두 활성 보관 안에 있다 ·
// 모듈 접근자 PSItemsStale.held/archived(셸 밖 선수단 화면이 묻는 길). storage.js: 그 실패의 알약은 «일부 변경 보관 — 앱 설정 › 데이터 › 보관된 변경».
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const J=require('../studio/autosave-journal.js');
const Q=require('../studio/sync-items-stale.js');
const R=require('../studio/roster-outbox.js');
const S=require('../studio/autosave-status.js');
const raw=JSON.stringify;
const ROW='sq:p1';
const BASE=raw({id:'p1',name:'Synthetic original',memo:'baseline'});
const A=raw({id:'p1',name:'Synthetic original',memo:'authored A'});
const B=raw({id:'p1',name:'Synthetic original',memo:'other writer B'});
const C=raw({id:'p1',name:'Synthetic original',memo:'latest writer C'});
const PERMISSION=raw({role:'admin',edit:{team:true,scout:true}});
function stale(job,stage='items_write_stale_job'){return Object.assign(Error('synthetic stale preimage'),{psCode:'sync_local_changed',psStage:stage,psItemsJob:job,psItemId:'p1'});}
function fixture(){
  let owner={uid:'synthetic-coach-a',wid:'synthetic-team-a',seal:'seal-a',epoch:'epoch-a',signout:0},permission=PERMISSION,uuid=0,at=1000;
  let context={uid:owner.uid,wid:owner.wid,seal:'autosave-seal-a',epoch:'epoch-a'};
  const disk=new Map([[ROW,B]]),localDisk=new Map();
  const localStorage={get length(){return localDisk.size;},key:i=>[...localDisk.keys()][i]??null,getItem:k=>localDisk.get(k)??null,setItem(k,v){localDisk.set(k,String(v));},removeItem(k){localDisk.delete(k);}};
  const outbox=R.create({storage:localStorage,owner:()=>context?{uid:context.uid,wid:context.wid}:null});
  const storage={
    async get(k){return disk.has(k)?{value:disk.get(k)}:null;},
    async set(k,v){disk.set(k,v);return true;},
    async keys(){return [...disk.keys()];},
    async replaceIfValue(k,before,value){if((disk.get(k)??null)!==before)return false;if(value===null)disk.delete(k);else disk.set(k,value);return true;},
    async setIfValues(k,expected,value,checks,current){if(current&&current()!==true)throw Error('guard');if((disk.get(k)??null)!==expected||Object.keys(checks).some(key=>(disk.get(key)??null)!==checks[key]))return false;disk.set(k,value);return true;}
  };
  const journal=J.create({storage,context:()=>context,hash:J.hash,randomUUID:()=>'00000000-0000-4000-8000-'+String(++uuid).padStart(12,'0'),now:()=>at++});
  const same=o=>!!o&&!!owner&&['uid','wid','seal','epoch','signout'].every(k=>o[k]===owner[k]);
  const deps={context:()=>context,journal:()=>journal,current:same,permission:()=>permission,storage,hash:J.hash,createJournal:J.create,journalPrefix:J.PREFIX,outbox:()=>outbox};
  const job=(intent,players=A,seq=1)=>({players:[JSON.parse(players)],owner:{...owner},at:50+seq,sequence:seq,expected:{p1:BASE},written:[],predecessors:[],patch:true,permission,changedIds:['p1'],deletedIds:[],pendingIntent:intent?JSON.parse(raw(intent)):null});
  const stage=(players,base=BASE)=>outbox.stage({players:[JSON.parse(players)],basePlayers:[JSON.parse(base)],changedIds:['p1'],deletedIds:[]});
  const archiveRows=async()=>journal.list({...context});
  return {api:Q.create(deps),deps,journal,disk,outbox,job,stage,archiveRows,get context(){return context;},move(change){owner={...owner,...change};context={uid:owner.uid,wid:owner.wid,seal:'autosave-'+owner.seal,epoch:owner.epoch};}};
}
async function archivedFixture(){
  const h=fixture(),intent=h.stage(A),job=h.job(intent);
  await h.api.background(()=>Promise.reject(stale(job)));
  const row=(await h.archiveRows()).find(r=>r.reason==='items-stale-device'),value=await h.journal.read({...h.context},row.id);
  return {h,intent,job,row,value};
}

test('archived(job): 같은 영수증 · 같은 입력의 새 요청(새 sequence · at)은 활성 보관에 있다 — 다른 입력 · 다른 영수증 · 영수증 없음은 아니다',async()=>{
  const {h,intent,job}=await archivedFixture();
  assert.equal(h.api.archived(job),true,'보관한 그 작업');
  assert.equal(h.api.archived(h.job(intent,A,99)),true,'같은 영수증 · 같은 입력을 다시 올린 작업(선수단 화면의 재시도 폐쇄)');
  assert.equal(h.api.retired(h.job(intent,A,99)),false,'아직 고르지 않았으니 retired 는 아니다');
  assert.equal(h.api.archived(h.job(intent,C,99)),false,'같은 영수증이라도 다른 입력(C)은 새 요청');
  assert.equal(h.api.archived(h.job(h.stage(C),C,99)),false,'새 영수증(새 묶음)은 새 요청');
  assert.equal(h.api.archived(h.job(null,A,99)),false,'영수증 없는 요청은 원문이 글자 그대로 같을 때만');
  assert.equal(h.api.fenced(ROW),true,'보관 자체는 그대로(행은 여전히 fenced)');
  assert.equal((await h.archiveRows()).filter(r=>r.reason==='items-stale-device').length,1);
});

test('배경 회차가 같은 요청의 새 작업(새 sequence · at)을 또 받아도 보관을 하나 더 만들지 않고 기존 보관으로 증서를 준다 — 다른 입력 · 행을 일부 쓴 작업은 새 보관',async()=>{
  const {h,intent,job}=await archivedFixture();
  const again=h.job(intent,A,99);
  assert.deepEqual(await h.api.background(()=>Promise.reject(stale(again,'items_stale_review'))),{held:true,quarantined:true});
  assert.equal((await h.archiveRows()).filter(r=>r.reason==='items-stale-device').length,1,'같은 요청은 보관을 늘리지 않는다');
  assert.equal(h.api.skip(again),true,'다음 회차는 그 작업을 건너뛴다');assert.equal(h.api.skip(job),true);
  const other=h.job(intent,C,100);
  await h.api.background(()=>Promise.reject(stale(other,'items_stale_review')));
  assert.equal((await h.archiveRows()).filter(r=>r.reason==='items-stale-device').length,2,'다른 입력은 제 보관을 받는다');assert.equal(h.api.skip(other),true);
  const partial=h.job(intent,A,101);partial.written.push({id:'p1',before:BASE,after:A});
  await h.api.background(()=>Promise.reject(stale(partial,'items_stale_review')));
  assert.equal((await h.archiveRows()).filter(r=>r.reason==='items-stale-device').length,3,'행을 일부 쓴 작업은 그 흔적이 남게 제 보관을 받는다');
  partial.written.push({id:'p1',before:A,after:C});assert.equal(h.api.skip(partial),false,'바뀐 작업은 옛 증서를 못 쓴다(3.217)');
});

test('held(receipt): 기기 묶음 영수증이 모두 활성 보관의 영수증 안에 있을 때만 참 — 새 묶음이 섞이면 거짓',async()=>{
  const {h,intent}=await archivedFixture();
  assert.equal(h.api.held(intent),true,'보관한 영수증 그대로');
  assert.equal(h.api.held(h.outbox.read()),true,'기기 묶음을 다시 읽은 영수증(부팅의 rosterResumeRows)도 같은 출처');
  assert.equal(h.api.held({rows:[]}),false);assert.equal(h.api.held(null),false);assert.equal(h.api.held({rows:[{id:'p1',token:'x',sources:[]}]}),false);
  const later=h.stage(C);   // 같은 선수의 새 입력 → 새 묶음(출처 둘)
  assert.equal(h.api.held(later),false,'새 출처가 있는 영수증은 올릴 차례의 변경');
  assert.equal(h.api.held(h.outbox.read()),false,'기기 묶음 전체도 이제 held 가 아니다');
  assert.equal(h.api.held(intent),true,'보관한 옛 영수증 자체는 여전히 held(출처가 보관 안에 있다)');
});

test('고른 뒤(현재 기기 사본 유지)에는 archived · held 가 거짓이고 retired 만 참 — 보관 원문은 그대로',async()=>{
  const {h,intent,job,row,value}=await archivedFixture(),before=[...h.disk.entries()];
  const view=await h.api.prepare(row,value,()=>true);await h.api.resolve(row,value,view,()=>true);
  assert.equal(h.api.archived(job),false);assert.equal(h.api.archived(h.job(intent,A,99)),false);
  assert.equal(h.api.retired(h.job(intent,A,99)),true);
  assert.equal(h.api.held(intent),false,'고른 영수증은 settle 돼 더는 «보관 중»이 아니다');
  assert.equal(h.outbox.pending(),false);
  for(const [k,v] of before)assert.equal(h.disk.get(k),v,'원문 불변');
});

test('안 읽혔거나 계정 · 팀이 바뀌면 둘 다 거짓(fail-closed) — 다시 읽으면 돌아온다',async()=>{
  const {h,intent,job}=await archivedFixture();
  const fresh=Q.create(h.deps);
  assert.equal(fresh.archived(job),false);assert.equal(fresh.held(intent),false);
  await fresh.load();assert.equal(fresh.archived(job),true);assert.equal(fresh.held(intent),true);
  h.move({seal:'other-generation',epoch:'epoch-b'});
  assert.equal(fresh.archived(job),false);assert.equal(fresh.held(intent),false);
});

test('모듈 접근자 PSItemsStale.held/archived 는 마지막 인스턴스에 묻는다 — 인스턴스가 없으면 거짓',async()=>{
  const {h,intent,job}=await archivedFixture();   // 이 fixture 의 인스턴스가 마지막
  assert.equal(Q.held(intent),true);assert.equal(Q.archived(job),true);
  assert.equal(Q.held({rows:[]}),false);assert.equal(Q.archived(null),false);
  const other=fixture();   // 새 인스턴스(아직 안 읽힘)가 마지막이 된다
  assert.equal(Q.held(intent),false);assert.equal(Q.archived(job),false);
  await other.api.load();assert.equal(Q.held(intent),false,'다른 기기 묶음 · 보관 없음');
  void h;
});

/* storage.js 의 PSSaveState 알약 — 저장 상태 구간을 잘라 돌린다(storage-recovery-notice 와 같은 방법). 선수 행 보관 오류(psStage items_stale_* · items_write_stale_*)면
   «일부 변경 보관 + PATH_HELD», 다른 실패는 예전 문장. */
function pillHarness(){
  const source=fs.readFileSync(path.join(__dirname,'..','studio','storage.js'),'utf8');
  /* 구간은 코드로 찾는다(주석 기준점 래칫): LABEL 표가 있는 IIFE 의 시작 ~ ps-storage-recovered 리스너 뒤 IIFE 의 끝 */
  const l=source.indexOf("var LABEL={saving:'저장 중…'"),a=source.lastIndexOf('(function(){',l),r=source.indexOf("window.addEventListener('ps-storage-recovered'",l),b=source.indexOf('})();',r)+5;
  assert.ok(l>0&&a>=0&&a<l&&r>l&&b>r,'PSSaveState 구간');
  const local=new Map();const owner=(uid,wid)=>{local.set('ps_sync_session',raw({uid}));local.set('ps_active_ws',wid);local.set('ps_cache_owner_v1',raw({uid,wid}));};owner('fixture-a','fixture-team-a');
  function node(tag){return {tagName:tag,id:'',children:[],style:{},isConnected:false,_text:'',innerHTML:'',set textContent(v){this._text=String(v);this.children=[];},get textContent(){return this._text+this.children.map(c=>c.textContent).join('');},setAttribute(){},appendChild(n){n.parentNode=this;n.isConnected=true;this.children.push(n);return n;},remove(){this.isConnected=false;if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(n=>n!==this);}};}
  const body=node('body');body.isConnected=true;
  function find(id,n=body){if(n.id===id)return n;for(const child of n.children){const m=find(id,child);if(m)return m;}return null;}
  const c={Promise,Object,String,JSON,Date,console:{warn(){}},document:{body,createElement:node,createTextNode:t=>({nodeType:3,textContent:String(t)}),getElementById:find},
    localStorage:{getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,String(v)),removeItem:k=>local.delete(k)},
    setTimeout(){return 1;},clearTimeout(){},CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts?.detail;}},
    addEventListener(){},dispatchEvent(){},PSStorageDiagnostic(){},PSStorage:{quotaState:()=>({checking:false})},PSAutosaveStatus:S};
  c.window=c;vm.createContext(c);vm.runInContext(source.slice(a,b),c);
  return {c,find,pill:()=>{const el=find('psSaveFailed');if(!el)return null;const t=el.children[0];return t.children.length?t.textContent:t.innerHTML;}};
}
test('알약: 선수 행 보관 오류는 «일부 변경 보관 — 앱 설정 › 데이터 › 보관된 변경», 다른 실패는 «저장되지 않았습니다 · 앱을 닫으면 …»',()=>{
  const h=pillHarness();
  h.c.PSSaveState.fail('team',Object.assign(Error('선수 입력 원문을 보관했습니다'),{psCode:'sync_local_changed',psStage:'items_stale_review'}));
  const held=h.pill();assert.ok(held,'알약이 뜬다');
  assert.match(held,/^⚠ 일부 변경 보관/);assert.ok(held.includes(S.paths.held),held);assert.ok(!held.includes('앱을 닫으면'),held);
  h.c.PSSaveState.ok('team');assert.equal(h.pill(),null,'행이 held 로 끝나면 알약이 내려간다');
  h.c.PSSaveState.fail('team',Object.assign(Error('stale'),{psCode:'sync_local_changed',psStage:'items_write_stale_job'}));
  assert.match(h.pill(),/^⚠ 일부 변경 보관/);h.c.PSSaveState.ok('team');
  h.c.PSSaveState.fail('schedule',Error('quota'));
  assert.equal(h.pill(),'⚠ <b>저장되지 않았습니다.</b><br>앱을 닫으면 방금 편집이 사라집니다.','다른 실패는 예전 문장(innerHTML)');
  h.c.PSSaveState.ok('schedule');
  delete h.c.PSAutosaveStatus;   // autosave-status.js 를 싣지 않은 화면 — 길을 모르면 예전 문장
  h.c.PSSaveState.fail('team',Object.assign(Error('stale'),{psStage:'items_stale_review'}));
  assert.match(h.pill(),/저장되지 않았습니다/);
});

test('mixed outbox replay acknowledges only the independent player and preserves later held inputs',async()=>{
  const {h,intent,row,value}=await archivedFixture();
  const receipt=h.outbox.stage({players:[JSON.parse(C),{id:'p2',name:'Independent',num:'93'}],
    basePlayers:[JSON.parse(A)],changedIds:['p1','p2'],deletedIds:[]});
  const before=raw(receipt),[free,blocked]=Q.splitReceipt(receipt);
  assert.equal(raw(receipt),before);
  assert.deepEqual(free.rows.map(r=>r.id),['p2']);assert.deepEqual(blocked.rows.map(r=>r.id),['p1']);
  assert.deepEqual(free.keys,free.rows[0].sources.map(s=>s.key));
  assert.deepEqual(blocked.rows[0].sources.slice(0,1),intent.rows[0].sources);
  assert.equal(h.api.held(blocked),false,'the latest edit has no review yet');
  assert.equal(h.outbox.ack(free),1);
  assert.deepEqual(h.outbox.read().rows,blocked.rows);
  const preparation=await h.api.prepare(row,value,()=>true);await h.api.resolve(row,value,preparation,()=>true);
  const left=h.outbox.read();
  assert.equal(left.rows.length,1);assert.equal(raw(left.rows[0].player),C);
  assert.deepEqual(left.rows[0].sources,blocked.rows[0].sources.slice(1));
});
test('the verified active team alone can offer review actions, resolved originals stay available',async()=>{
  const {h,row,value}=await archivedFixture(),rows=[{...row,wid:h.context.wid},{...row,wid:'different'},{...row,wid:h.context.wid,id:'absent'}];
  const statuses=async api=>(await api.reviews(rows)).map(x=>x.itemsReview);
  assert.deepEqual(await statuses(h.api),['held','unknown','unknown']);
  assert.deepEqual(await statuses(Q.create({...h.deps,permission:()=>null})),['readonly','unknown','unknown']);
  const preparation=await h.api.prepare(row,value,()=>true);await h.api.resolve(row,value,preparation,()=>true);
  assert.deepEqual(await statuses(h.api),['resolved','unknown','unknown']);
  assert.deepEqual(await h.journal.read(h.context,row.id),value);
  const damaged=Q.create({...h.deps,journal:()=>({list:async()=>{throw Error('temporarily unreadable');}})});
  assert.deepEqual(await statuses(damaged),['unknown','unknown','unknown']);
});

async function parallelEdit(edit,peer,extra={}){
  const h=fixture();
  h.deps.plan=require('../studio/autosave-merge.js').plan;
  await h.api.load();
  const base={...JSON.parse(BASE),num:'7',type:'ours',profile:{strengths:'first',develop:'old'},...extra};
  const local=structuredClone(base),incoming=structuredClone(base);
  edit(local);peer(incoming);
  const receipt=h.stage(raw(local),raw(base)),job=h.job(receipt,raw(local));
  job.expected.p1=raw(base);job.history={p1:[]};
  const run=(verified=true)=>h.api.reconcile(job,'p1',raw(local),raw(incoming),()=>verified);
  return {h,job,run,base,local,incoming};
}
test('a year edit survives a missing derived label only on the exact corresponding position and player',async()=>{
  const pos={posId:'cb',posName:'CB'},year=p=>{p.schoolYear='2';},plain=p=>{delete p.posName;};
  const x=await parallelEdit(year,plain,pos);
  assert.equal(x.run(false),raw(x.local));
  for(const change of [p=>p.schoolYear='3',p=>p.posId='lb',p=>p.posName='LB',
    p=>p._del=1,p=>p.name='Different',p=>p.id='p9',p=>p.status='injury']){
    const y=await parallelEdit(year,p=>{plain(p);change(p);},pos);
    assert.equal(y.run(),null);assert.equal(y.run(false),null);
  }
});
test('verified edits combine number and profile text, keeping both original snapshots immutable',async()=>{
  const {job,run,local,incoming}=await parallelEdit(p=>p.profile.strengths='pass',p=>{p.num='42';p.profile.develop='space';});
  const before=raw(job);
  assert.deepEqual(JSON.parse(run()),{...incoming,profile:{...incoming.profile,strengths:'pass'}});
  assert.equal(raw(job),before);assert.equal(local.num,'7');
  assert.equal(run(false),null,'an unauthenticated device row cannot supply a new baseline');
});
test('same values converge but differences in the same field, identity or coupled attributes stay protected',async()=>{
  const change=p=>{p.profile.strengths='pass';};
  const same=await parallelEdit(change,p=>{change(p);p.num='9';});
  assert.deepEqual(JSON.parse(same.run()),same.incoming);
  for(const peer of [
    p=>p.profile.strengths='press',p=>p.name='Different',p=>p.id='p2',
    p=>p._del=1,p=>p.type='target',p=>p.grad=true,p=>p.profile=null,
    p=>p.profile.strengths=['malformed'],p=>p.profile.constructor='bad'
  ])assert.equal((await parallelEdit(change,peer)).run(),null);
  assert.equal((await parallelEdit(p=>p.num='11',p=>p.num='22')).run(),null);
  assert.equal((await parallelEdit(p=>p.status='injury',p=>p.statusUntil='2026-12-31')).run(),null);
});
test('an independent edit cannot conceal a cleared or missing number, memo or profile entry',async()=>{
  for(const remove of [p=>delete p.memo,p=>p.memo='',p=>delete p.profile.strengths,
    p=>p.profile.develop=' ',p=>delete p.profile,p=>delete p.num,p=>p.num=null]){
    const edit=p=>{p.status='injury';};
    assert.equal((await parallelEdit(edit,remove)).run(),null);
    assert.equal((await parallelEdit(remove,edit)).run(),null);
  }
  assert.equal((await parallelEdit(p=>p.profile.strengths='pass',p=>delete p.memo)).run(),null);
});
test('an incomplete physical profile cannot erase saved values during a parallel edit or label repair',async()=>{
  const base={posId:'cb',posName:'CB',profile:{dob:'2000. 3. 1.',height:'178',weight:'70'}};
  const number=p=>{p.num='39';};
  for(const field of ['dob','height','weight']){
    for(const clear of [p=>delete p.profile[field],p=>p.profile[field]='',p=>p.profile[field]='  ',
      p=>p.profile[field]=null,p=>p.profile[field]=[],p=>delete p.profile]){
      assert.equal((await parallelEdit(clear,number,base)).run(),null,field);
      assert.equal((await parallelEdit(number,clear,base)).run(),null,field);
      const label=await parallelEdit(clear,p=>delete p.posName,base);
      assert.equal(label.run(false),null,field);
    }
  }
});
test('measurements stay together while an independent number edit preserves the whole profile',async()=>{
  const base={profile:{dob:'2000-03-01',height:178,weight:70}};
  const height=p=>{p.profile.height='179';},weight=p=>{p.profile.weight='71';};
  const number=p=>{p.num='39';};
  for(const [edit,peer] of [[height,weight],[weight,height],[height,p=>p.profile.height='180']]){
    assert.equal((await parallelEdit(edit,peer,base)).run(),null);
  }
  for(const [edit,peer] of [[height,number],[number,height]]){
    const result=await parallelEdit(edit,peer,base);
    assert.deepEqual(JSON.parse(result.run()),{...result.base,num:'39',profile:{...base.profile,height:'179'}});
    assert.equal(result.run(false),null);
  }
});
test('a stale note cannot merge across a changed owner, permission, receipt, deletion, hold or strict recovery',async()=>{
  for(const damage of [
    x=>x.h.move({epoch:'next'}),x=>x.job.permission='reviewer',x=>x.job.pendingIntent.owner.wid='other',
    x=>x.job.pendingIntent.rows[0].sources[0].raw='{}',x=>x.job.pendingIntent.rows[0].player.num='55',
    x=>x.job.expected.p1=null,x=>x.job.deletedIds.push('p2'),x=>x.job.strict=true,
    x=>x.job.exactBase=true,x=>x.job.patch=false,x=>x.h.deps.reviewKeys=()=>({[ROW]:1}),
    x=>x.h.deps.plan=null,x=>x.h.deps.plan=()=>{throw Error('unavailable');}
  ]){
    const x=await parallelEdit(p=>p.memo='write',p=>p.num='16');damage(x);assert.equal(x.run(),null);
  }
});
test('further keystrokes require an exact verified intermediate result with corresponding authored history',async()=>{
  const x=await parallelEdit(p=>p.memo='P',p=>p.num='9'),{h,job}=x;
  const value=x.run();assert.ok(value);
  h.api.rememberJoin(job,'p1',raw(x.local),value);
  const next={...x.local,memo:'Pass'},r=h.stage(raw(next),raw(x.local));
  const j=h.job(r,raw(next));j.expected.p1=raw(x.base);j.history={p1:[raw(x.local)]};
  const go=v=>h.api.reconcile(j,'p1',raw(next),v,()=>false);
  assert.deepEqual(JSON.parse(go(value)),{...next,num:'9'});
  assert.equal(go(raw({...JSON.parse(value),memo:'new'})),null);
  j.history.p1=[];assert.equal(go(value),null);
});
