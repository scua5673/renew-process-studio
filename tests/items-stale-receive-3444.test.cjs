'use strict';
// 3.444 — 선수 입력 보류가 «받는 쪽»까지 통째로 막던 것(제보 babc20db — 한 코치 기기의 보류 1건 때문에 다른 코치가 바꾼 모든 선수 번호가 열하루 동안 그 기기 화면에 안 올라왔다).
// 보류는 그 선수들만 막는다: count(1) 은 보관이 다 읽혔고 보관 중인 작업이 없으면 0(화면에 올려도 됨) · mark(map) 이 보류된 선수의 sq: 키를 held 에 더한다.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const J=require('../studio/autosave-journal.js');
const Q=require('../studio/sync-items-stale.js');
const R=require('../studio/roster-outbox.js');
const raw=JSON.stringify;
const BASE=raw({id:'p1',name:'Synthetic',memo:'base'}),A=raw({id:'p1',name:'Synthetic',memo:'A'}),B=raw({id:'p1',name:'Synthetic',memo:'B'});
const PERMISSION=raw({role:'admin',edit:{team:true}});
function fixture(){
  let owner={uid:'u-a',wid:'w-a',seal:'s-a',epoch:'e-a',signout:0},uuid=0,at=1000;
  let context={uid:owner.uid,wid:owner.wid,seal:'as-a',epoch:'e-a'};
  const disk=new Map([['sq:p1',B],['sq:p2',raw({id:'p2',name:'Other',num:'7'})]]),ld=new Map();
  const localStorage={get length(){return ld.size;},key:i=>[...ld.keys()][i]??null,getItem:k=>ld.get(k)??null,setItem(k,v){ld.set(k,String(v));},removeItem(k){ld.delete(k);}};
  const outbox=R.create({storage:localStorage,owner:()=>context?{uid:context.uid,wid:context.wid}:null});
  const storage={async get(k){return disk.has(k)?{value:disk.get(k)}:null;},async set(k,v){disk.set(k,v);return true;},async keys(){return [...disk.keys()];},
    async replaceIfValue(k,b,v){if((disk.get(k)??null)!==b)return false;if(v===null)disk.delete(k);else disk.set(k,v);return true;},
    async setIfValues(k,e,v,checks,cur){if(cur&&cur()!==true)throw Error('guard');if((disk.get(k)??null)!==e||Object.keys(checks).some(x=>(disk.get(x)??null)!==checks[x]))return false;disk.set(k,v);return true;}};
  const journal=J.create({storage,context:()=>context,hash:J.hash,randomUUID:()=>'00000000-0000-4000-8000-'+String(++uuid).padStart(12,'0'),now:()=>at++});
  const same=o=>!!o&&['uid','wid','seal','epoch','signout'].every(k=>o[k]===owner[k]);
  const api=Q.create({context:()=>context,journal:()=>journal,current:same,permission:()=>PERMISSION,storage,hash:J.hash,createJournal:J.create,journalPrefix:J.PREFIX,outbox:()=>outbox});
  const intent=outbox.stage({players:[JSON.parse(A)],basePlayers:[JSON.parse(BASE)],changedIds:['p1'],deletedIds:[]});
  const job={players:[JSON.parse(A)],owner:{...owner},at:51,sequence:1,expected:{p1:BASE},written:[],predecessors:[],patch:true,permission:PERMISSION,changedIds:['p1'],deletedIds:[],pendingIntent:JSON.parse(raw(intent))};
  return {api,job,move(){context={uid:'u-a',wid:'w-b',seal:'as-b',epoch:'e-b'};}};
}
const stale=job=>Object.assign(Error('stale'),{psCode:'sync_local_changed',psStage:'items_write_stale_job',psItemsJob:job,psItemId:'p1'});

test('보류가 없으면 count(1) · mark 는 아무것도 바꾸지 않는다',async()=>{
  const h=fixture();await h.api.load();
  assert.equal(h.api.count(),0);assert.equal(h.api.count(1),0);
  assert.deepEqual(h.api.mark({'sq:x':1}),{'sq:x':1});
});
test('보류가 읽힌 뒤: 쓰기 쪽 count() 는 그대로 막고, 받는 쪽 count(1) 은 풀리며 보류된 선수만 held 로 표시된다',async()=>{
  const h=fixture();
  await h.api.background(()=>Promise.reject(stale(h.job)));
  assert.equal(h.api.count(),1,'쓰기 · 상태 줄 · 준비표는 예전 그대로');
  assert.equal(h.api.fenced('scout_tool_v1'),true);assert.equal(h.api.fenced('sq:p1'),true);assert.equal(h.api.fenced('sq:p2'),false);
  assert.equal(h.api.count(1),0,'받은 행을 화면에 올리는 길은 막지 않는다');
  assert.deepEqual(h.api.mark({'sq:other':1}),{'sq:other':1,'sq:p1':1},'보류된 선수는 화면 값 그대로 · 다른 검토 표시는 남는다');
});
test('모르는 동안(주인이 바뀌어 다시 읽기 전)은 예전처럼 전부 막는다 — mark 도 추측하지 않는다',async()=>{
  const h=fixture();
  await h.api.background(()=>Promise.reject(stale(h.job)));
  h.move();
  assert.equal(h.api.count(1),1,'읽히기 전에는 받는 쪽도 막힌다');
  assert.deepEqual(h.api.mark({}),{});
});
test('배선: itemsReadAll 은 받는 쪽 판정(count(1))과 보류 선수 표시(mark)를 쓴다 · 다른 곳의 itemsWriteBusy() 는 그대로',()=>{
  const s=fs.readFileSync(path.join(__dirname,'../studio/sync.js'),'utf8');
  assert.match(s,/held:itemsStaleAPI\(\)\.mark\(itemsReviewKeys\(\)\),confirmed:confirmed,pending:itemsWriteBusy\(1\)\}/);
  assert.match(s,/function itemsWriteBusy\(q\)\{[^\n]*itemsStaleAPI\(\)\.count\(q\)\)\);\}/);
  assert.equal((s.match(/itemsWriteBusy\(1\)/g)||[]).length,1);
  const sc=fs.readFileSync(path.join(__dirname,'../studio/scout.html'),'utf8');
  assert.match(sc,/if\(held\['sq:'\+p\.id\]\)\{out\.push\(p\);seen\[p\.id\]=1;return;\}/,'선수단 화면은 held 선수를 화면 값 그대로 둔다');
});
