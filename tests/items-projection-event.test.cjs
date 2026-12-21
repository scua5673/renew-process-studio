'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const vm=require('node:vm'), fs=require('node:fs'), path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'../studio',name),'utf8');
const scout=read('scout.html'),apply=scout.slice(scout.indexOf('function itemsApply('),scout.indexOf('function itemsRerender('));
const raw=JSON.stringify,copy=x=>JSON.parse(raw(x));
const hash=require('../studio/autosave-journal.js').hash;

function fixture(body={}){
  const events=[],archive=new Map(),owner={uid:'internal-user',wid:'internal-team',seal:'internal-seal',epoch:1};
  const env={state:{kind:'ok',at:1},permission:'team-edit',unlocked:true,kind:'team',overlay:copy};
  const parent={PSSync:{
    state:()=>env.state,dataUnlocked:()=>env.unlocked,activeWsObj:()=>({kind:env.kind,id:owner.wid}),session:()=>({uid:owner.uid}),
    event:(name,payload)=>events.push(copy({name,...payload}))
  }};
  vm.runInNewContext(read('sync-items-stale.js'),{window:parent});
  const journal={list:async()=>[...archive.values()].map(x=>x.metadata),read:async(c,id)=>archive.get(id)};
  const api=parent.PSItemsStale.create({context:()=>({...owner}),permission:()=>env.permission,journal:()=>journal,hash});
  const roster=Array.from({length:36},(_,i)=>({id:'p'+i,name:'private name '+i,profile:i<13?{strengths:'private note '+i,develop:'private second '+i}:{}}));
  Object.assign(roster[0].profile,body);
  const rows=roster.concat(Array.from({length:4},(_,i)=>({id:'d'+i,_del:200})));
  const pairs=rows.map(p=>['sq:'+p.id,raw(p)]),observed={},meta={h:{},c:{}};
  pairs.forEach(([k,v],i)=>{observed[k]=meta.c[k]=i+100;meta.h[k]=hash(v);});
  function project(){
    return api.project(pairs,observed,meta,{pending:!!env.pending,confirmed:{},held:api.mark({}),players:[],rows:0,n:0,tombs:{}});
  }
  const frame={window:{parent},data:{players:copy(roster)},KEY:'main',PDKEY:'deleted',localStorage:{getItem:()=>null},
    teamSaveOwner:()=>raw(owner),isTargetPl:p=>p.type==='target',itemsPI:()=>({active:()=>true,readAll:async()=>project()}),
    plTombApply:x=>x,rosterOutboxOwner:()=>true,rosterOutbox:()=>({overlay:env.overlay}),scoutAutomaticWriteAllowed:()=>false,rosterRemember(){}};
  vm.runInNewContext(apply,frame);
  function pendingEntry(i,released){
    const id='source'+i,metadata={k:'scout_tool_v1',id,reason:'items-stale-device'};
    const localRaw=raw({v:1,kind:metadata.reason,owner,sequence:i+1,at:5,ids:['p0'],expected:{p0:null},authored:{p0:raw(roster[0])},written:[]});
    const remoteRaw=raw({v:1,kind:'items-stale-device-comparison',provenance:'device-idb',values:{p0:null}});
    archive.set(id,{metadata,localRaw,remoteRaw});
    if(released){
      const choice={v:1,kind:'items-stale-resolution',choice:'keep-current-device',uid:owner.uid,wid:owner.wid,
        archiveId:id,originalLocalRaw:localRaw,originalRemoteRaw:remoteRaw,currentRaw:'{}'};
      archive.set('receipt'+i,{metadata:{...metadata,id:'receipt'+i,reason:'items-stale-resolved'},localRaw:raw(choice),remoteRaw:choice.currentRaw});
    }
  }
  return {events,env,api,frame,owner,meta,observed,project,roster,pendingEntry,report:parent.PSItemsStale.reportProjection};
}

const full={players:36,observed:40,tombs:4,matched:36,pairs:13,held:0,released:0,profiles:36,filled:0};
test('projection counts only verified final profile pairs, including an already-current screen, once per team',async()=>{
  for(const unchanged of [false,true]){
    const h=fixture();await h.api.load();
    if(!unchanged)h.frame.data.players.slice(5,13).forEach(p=>p.profile={});
    h.frame.data.players.push({id:'candidate',type:'target',name:'private target'});
    assert.equal(await h.frame.itemsApply('sync'),!unchanged);
    await h.frame.itemsApply('sync');
    assert.deepEqual(h.events,[{name:'items_projection',feature:'sync',status:'ok',meta:full}]);
    h.owner.wid='other-team';await h.api.load();await h.frame.itemsApply('boot');assert.equal(h.events.length,2);
  }
});

test('held journal entries are separate from player count and only verified release receipts retire them',async()=>{
  const h=fixture();
  for(let i=0;i<648;i++)h.pendingEntry(i,false);
  await h.api.load();h.env.state={kind:'ask',itemsProjectionAt:28};
  await h.frame.itemsApply('sync');
  assert.deepEqual(h.events[0].meta,{...full,matched:35,profiles:35,pairs:12,held:648});
  for(let i=0;i<648;i++)h.pendingEntry(i,true);
  await h.api.load();h.env.state={kind:'ok',at:29};
  await h.frame.itemsApply('sync');
  assert.deepEqual(h.events[1].meta,{...full,released:648});
});

test('pending overlays, stale versions, stale local values and trimmed blanks cannot confirm profile pairs',async()=>{
  const h=fixture();await h.api.load();
  h.env.overlay=players=>{
    const out=copy(players);
    out[0].profile.strengths='other text';
    out[1].profile.develop=' ';
    out[2].name='other name';
    return out;
  };
  h.meta.c['sq:p3']--;h.meta.h['sq:p4']='unverified';
  await h.frame.itemsApply('sync');
  assert.deepEqual(h.events[0].meta,{...full,matched:31,profiles:31,pairs:8});
});

test('only live, current, non-duplicate, complete team projections can report',async()=>{
  for(const mode of ['locked','wrong-owner','permission','stale-journal','busy','incomplete','pending','personal','duplicate','unobserved','forged']){
    const h=fixture();await h.api.load();
    if(mode==='pending')h.env.pending=true;
    if(mode==='unobserved')Object.keys(h.observed).forEach(k=>delete h.observed[k]);
    const result=h.project();
    if(mode==='locked')h.env.unlocked=false;
    if(mode==='wrong-owner')h.owner.wid='switched-team';
    if(mode==='permission')h.env.permission=null;
    if(mode==='stale-journal')await h.api.load();
    if(mode==='busy')h.env.state={kind:'busy'};
    if(mode==='incomplete')h.env.state={kind:'ask'};
    if(mode==='personal')h.env.kind='personal';
    if(mode==='duplicate')h.roster.push(h.roster[0]);
    h.report(mode==='forged'?{...result}:result,h.roster);
    assert.deepEqual(h.events,[],mode);
  }
});

test('event failure never prevents a confirmed roster update',async()=>{
  const h=fixture();await h.api.load();h.frame.data.players[0].profile={};
  h.frame.window.parent.PSSync.event=()=>{throw Error('unavailable');};
  assert.equal(await h.frame.itemsApply('sync'),true);
  assert.deepEqual(copy(h.frame.data.players),h.roster);
});

test('profile coverage verifies the final overlay without reporting a player or any measurement',async()=>{
  const h=fixture({dob:'2002-07-01',height:'178',weight:'69'});
  await h.api.load();await h.frame.itemsApply('sync');
  assert.deepEqual(h.events[0].meta,{...full,filled:3});
  h.env.overlay=list=>{const copyList=copy(list);delete copyList[0].profile.height;return copyList;};
  await h.frame.itemsApply('sync');
  assert.deepEqual(h.events[1].meta,{...full,profiles:35,filled:0});
  assert.doesNotMatch(raw(h.events),/2002|178|private|p0/);
});
