'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../studio/sync.js'),'utf8');
function section(from,to){const a=source.indexOf(from),b=source.indexOf(to,a+from.length);assert.ok(a>=0&&b>a);return source.slice(a,b);}
const code=section('function libLoad(','function libraryAfterRoundFailure(')+section('function outboxAckLibrary(','function _syncLibrary(')+section('function _syncLibrary(','\nfunction ');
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
    window:{storage},BASE:'https://fixture.invalid',LIBKEY:'body',TOMBKEY:'tomb',LIB_DIET:2,libPriv:true,
    JSON:{stringify:JSON.stringify,parse(s){if(s===raw)stats.parses++;return JSON.parse(s);}},
    pJSON:JSON.parse,hj:()=>({}),isTeamWs:()=>true,libUid:()=>state.uid,hash:v=>v,libHash:it=>it.name,
    srvPrivate:s=>!!s?.private,libSelCols:x=>x,libDietHas:()=>false,libDietItem:()=>0,libTs:it=>it.savedAt,
    libFolderShared:()=>false,libPullCap:()=>({chunk:2,budget:0}),libCrumb(){},libStamp:v=>v,
    libBlobPrepRows:async()=>{},outboxMark:async()=>{},
    syncIssue:(code,stage,msg)=>Object.assign(new Error(msg),{psCode:code,psStage:stage}),
    async syncFetch(stage,url,options){
      stats.requests.push(stage);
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
