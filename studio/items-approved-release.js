/* One incident, one authenticated team journal. The observation was made on
   the Mac's own clock. Reconstruct the set at that instant on every restart.
   Never extend it with newly captured jobs, even retries of old keystrokes. */
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSApprovedRelease={mount:api.mount};
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  const TARGET='0c4e415e8e93bd08ddb11437ae5ef95af3eb4b2eba67aedb1a61bb3796ce0f21';
  const CUTOFF=1797831107538;
  const TOTAL=648,PRIOR=43;
  const BLOCK=24;
  const ORIGINAL='items-stale-device',RECEIPT='items-stale-resolved';

  async function matches(crypto,uid,wid){
    if(!crypto||!crypto.subtle||!uid||!wid)return false;
    const data=new TextEncoder().encode('items-release-v1|'+uid+'|'+wid);
    const digest=await crypto.subtle.digest('SHA-256',data);
    return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')===TARGET;
  }

  // Prior receipts and new receipts can coexist. Only verified receipts tied
  // to a specific original count. The original IDs never leave this device.
  function plan(snapshot){
    const originals=new Map(),prior=new Set();
    for(const row of snapshot.rows){
      if(row.reason!==ORIGINAL&&row.reason!==RECEIPT)continue;
      if(row.k!=='scout_tool_v1'||!Number.isSafeInteger(row.at)||row.at<=0||!row.id)return null;
      if(row.at>CUTOFF)continue;
      if(row.reason===ORIGINAL){
        if(originals.has(row.id))return null;
        originals.set(row.id,row);
      }else{
        const id=snapshot.receipts.get(row.id);
        if(!id||!snapshot.resolved.has(id))return null;
        prior.add(id);
      }
    }
    if(prior.size!==PRIOR||originals.size!==TOTAL+PRIOR)return null;
    for(const id of prior)if(!originals.delete(id))return null;
    return [...originals.values()].filter(row=>!snapshot.resolved.has(row.id));
  }
  function exact(row,other){
    return !!other&&['id','k','at','cupd','reason','localHash','remoteHash'].every(k=>row[k]===other[k]);
  }
  async function release(client,live){
    const pending=plan(await client.snapshot());
    if(!pending||!live())return null;
    if(!pending.length)return {already:true};
    const expected=new Map(pending.map(r=>[r.id,r]));
    let quota=0,changed=0;
    async function one(row){
      if(!live())return;
      const value=await client.read(row.id);
      if(!live())return;
      if(!value||!exact(row,value.metadata))throw Error('original_changed');
      const prepared=await client.prepare(row,value,live);
      if(!live()||prepared?.resolved)return;
      if(typeof prepared?.currentRaw!=='string')throw Error('device_changed');
      await client.resolve(row,value,prepared,live);
    }
    for(let i=0;i<pending.length&&live();i+=BLOCK){
      // Let every in-flight conditional write settle before releasing the lock.
      const results=await Promise.allSettled(pending.slice(i,i+BLOCK).map(one));
      for(const r of results){
        if(r.status!=='rejected')continue;
        const e=r.reason;
        if(e?.name==='QuotaExceededError'||e?.name==='NS_ERROR_DOM_QUOTA_REACHED'||e?.code===22||e?.code===1014)quota++;
        else changed++;
      }
      if(quota||changed)break;
    }
    if(!live())return null;
    const after=await client.snapshot(),remaining=plan(after);
    if(!live()||!remaining)return null;
    // Recheck the original bodies and the cumulative, verified journal
    // rather than counting promises fulfilled by this particular page load.
    const archive=new Map(after.rows.map(row=>[row.id,row]));
    if(pending.some(row=>!exact(row,archive.get(row.id)))||remaining.some(row=>!expected.has(row.id)))return null;
    return {auto:true,done:TOTAL-remaining.length,left:remaining.length,quota,changed};
  }

  function mount(w,connect){
    if(w!==w.top||!w.document||!w.navigator)return;
    const nav=w.navigator,ua=nav.userAgent||'';
    if(!/Macintosh|Mac OS X/.test(ua)||/iPhone|iPad|iPod/.test(ua)||nav.maxTouchPoints>1)return;
    let timer=null,running=false,paused=false,generation=0,checked=null,finished=false;
    function available(){
      return !paused&&nav.onLine!==false&&w.document.visibilityState==='visible'&&
        !w.document.getElementById('psAutosaveRecoveryDialog')&&!w.document.getElementById('psNoteImport');
    }
    function eligible(sync){
      if(!available()||!sync||!sync.dataUnlocked()||!w.PSItems?.active()||!w.PSPerms?.canEdit('team'))return false;
      const s=sync.state();
      return s?.kind==='ask'&&s.reason==='items_stale_review'&&s.itemsHeld>0&&Number.isFinite(s.itemsProjectionAt);
    }
    async function run(){
      timer=null;
      if(finished||running||!available())return;
      running=true;
      const sync=w.PSSync,turn=generation;
      let client;
      try{
        if(!eligible(sync))return;
        const uid=sync.session()?.uid,ws=sync.activeWsObj();
        if(!uid||ws?.kind!=='team'||!ws.id)return;
        const wid=ws.id;
        if(!checked||checked.uid!==uid||checked.wid!==wid)checked={uid,wid,ok:await matches(w.crypto,uid,wid)};
        if(!checked.ok||turn!==generation||!eligible(sync))return;
        client=connect(uid,wid);
        if(!client)return;
        const live=()=>turn===generation&&available()&&client.current();
        const locked=()=>live()&&eligible(sync)?release(client,live):null;
        const result=nav.locks?.request?
          await nav.locks.request('process-studio-sync-'+wid,{mode:'exclusive'},locked):await locked();
        if(!result||!live())return;
        if(result.already){finished=true;return;}
        finished=result.left===0;
        sync.event('items_review',{feature:'sync',status:finished?'ok':'error',
          error_code:finished?null:result.quota?'sync_storage':'sync_confirm_missing',meta:result});
        // Normal team synchronization runs outside the lock. It alone owns
        // server conflict resolution. Never replay an archived player here.
        if(live())await sync.syncNow('items-resolved');
      }catch(_){
        if(!finished&&client&&turn===generation&&client.current()){
          sync.event('items_release_deferred',{feature:'sync',status:'error',error_code:'sync_confirm_missing'});
        }
      }finally{
        running=false;
        if(!finished&&client&&available())schedule(30000);
      }
    }
    function schedule(ms){
      if(!finished&&!running&&timer===null&&available())timer=w.setTimeout(run,ms);
    }
    function wake(){schedule(500);}
    function reset(){
      generation++;
      if(timer!==null)w.clearTimeout(timer);
      timer=null;
    }
    w.addEventListener('pagehide',()=>{paused=true;reset();});
    w.addEventListener('pageshow',()=>{paused=false;wake();});
    w.addEventListener('ps-auth-state',()=>{reset();wake();});
    w.addEventListener('ps-sync-state',wake);
    w.addEventListener('online',wake);
    w.document.addEventListener('visibilitychange',()=>{if(available())wake();else reset();});
    wake();
  }
  return {mount,matches,plan,release};
});
