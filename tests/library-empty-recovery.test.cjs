'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../studio/sync.js'),'utf8');
function section(from,to){const a=source.indexOf(from),b=source.indexOf(to,a+from.length);assert.ok(a>=0&&b>a);return source.slice(a,b);}
const coEdit=require('../studio/train-coedit.js');
const code=section('function libTs(','function libShareJSON(')+section('function libLoad(','function libraryAfterRoundFailure(')+section('function outboxAckLibrary(','function _syncLibrary(')+section('function _syncLibrary(','\nfunction ');
const active={lib_id:'A',owner_id:'user',private:true,saved_at:11,item:{name:'A',savedAt:11}};
const deleted={lib_id:'B',owner_id:'user',private:true,saved_at:10,deleted_at:12,item:null};
function fixture(raw,{rows=[active,deleted],tombs=[]}={}){
  const data=new Map([['cs_lib_rev','100'],['tomb',JSON.stringify(tombs)]]);
  const stats={reads:0,parses:0,requests:[],writes:[]};
  const state={raw,current:true,uid:'user'};
  const meta={ls:{sig:rows.length+'|yesterday|12',rev:'100',tomb:tombs.length},ld:2,li:{A:{h:'A',s:11}}};
  const storage={
    async get(){stats.reads++;if(state.onRead)state.onRead();return state.raw==null?null:{value:state.raw};},
    async replaceIfValue(key,expected,value){assert.equal(key,'body');if(state.raw!==expected)return false;state.raw=value;return true;}
  };
  const ctx=vm.createContext({
    localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v))},
    window:{storage,PSCoEdit:coEdit},PSCoEdit:coEdit,BASE:'https://fixture.invalid',LIBKEY:'body',TOMBKEY:'tomb',LIB_DIET:2,libPriv:true,
    JSON:{stringify:JSON.stringify,parse(s){if(s===raw)stats.parses++;return JSON.parse(s);}},
    pJSON:JSON.parse,hj:()=>({}),isTeamWs:()=>true,libUid:()=>state.uid,hash:v=>v,libHash:it=>it.name+(it._vaultMetaAt||""),
    srvPrivate:s=>!!s?.private,libSelCols:x=>x,libDietHas:()=>false,libDietItem:()=>0,syncHttpError:(stage,status)=>new Error(stage+status),setMetaExact:m=>{stats.committed=structuredClone(m);},
    libFolderShared:()=>false,libPullCap:()=>({chunk:2,budget:0}),libCrumb(){},libStamp:v=>v,
    libBlobPrepRows:async()=>{},outboxMark:async()=>{},
    syncIssue:(code,stage,msg)=>Object.assign(new Error(msg),{psCode:code,psStage:stage}),
    async syncFetch(stage,url,options){
      stats.requests.push(stage);
      if(stage==='library_body_meta'||stage==='library_push_meta'){
        const q=new URL(url).searchParams;
        const r=rows.find(x=>'eq.'+x.lib_id===q.get('lib_id'));
        assert.equal(q.get('workspace_id'),'eq.W');assert.equal(q.get('owner_id'),'eq.user');
        assert.equal(q.get('private'),'eq.'+r.private);assert.equal(q.get('deleted_at'),'is.null');
        assert.equal(q.get('saved_at'),'eq.'+r.saved_at);assert.equal(q.get('updated_at'),'eq.'+r.updated_at);
        if(stage==='library_body_meta'){
          if(state.onMeta)state.onMeta();
          return {ok:true,json:async()=>[structuredClone(r)]};
        }
        assert.equal(options.method,'PATCH');assert.equal(options.headers.Prefer,'return=representation');
        if(state.race)return {ok:true,json:async()=>[]};
        const patch=JSON.parse(options.body);stats.writes.push(patch);Object.assign(r,patch,{updated_at:'two'});
        return {ok:true,json:async()=>[structuredClone(r)]};
      }
      if(options.method==='POST')stats.writes.push(...JSON.parse(options.body));
      if(stage==='library_probe'&&state.onProbe)state.onProbe();
      if(stage==='library_body'&&state.onBody)state.onBody();
      const result=stage==='library_probe'?(url.includes('updated_at')?[{updated_at:'yesterday'}]:[{deleted_at:12}]):
        stage==='library_body'?rows.filter(row=>!state.omit&&decodeURIComponent(url).includes('"'+row.lib_id+'"')):rows;
      return {ok:true,headers:{get:()=>'0-0/'+rows.length},json:async()=>result,text:async()=>JSON.stringify(result)};
    }
  });
  vm.runInContext(code,ctx);
  return {stats,state,data,meta,run:(wid='W')=>ctx.syncLibrary('test',meta,1000,wid,()=>state.current)};
}

for(const raw of [null,'[]','[  ]'])test('unchanged server and revision, cache '+raw+' recovers live records only',async()=>{
  const h=fixture(raw);
  const result=await h.run();
  assert.equal(result.applied,1);
  assert.deepEqual(JSON.parse(h.state.raw),[{libId:'A',name:'A',savedAt:11}]);
  assert.notEqual(h.data.get('cs_lib_rev'),'100');
  assert.deepEqual(h.stats.writes,[]);
  await h.run();
  assert.equal((await h.run()).libSkipped,true);
  assert.equal(h.stats.reads,2);
  assert.deepEqual(h.stats.writes,[]);
});
test('verify a nonempty body once per open workspace without decoding or re-fetching it',async()=>{
  const h=fixture('[{"name":"large test item","libId":"A"}]');
  for(let i=0;i<3;i++)assert.equal((await h.run()).libSkipped,true);
  assert.equal(h.stats.reads,1);assert.equal(h.stats.parses,0);
  h.state.uid='other';await h.run();await h.run('next');
  assert.equal(h.stats.reads,3);assert.ok(h.stats.requests.every(stage=>stage==='library_probe'));
});
test('unchanged deletion markers never become outbound deletes on recovery',async()=>{
  const tombs=[{id:'C',at:900}],rows=[active,deleted,{...active,lib_id:'C'}];
  const h=fixture(null,{rows,tombs});
  assert.equal((await h.run()).applied,1);
  assert.deepEqual(JSON.parse(h.state.raw).map(it=>it.libId),['A']);
  assert.deepEqual(JSON.parse(h.data.get('tomb')),tombs);
  assert.deepEqual(h.stats.writes,[]);
});
test('a real deletion of the final local item still syncs',async()=>{
  const h=fixture('[]');
  h.data.set('cs_lib_rev','101');
  h.data.set('tomb',JSON.stringify([{id:'A',at:900}]));
  assert.equal((await h.run()).pushed,1);
  assert.equal(h.stats.writes[0].deleted_at,900);
  assert.equal(h.stats.writes[0].lib_id,'A');
});
test('a newer edit or account switch during a read aborts recovery',async()=>{
  for(const key of ['onProbe','onRead','onBody','switch']){
    const h=fixture(null),edit='[{"libId":"new"}]';
    if(key==='switch')h.state.onRead=()=>{h.state.current=false;};
    else h.state[key]=()=>{h.state.raw=edit;h.data.set('cs_lib_rev','102');};
    await assert.rejects(h.run(),e=>e.psCode===(key==='switch'?'sync_workspace_changed':'sync_local_changed'));
    assert.equal(h.state.raw,key==='switch'?null:edit);assert.deepEqual(h.stats.writes,[]);
  }
});
test('an empty response for active rows is retried and never cached as complete',async()=>{
  const h=fixture(null);
  h.state.omit=true;
  await assert.rejects(h.run(),e=>e.psCode==='sync_confirm_missing');
  assert.equal(h.state.raw,null);
  h.state.omit=false;
  assert.equal((await h.run()).applied,1);
  assert.deepEqual(h.stats.writes,[]);
});
test('a partial download leaves the original copy untouched until every requested item arrives',async()=>{
  const h=fixture('[]',{rows:[active,{...active,lib_id:'D',item:null}]});
  await assert.rejects(h.run(),e=>e.psCode==='sync_confirm_missing');
  assert.equal(h.state.raw,'[]');assert.deepEqual(h.stats.writes,[]);
});
test('a deletion during recovery cannot be covered up by late server data',async()=>{
  const h=fixture('[]');
  h.state.onBody=()=>h.data.set('tomb',JSON.stringify([{id:'A',at:2000}]));
  await assert.rejects(h.run(),e=>e.psStage==='library_tomb_changed');
  assert.equal(h.state.raw,'[]');assert.deepEqual(h.stats.writes,[]);
});
test('the thumbnail cleanup pass still runs for a nonempty, previously unprocessed library',async()=>{
  const h=fixture('[{"name":"A","libId":"A","savedAt":11}]');
  h.meta.ld=0;
  assert.equal((await h.run()).applied,0);
  assert.ok(h.stats.requests.includes('library_pull'));
  assert.equal(h.meta.ld,2);assert.deepEqual(h.stats.writes,[]);
  assert.equal((await h.run()).libSkipped,true);
});

function metaRow(id='A'){
  return {...active,lib_id:id,updated_at:'one',item:{...active.item,editedAt:10,createdBy:'user',folder:'remote',pages:[{title:'remote'}],matchRef:{mid:'original'}}};
}
function metaItem(libId='A'){
  const it={name:'A',libId,createdBy:'user',folder:'remote',pages:[{title:'remote'}],matchRef:{mid:'original'},editedAt:10,savedAt:11,pin:true};
  coEdit.touchMeta(it,'pin',20);return it;
}
function metaFixture(items,rows){
  const h=fixture(JSON.stringify(items),{rows});h.data.set('cs_lib_rev','101');
  for(const it of items)h.meta.li[it.libId]={s:11,h:'A',u:'one'};
  return h;
}
test('owner listing edits patch just the selected fields, preserve server body and never hide drafts',async()=>{
  const item=metaItem(), row=metaRow();
  item.cat='pass';coEdit.touchMeta(item,'cat',20);
  item.tags=['one'];coEdit.touchMeta(item,'tags',20);
  delete item.matchRef;coEdit.touchMeta(item,'matchRef',20);
  const h=metaFixture([item],[row]);
  assert.equal((await h.run()).pushed,1);
  assert.equal(item._vaultMetaAt,23);assert.equal(item.savedAt,11);assert.equal(item.editedAt,10);
  assert.deepEqual(Object.keys(h.stats.writes[0]).sort(),['item','pin','saved_at','tags']);
  assert.deepEqual(row.item,{name:'A',savedAt:11,editedAt:10,createdBy:'user',folder:'remote',pages:[{title:'remote'}],pin:true,tags:['one'],cat:'pass',_vaultMetaAt:23});
  assert.equal(row.private,true);assert.equal(row.owner_id,'user');assert.equal(row.saved_at,23);
  assert.equal(h.meta.li.A.u,'two');await h.run();assert.equal(h.stats.writes.length,1);
});
test('newer, deleted or reassigned rows stay intact and do not block unrelated owner edits',async()=>{
  for(const changes of [{saved_at:12},{deleted_at:13},{owner_id:'coach'},{updated_at:'new'}]){
    const blocked={...metaRow(),...changes}, other=metaRow('C');
    const h=metaFixture([metaItem(),metaItem('C')],[blocked,other]),before=h.state.raw;
    await assert.rejects(h.run(),e=>e.psStage==='library_push_meta'&&e.psCode==='sync_conflict');
    assert.equal(h.state.raw,before);assert.equal(blocked.item.pin,undefined);
    assert.equal(other.item.pin,true);assert.equal(h.stats.writes.length,1);
    assert.equal(h.stats.committed.li.A.s,11);assert.equal(h.stats.committed.li.C.s,20);
    assert.equal(h.stats.committed.ls,null);
  }
});
test('zero-row compare-and-set and mid-read local edits never become blind uploads',async()=>{
  for(const race of [true,false]){
    const h=metaFixture([metaItem()],[metaRow()]);
    if(race)h.state.race=true;else h.state.onMeta=()=>h.data.set('cs_lib_rev','102');
    await assert.rejects(h.run(),e=>e.psCode===(race?'sync_conflict':'sync_local_changed'));
    assert.equal(h.meta.li.A.s,11);assert.deepEqual(h.stats.writes,[]);
  }
});
test('lost metadata acknowledgement retries only confirm the exact fields, and imported timestamps alone never cause uploads',async()=>{
  const r=metaRow(),item=metaItem();r.saved_at=20;r.item.pin=true;r.item._vaultMetaAt=20;
  const h=metaFixture([item],[r]);await h.run();assert.deepEqual(h.stats.writes,[]);assert.equal(h.meta.li.A.s,20);
  const old=metaFixture([item],[r]);delete old.meta.li.A;await old.run();assert.deepEqual(old.stats.writes,[]);
  assert.equal(JSON.parse(old.state.raw)[0].folder,'remote');
  const mismatch=metaFixture([item],[{...r,item:{...r.item,pin:false}}]);
  await assert.rejects(mismatch.run(),e=>e.psCode==='sync_conflict');assert.deepEqual(mismatch.stats.writes,[]);
});
test('foreign pins are local to one viewer, workspace and owner, and cannot dirty shared training',()=>{
  const map=new Map(),store={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const it=Object.freeze({libId:'x',_teamOwner:'other',pin:false});
  assert.equal(coEdit.localPin(store,'a','team',it,true),true);
  assert.equal(coEdit.localPin(store,'a','team',it),true);
  assert.equal(coEdit.localPin(store,'b','team',it),false);
  assert.equal(coEdit.localPin(store,'a','team2',it),false);
  assert.equal(coEdit.localPin(store,'a','team',{...it,_teamOwner:'third'}),false);
  assert.equal(coEdit.localPin(store,'a','team',it,true),false);assert.equal(map.size,0);
});
test('a pin after a text edit cannot replace a newer server body, revive a deletion or discard the local edits',async()=>{
  for(const alteration of [{saved_at:15},{deleted_at:15},{updated_at:'changed'}]){
    const row={...metaRow(),...alteration},item=metaItem();item.editedAt=12;
    const h=metaFixture([item],[row]), original=h.state.raw;
    await assert.rejects(h.run(),e=>e.psStage==='library_push_meta');
    assert.equal(h.state.raw,original);assert.deepEqual(h.stats.writes,[]);
  }
});
test('a metadata-only update cannot acknowledge a mismatched server body or folder',async()=>{
  for(const mismatch of [{pages:[{title:'different'}]},{folder:'another-folder'}]){
    const item=Object.assign(metaItem(),mismatch),row=metaRow();
    const h=metaFixture([item],[row]),original=h.state.raw;
    await assert.rejects(h.run(),e=>e.psCode==='sync_conflict');
    assert.equal(h.state.raw,original);assert.equal(h.meta.li.A.s,11);assert.deepEqual(h.stats.writes,[]);
  }
});
test('unsharing and changing a tag together cannot leave the new tag in a public version',async()=>{
  const item=metaItem(),row={...metaRow(),private:false};
  item._teamSource='mine';item._teamSharedAt=11;
  item.tags=['private'];coEdit.touchMeta(item,'tags',21);
  const h=metaFixture([item],[row]);await h.run();
  assert.equal(h.stats.writes.length,1);
  assert.equal(h.stats.writes[0].private,true);
  assert.deepEqual(h.stats.writes[0].tags,['private']);
  assert.equal(row.private,true);
});
test('a newer remote pin cannot evict a pending local body edit',async()=>{
  const item={name:'pending',libId:'A',createdBy:'user',editedAt:15,savedAt:11};
  const row=metaRow();row.item.pin=true;row.item._vaultMetaAt=row.saved_at=20;
  const h=metaFixture([item],[row]), before=h.state.raw;
  await assert.rejects(h.run(),e=>e.psStage==='library_push_meta');
  assert.equal(h.state.raw,before);assert.equal(h.meta.li.A.s,11);assert.deepEqual(h.stats.writes,[]);
});
