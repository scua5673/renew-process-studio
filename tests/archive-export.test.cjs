'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const Journal=require('../studio/autosave-journal.js'), Recovery=require('../studio/autosave-recovery.js');
const sync=fs.readFileSync(require.resolve('../studio/sync.js'),'utf8');
const bridge=sync.slice(sync.indexOf('var autosaveRunner='),sync.indexOf('function autosaveSyncRun('));
function fixture(){
  const state={uid:'coach',wid:'team',personal:'personal',role:'admin',epoch:1,locked:false};
  const data=new Map(),hooks={};
  let lists=0,reads=0;
  const storage={
    async get(k){if(hooks.read)hooks.read(++reads,k);return data.has(k)?{value:data.get(k)}:null;},
    async set(k,v,current){current();data.set(k,v);return true;},
    async keys(prefix){if(hooks.list)hooks.list(++lists);return [...data.keys()].filter(k=>k.startsWith(prefix));}
  };
  const c=vm.createContext({
    PSAutoSaveJournal:Journal,PSAutosaveRecoveryUI:Recovery,PSAutosaveMerge:{},PSAutosaveRuntime:{},storage,hash:Journal.hash,
    holdConflictContext:()=>state.locked?null:{uid:state.uid,wid:state.wid,seal:'fixture',epoch:state.epoch},
    getSess:()=>({uid:state.uid}),personalWid:()=>state.personal,activeWs:()=>state.wid,
    activeWsObj:()=>({role:'member',kind:'team'}),permsRaw:()=>JSON.stringify({defaultRole:state.role}),
    KEYS:['scout_tool_v1','cs_notes_v1'],PERSONAL:{cs_notes_v1:1},PLAYER_BLIND:['scout_tool_v1'],
    isItemKey:()=>false,isIdpPrivateKey:()=>false,isIdpPubKey:()=>false,
    _itemsPatchFailures:[],_itemsWritingN:0,itemsWriteFlush:()=>assert.fail('read-only export must not flush'),
    itemsStaleAPI:()=>assert.fail('read-only export must not open a review'),keyLabel:k=>k,
    syncIssue:(code,stage)=>new Error(stage)
  });c.window=c;vm.runInContext(bridge,c);
  const archive=(wid='team',reason='conflict',value='\u0000 local\r\n')=>c.autosaveJournal(wid).archive(c.autosaveContext(wid),
    wid==='personal'?'cs_notes_v1':'scout_tool_v1',value,'  remote\t',5,reason);
  return {state,c,data,hooks,archive,backup:()=>c.PSAutosaveRecovery.backup()};
}
test('backup returns exact authorized team and personal originals, including duplicates but not receipts or other teams',async()=>{
  const f=fixture();assert.deepEqual(await f.backup(),[]);
  const first=await f.archive();await f.archive();await f.archive('personal','reviewed-local','');
  await f.archive('team','items-stale-resolved');
  f.state.wid='other';await f.archive('other');f.state.wid='team';
  const before=new Map(f.data),rows=await f.backup();assert.deepEqual(f.data,before);
  assert.equal(rows.length,3);
  assert.deepEqual(rows.find(r=>r.metadata.id===first.id),{
    metadata:{...first,wid:'team'},localRaw:'\u0000 local\r\n',remoteRaw:'  remote\t'
  });
  assert.equal(rows.find(r=>r.metadata.wid==='personal').localRaw,'');
  assert.equal(rows.filter(r=>r.metadata.wid==='team').length,2);
});
test('restricted entries remain hidden from the UI and prevent partial backup',async()=>{
  const f=fixture();await f.archive();await f.archive('personal');f.state.role='player';
  assert.equal((await f.c.autosaveArchiveList()).length,1);
  await assert.rejects(f.backup(),/autosave_access/);
});
test('export rejects stale writes, unavailable modules, locked storage and invalid journal records',async()=>{
  const f=fixture();await f.archive();f.c._itemsWritingN=1;
  await assert.rejects(f.backup(),/archive_incomplete/);
  f.c._itemsWritingN=0;f.state.locked=true;await assert.rejects(f.backup(),/owner_changed/);
  f.state.locked=false;const [k]=f.data.keys(),original=JSON.parse(f.data.get(k));
  f.data.set(k,JSON.stringify({...original,localRaw:'changed'}));await assert.rejects(f.backup(),/Corrupt/);
  f.c.PSAutosaveRuntime=null;await assert.rejects(f.backup(),/unavailable/);
});
for(const [field,next] of Object.entries({uid:'new',wid:'other',epoch:2,personal:'other',role:'player'})){
  test('a changed '+field+' during an archive read cancels the export',async()=>{
    const f=fixture();await f.archive();
    f.hooks.read=n=>{if(n===2)f.state[field]=next;};
    await assert.rejects(f.backup());
  });
}
test('the final inventory must still match even when the count and hashes stay equal',async()=>{
  const f=fixture();await f.archive();
  f.hooks.list=n=>{
    if(n===3){
      const [k]=f.data.keys(),r=JSON.parse(f.data.get(k));
      f.data.set(k,JSON.stringify({...r,at:r.at+1}));
    }
  };
  await assert.rejects(f.backup(),/archive_changed/);
});
test('a missing original at the read boundary fails the entire export',async()=>{
  const f=fixture();await f.archive();f.hooks.read=(n,k)=>{if(n===2)f.data.delete(k);};
  await assert.rejects(f.backup(),/autosave_read/);
});
