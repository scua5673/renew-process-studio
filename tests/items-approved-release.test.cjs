'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const {plan,release,matches,mount}=require('../studio/items-approved-release.js');

function fixture(){
  const rows=[],receipts=new Map(),resolved=new Set(),writes=[];
  function add(id,at,reason='items-stale-device'){
    rows.push({id,k:'scout_tool_v1',reason,at,cupd:0,localHash:'saved-'+id,remoteHash:'device-'+id});
  }
  function settle(id,at){
    const marker='receipt-'+id;
    add(marker,at,'items-stale-resolved');receipts.set(marker,id);resolved.add(id);
  }
  for(let i=0;i<43;i++){add('prior'+i,100);settle('prior'+i,200);}
  for(let i=0;i<648;i++)add('target'+i,300+i);
  add('later',1800000000000);
  const snapshot=()=>({rows:structuredClone(rows),receipts:new Map(receipts),resolved:new Set(resolved)});
  const client={
    snapshot,
    read:async id=>({metadata:rows.find(r=>r.id===id)}),
    prepare:async()=>({currentRaw:'verified device'}),
    resolve:async row=>{writes.push(row.id);settle(row.id,1800000000001);return {resolved:true};}
  };
  return {client,rows,receipts,resolved,writes,snapshot,settle};
}

test('wrong accounts and workspaces do not get the authorization',async()=>{
  assert.equal(await matches(webcrypto,'synthetic','team'),false);
  assert.equal(await matches(null,'user','team'),false);
  for(const [userAgent,maxTouchPoints] of [['Windows NT',0],['Macintosh',5],['iPhone OS like Mac OS X',0]]){
    const w={document:{},navigator:{userAgent,maxTouchPoints}};
    w.top=w;
    assert.doesNotThrow(()=>mount(w,()=>assert.fail('wrong device')));
  }
});

test('reconstruct exactly the approved original IDs, independent of ordering, excluding prior choices and later jobs',async()=>{
  const h=fixture();
  h.rows.reverse();
  assert.equal(plan(h.snapshot()).length,648);
  const old=structuredClone(h.rows);
  assert.deepEqual(await release(h.client,()=>true),{auto:true,done:648,left:0,quota:0,changed:0});
  assert.deepEqual(h.rows.slice(0,old.length),old);
  assert.equal(h.resolved.size,691);assert.equal(h.resolved.has('later'),false);
  assert.equal(h.writes.length,648);
  assert.deepEqual(await release(h.client,()=>true),{already:true});
  assert.equal(h.writes.length,648);
});

test('different journals, unverified receipts or altered capture dates never authorize a release',async()=>{
  for(const corrupt of [
    h=>h.rows.pop()&&h.rows.pop(),
    h=>h.rows.push({...h.rows[0],id:'extra'}),
    h=>h.rows[0].at=NaN,
    h=>h.rows[0].at=1800000000000,
    h=>h.receipts.clear(),
    h=>h.resolved.delete('prior21'),
    h=>h.rows[1].k='other',
    h=>h.rows[1].at=1800000000001,
    h=>h.rows.at(-1).at=100
  ]){
    const h=fixture();corrupt(h);
    assert.equal(await release(h.client,()=>true),null);
    assert.equal(h.writes.length,0);
  }
});

test('an interruption, followed by a manual choice, never replays old receipts on restart',async()=>{
  const h=fixture(),save=h.client.resolve;
  let active=true;
  h.client.resolve=async row=>{
    if(h.writes.length===10)active=false;
    if(active)return save(row);
  };
  assert.equal(await release(h.client,()=>active),null);
  assert.equal(h.writes.length,10);
  h.settle('target27',1800000000000);
  h.client.resolve=save;
  const ack=await release(h.client,()=>true);
  assert.deepEqual(ack,{auto:true,done:648,left:0,quota:0,changed:0});
  assert.equal(new Set(h.writes).size,647);assert.equal(h.writes.length,647);
  assert.equal(h.writes.includes('target27'),false);
});

test('quota and source changes keep affected rows held and report verified progress only',async()=>{
  const h=fixture(),read=h.client.read,save=h.client.resolve;
  h.client.read=async id=>id==='target3'?{metadata:{...h.rows[0],id,localHash:'changed'}}:read(id);
  h.client.resolve=async row=>{
    if(row.id==='target9')throw Object.assign(Error('full'),{name:'QuotaExceededError'});
    if(row.id==='target12')return {resolved:true}; // no persisted receipt
    return save(row);
  };
  assert.deepEqual(await release(h.client,()=>true),{auto:true,done:21,left:627,quota:1,changed:1});
  h.client.resolve=save;h.client.read=read;
  assert.equal((await release(h.client,()=>true)).done,648);assert.equal(h.writes.length,648);
});

test('scope loss between the original read and settlement and missing postflight originals stop completion',async()=>{
  const h=fixture();let current=true;
  h.client.prepare=async()=>{current=false;return {currentRaw:'x'};};
  assert.equal(await release(h.client,()=>current),null);assert.equal(h.writes.length,0);
  const j=fixture();let reads=0;
  j.client.snapshot=()=>{const s=j.snapshot();if(++reads===2)s.rows.find(r=>r.id==='target77').remoteHash='changed';return s;};
  assert.equal(await release(j.client,()=>true),null);
});
