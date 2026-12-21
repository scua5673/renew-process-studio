import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {startFixture,openApp,A,WT,WP,root,SIZES} from '../fixtures/team-app.mjs';

// Only the deployment constants are retargeted, for a loopback-only fixture.
// Exercise real stale CAS, outbox settlement, IDB receipts and automatic startup.
const engine=process.env.PS_BROWSER_ENGINE||'chromium',browsers={};
SIZES.approvedMac={engine,ctx:{...SIZES.desktop.ctx,userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'}};
const total=Number(process.env.PS_ROSTER_STRESS||4);
const prior=total===648?43:2;
assert.ok(Number.isSafeInteger(total)&&total>0&&total<=1000);
const file='/studio/items-approved-release.js',source=readFileSync(root+file,'utf8');
const digest=/\b[0-9a-f]{64}\b/g;
assert.equal(source.match(digest)?.length,1);
assert.ok(source.includes('const TOTAL=648,PRIOR=43;')&&source.includes('const CUTOFF=1797831107538;'));
function rule(wid,cutoff){
  const target=createHash('sha256').update('items-release-v1|'+A+'|'+wid).digest('hex');
  return source.replace(digest,target).replace('const TOTAL=648,PRIOR=43;','const TOTAL='+total+',PRIOR='+prior+';')
    .replace('const CUTOFF=1797831107538;','const CUTOFF='+cutoff+';');
}
const fx=await startFixture(),key=id=>'sq:'+id;
const rows=()=>['vp01','vp02'].map(id=>fx.db.get(WT+'|'+key(id)).v);
const reviews=()=>fx.calls.filter(c=>c.p==='/rest/v1/ps_events').flatMap(c=>[].concat(c.body||[]))
  .filter(e=>e.event_name==='items_review'&&e.meta?.auto===true);

async function hold(page,id){
  const stage=await page.evaluate(async id=>{
    const row=JSON.parse((await storage.get('sq:'+id)).value);
    const base={...row,memo:'Earlier copy'},draft={...base,profile:{strengths:'Preserve '+id}};
    const box=PSRosterOutbox.create({storage:localStorage,owner:()=>({uid:PSSync.session().uid,wid:PSSync.activeWs()})});
    const input={players:[draft],basePlayers:[base],changedIds:[id],deletedIds:[]};
    const intent=box.stage(input);
    try{await PSItems.writeReady([draft],{changedIds:[id],basePlayers:[base],intent});}
    catch(e){return e.psStage;}
    return 'unexpected write';
  },id);
  assert.equal(stage,'items_write_stale_job');
  await page.evaluate(()=>PSSync.syncNow('synthetic-stale-input'));
}
async function snapshot(page){
  return page.evaluate(async()=>{
    const keys=(await storage.keys(PSAutoSaveJournal.PREFIX)).filter(k=>k.startsWith(PSAutoSaveJournal.PREFIX)&&k.includes(':archive:')).sort();
    const originals=[],receipts=[];
    for(const k of keys){
      const raw=(await storage.get(k)).value,doc=JSON.parse(raw);
      if(doc.reason==='items-stale-device')originals.push(raw);
      if(doc.reason==='items-stale-resolved')receipts.push([doc.id,JSON.parse(doc.localRaw).archiveId]);
    }
    const box=PSRosterOutbox.create({storage:localStorage,owner:()=>({uid:PSSync.session().uid,wid:PSSync.activeWs()})});
    const rows=await Promise.all(['vp01','vp02'].map(async id=>(await storage.get('sq:'+id)).value));
    return {originals,receipts,rows,pending:box.read().rows.map(r=>r.id).sort()};
  });
}
async function rejoin(page,held){
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(n=>{
    if(!window.PSSync?.dataUnlocked())return false;
    const s=PSSync.state();
    return s.reason==='items_stale_review'&&s.itemsHeld===n&&Number.isFinite(s.itemsProjectionAt);
  },held,{timeout:total>100?180000:45000});
}
try{
  // Keep the test independent of the ordinary first-open position backfill.
  const doc=fx.db.get(WT+'|scout_tool_v1'),roster=JSON.parse(doc.v);
  for(const p of roster.players){
    p.posName=p.posId.replace(/^pos_/,'');
    fx.db.get(WT+'|'+key(p.id)).v=JSON.stringify(p);
  }
  doc.v=JSON.stringify(roster);
  const {page,context,logs}=await openApp(fx,'approvedMac',{browsers});
  const initial=rows();
  await hold(page,'vp01');
  // Old clients retried the same edit repeatedly, with distinct archive IDs.
  const cutoff=await page.evaluate(async ({n,prior})=>{
    const keys=(await storage.keys(PSAutoSaveJournal.PREFIX)).filter(k=>k.startsWith(PSAutoSaveJournal.PREFIX)&&k.includes(':archive:'));
    for(const k of keys){
      const doc=JSON.parse((await storage.get(k)).value);
      if(doc.reason!=='items-stale-device')continue;
      // Earlier completed reviews are still kept in the journal. They are
      // neither part of this approval nor evidence that it already ran.
      const prefix=k.slice(0,-doc.id.length);
      for(let i=0;i<prior;i++){
        const entry=JSON.parse(doc.localRaw),id=crypto.randomUUID();
        entry.intent=null;entry.sequence+=n+i;
        const localRaw=JSON.stringify(entry);
        await storage.set(prefix+id,JSON.stringify({...doc,id,localRaw,localHash:PSAutoSaveJournal.hash(localRaw)}));
        const currentRaw=JSON.stringify({provenance:'device-idb',values:JSON.parse(doc.remoteRaw).values});
        const choice=JSON.stringify({v:1,kind:'items-stale-resolution',choice:'keep-current-device',
          uid:doc.uid,wid:doc.wid,archiveId:id,originalLocalRaw:localRaw,originalRemoteRaw:doc.remoteRaw,currentRaw,settlement:null});
        const receipt={...doc,id:crypto.randomUUID(),reason:'items-stale-resolved',localRaw:choice,
          localHash:PSAutoSaveJournal.hash(choice),remoteRaw:currentRaw,remoteHash:PSAutoSaveJournal.hash(currentRaw)};
        await storage.set(prefix+receipt.id,JSON.stringify(receipt));
      }
      for(let i=1;i<n;i++){
        const entry=JSON.parse(doc.localRaw),id=crypto.randomUUID();
        entry.sequence+=i;
        const localRaw=JSON.stringify(entry),copy={...doc,id,localRaw,localHash:PSAutoSaveJournal.hash(localRaw)};
        await storage.set(k.slice(0,-doc.id.length)+id,JSON.stringify(copy));
      }
      return Date.now();
    }
    throw Error('Stale request was not archived');
  },{n:total,prior});
  await page.waitForFunction(t=>Date.now()>t,cutoff);
  await hold(page,'vp02');
  const before=await snapshot(page);
  const old=new Set(before.receipts.map(r=>r[1]));
  const approved=before.originals.map(raw=>JSON.parse(raw)).filter(d=>d.at<=cutoff&&!old.has(d.id)).map(d=>d.id).sort();
  assert.equal(approved.length,total);
  assert.equal(before.originals.length,total+prior+1);
  assert.deepEqual(before.rows,initial);
  assert.deepEqual(before.pending,['vp01','vp02']);
  assert.equal(before.receipts.length,prior);

  let body=rule(WP,cutoff),loads=0;
  await context.route(u=>u.origin===fx.base&&u.pathname===file,route=>{
    loads++;return route.fulfill({body,contentType:'application/javascript'});
  });
  await rejoin(page,total+1);
  assert.ok(loads>0);
  await page.evaluate(()=>PSSync.syncNow('synthetic-other-team'));
  await page.waitForTimeout(1100); // Include the startup check even on a fast local run.
  assert.deepEqual(await snapshot(page),before,'wrong team must not settle any request');
  assert.equal(reviews().length,0);

  body=rule(WT,cutoff);
  await rejoin(page,1);
  const after=await snapshot(page);
  assert.deepEqual(after.originals,before.originals,'every original and comparison stays byte-identical');
  assert.deepEqual(after.receipts.filter(r=>old.has(r[1])),before.receipts);
  assert.deepEqual(after.receipts.map(r=>r[1]).filter(id=>!old.has(id)).sort(),approved,'only the original cohort has one receipt each');
  assert.deepEqual(after.pending,['vp02'],'a new outbox edit remains pending');
  assert.deepEqual(after.rows,initial);
  const until=Date.now()+15000;
  while(Date.now()<until&&!reviews().length)await new Promise(r=>setTimeout(r,100));
  assert.ok(reviews().some(e=>e.meta.done===total&&e.meta.left===0),'verified cumulative release count');
  await rejoin(page,1);
  await page.evaluate(()=>PSSync.syncNow('synthetic-reopen'));
  assert.deepEqual(await snapshot(page),after,'reopening does not replay the release');
  assert.deepEqual(rows(),initial,'neither server row was overwritten');
  assert.deepEqual(fx.writes.filter(w=>w.wid===WT&&w.k.startsWith('sq:')),[]);
  assert.deepEqual(logs.filter(x=>x.type==='pageerror'&&!/ResizeObserver loop/.test(x.text)),[]);
  console.log(JSON.stringify({test:'items-approved-release',engine,approved:total,prior,held:1,ok:true}));
}finally{
  for(const browser of Object.values(browsers))await browser.close();
  await fx.close();
}
