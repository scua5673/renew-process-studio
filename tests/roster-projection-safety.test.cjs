'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const sync=fs.readFileSync(path.join(__dirname,'../studio/sync.js'),'utf8'),scout=fs.readFileSync(path.join(__dirname,'../studio/scout.html'),'utf8');
const raw=JSON.stringify,copy=x=>JSON.parse(raw(x)),MAIN='scout_tool_v1',PD='cs_player_del_v1';
function section(source,a,b){const x=source.indexOf(a),y=source.indexOf(b,x+a.length);assert.ok(x>=0&&y>x,a);return source.slice(x,y);}
const fn=(source,name)=>section(source,'function '+name+'(','\nfunction ');
const harnessPath=path.join(__dirname,'team-data-consistency.test.cjs'),harnessSource=fs.readFileSync(harnessPath,'utf8'),box={require:createRequire(harnessPath),__dirname,module:{exports:{}},console,URL,setImmediate,Buffer};
vm.runInNewContext(harnessSource.slice(0,harnessSource.indexOf('\nconst pushed='))+'\nmodule.exports={harness};',box);
const p=(id,name='Synthetic player',grp='A')=>({id,name,grp,type:'ours'}),doc=players=>({attrs:[],positions:[],meta:{evalMode:'fifa'},_items:{build:'2.808'},players:copy(players)});
function fixture(players){
  const h=box.module.exports.harness({key:'sq:fixture',dynamic:true,server:null}),c=h.c,saves=[];
  Object.assign(c,{ITEMS_ACTIVE:true,ITEMP:'sq:',ITEMS_HOLD:'ps_items_hold_v1',ITEMS_IDX:'ps_items_idx_v1',_itemConflicts:[],KEYS:[MAIN,PD],KEY:MAIN,PDKEY:PD,TKEY:'cs_scout_targets_v1',PS_BUILD:'2.809',scMainMigrationPending:false,
    PSRosterOutbox:require('../studio/roster-outbox.js'),PSPerms:{canEdit:()=>true,role:()=> 'executive'},
    itemsServerCheck:async()=>true,itemsPushAllowed:()=>true,isItemKey:k=>k.startsWith('sq:'),idbBacked:k=>k.startsWith('sq:'),data:doc(players),
    scoutStore:{get:k=>JSON.parse(h.local.get(k)||'null'),set(k,v){h.local.set(k,raw(v));saves.push({k,v:copy(v)});return true;}},
    evalMode:()=>'fifa',evalSetId:()=>'standard',canSeeTargets:()=>false,rosterKeepSave(){},posAbbr:x=>x,plStatusOf:p=>p.status||'ok',psAct(){}});
  h.local.set('ps_sync_session',raw(c.getSess()));
  c.storage.conditionalGuardVersion=1;
  c.storage.keys=async()=>[...h.idb.keys()];
  vm.runInContext(section(sync,'var _itemsT=null, _itemsPending=null','function itemsHoldOpen(')+'\n'+['itemsIdxKey','itemsIdx','itemVal','bigDrop','itemsReadAll','itemsResolveConflicts'].map(n=>fn(sync,n)).join('\n'),c);
  c.PSItems={patchVersion:1,active:()=>true,readAll:c.itemsReadAll,write:c.itemsWrite,writeReady:c.itemsWriteReady,flush:c.itemsWriteFlush};c.parent.PSItems=c.PSItems;c.parent.PS_BUILD='2.809';
  c.teamSaves={track(k,p){Promise.resolve(p).catch(()=>{});}};
  vm.runInContext(section(scout,'/* 2.825 — roster save coordinator.','\nfunction save(){')+'\n'+section(scout,'function teamSaveOwner(){','const teamSaves='),c);
  vm.runInContext(['isTargetPl','plTombs','plTombAdd','plTombApply','itemsPI','scoutAutomaticWriteAllowed','itemsApply','save'].map(n=>fn(scout,n)).join('\n'),c);
  function seedMain(){h.local.set(MAIN,raw(c.data));h.local.set(PD,'{}');for(const k of [MAIN,PD])h.server.set(k,{workspace_id:'team-a',k,v:h.local.get(k),cupd:10});}
  seedMain();const m=c.meta(),idx={};for(const player of players){const k='sq:'+player.id,v=raw(player);h.idb.set(k,v);h.server.set(k,{workspace_id:'team-a',k,v,cupd:10});m.h[k]=c.hash(v);m.c[k]=10;idx[player.id]=c.hash(v);}
  for(const k of [MAIN,PD]){m.h[k]=c.hash(h.local.get(k));m.c[k]=10;}c.setMeta(m);h.local.set('ps_items_idx_v1:team-a',raw(idx));
  const fetch=c.syncFetch;c.syncFetch=async(stage,...args)=>stage==='items_conflict'?{ok:true,json:async()=>[...h.server.values()]}:fetch(stage,...args);
  return Object.assign(h,{saves,main:()=>JSON.parse(h.local.get(MAIN)),serverPlayers:()=>[...h.server.keys()].filter(k=>k.startsWith('sq:')),async round(){const result=await h.run();assert.equal(result.error,undefined,raw(h.errors));await c.itemsApply('sync');return result;}});
}
test('69 local rows cannot promote 25 old identities into a confirmed roster of 44 over boot and two sync/save rounds',async()=>{
  const players=Array.from({length:44},(_,i)=>p('active-'+i,'Synthetic '+i,i<26?'A':'B')),h=fixture(players),orphans=[];
  for(let i=0;i<25;i++){const key='sq:old-'+i,v=raw(p('old-'+i,'Synthetic '+i,''));h.idb.set(key,v);orphans.push([key,v]);}
  const priorMeta=h.c.meta();for(const [k,v]of orphans){priorMeta.h[k]=h.c.hash(v);priorMeta.c[k]=1;}h.c.setMeta(priorMeta); // stale persisted confirmation is insufficient
  assert.equal(await h.c.itemsApply('boot'),false);assert.equal(h.c.data.players.length,44);
  await h.round();h.c.save();await h.round();assert.equal(h.c.data.players.length,44);assert.equal(h.main().players.length,44);assert.equal(h.serverPlayers().length,44);
  for(const [k,v]of orphans)assert.equal(h.idb.get(k),v);assert.equal(h.c.holdList().length,0);assert.equal(h.c.data.players.filter(x=>!x.grp).length,0);
});
test('a new player confirmed on another device is included without merging equal names',async()=>{
  const h=fixture([p('a','Same name')]),remote=p('new','Same name','B');h.server.set('sq:new',{workspace_id:'team-a',k:'sq:new',v:raw(remote),cupd:11});
  await h.round();assert.deepEqual(Array.from(h.c.data.players,x=>x.id),['a','new']);assert.equal(h.c.data.players[1].grp,'B');assert.equal(h.c._itemsPending,null,'projection save does not enqueue row writes');
  await h.round();assert.equal(h.serverPlayers().length,2);assert.equal(JSON.parse(h.server.get(MAIN).v).players.length,2);
});
test('an actual direct addition remains visible during its pending write and creates the new server row',async()=>{
  const h=fixture([p('a','Same name')]);h.c.data.players.push(p('new','Same name','B'));h.c.save();assert.equal(await h.c.itemsApply('pending'),false);assert.equal(h.c.data.players.length,2);
  await h.round();await h.round();assert.equal(h.server.get('sq:new').v,raw(p('new','Same name','B')));assert.equal(h.main().players.length,2);assert.equal(h.serverPlayers().length,2);
});
test('legacy deletion records filter the assembled roster and prevent a missing server live-row insert',async()=>{
  const h=fixture([p('a'),p('deleted','Deleted player','')]),original=h.idb.get('sq:deleted');h.server.delete('sq:deleted');h.local.set(PD,raw({deleted:20}));
  assert.equal(await h.c.itemsApply('boot'),true);assert.deepEqual(Array.from(h.c.data.players,x=>x.id),['a']);assert.equal(h.c._itemsPending,null);assert.equal(h.idb.get('sq:deleted'),original);
  await h.round();await h.round();assert.equal(h.server.has('sq:deleted'),false);assert.equal(h.main().players.length,1);assert.equal(h.idb.get('sq:deleted'),original);
});
test('two actual sync and projection saves retain a deleted/live conflict original and its review',async()=>{
  const h=fixture([p('a'),p('held','Held player','')]),base=h.idb.get('sq:held'),mine=raw({...JSON.parse(base),memo:'unsent note'}),tomb=raw({_del:20});
  h.idb.set('sq:held',mine);h.server.set('sq:held',{workspace_id:'team-a',k:'sq:held',v:tomb,cupd:11});h.local.set(PD,raw({held:20}));
  await h.round();assert.deepEqual(Array.from(h.c.data.players,x=>x.id),['a']);assert.equal(h.c.holdList().some(x=>x.k==='sq:held'),true);assert.equal(h.idb.get('sq:held'),mine);
  h.c.save();await h.round();assert.equal(h.c.holdList().some(x=>x.k==='sq:held'),true);assert.equal(h.idb.get('sq:held'),mine);assert.equal(h.server.get('sq:held').v,tomb);assert.equal(h.main().players.length,1);
});
test('an unresolved ungrouped row cannot replace the current roster group or enter as a new player',async()=>{
  const h=fixture([p('a','Player','A')]),base=h.idb.get('sq:a'),mine=raw(p('a','Player','')),server=raw({...p('a','Player','B'),memo:'remote edit'});h.idb.set('sq:a',mine);h.server.set('sq:a',{workspace_id:'team-a',k:'sq:a',v:server,cupd:11});
  assert.equal(await h.c.itemsApply('boot'),false);assert.equal(h.c.data.players[0].grp,'A');await h.round();assert.equal(h.c.data.players[0].grp,'A');h.c.save();await h.round();assert.equal(h.idb.get('sq:a'),mine);assert.equal(h.c.meta().h['sq:a'],h.c.hash(base));assert.equal(h.c.holdList().length,1);
});
test('row projection begun for an old account cannot finish after an owner change',async()=>{
  const h=fixture([p('a')]);let release;const gate=new Promise(r=>release=r);h.hooks.idbRead=()=>gate;const pending=h.c.itemsReadAll();await Promise.resolve();h.switch();release();assert.equal(await pending,null);
});
test('a device-only tombstone must not remove a live player before a team round confirms deletion',async()=>{
  const h=fixture([p('a'),p('b')]),key='sq:a',tomb=raw({_del:110});
  h.idb.set(key,tomb);
  await h.c.itemsApply('boot');
  assert.deepEqual(h.main().players.map(p=>p.id),['a','b']);
  assert.equal(h.saves.length,0);
  h.server.set(key,{workspace_id:'team-a',k:key,v:tomb,cupd:22});
  const m=h.c.meta();m.h[key]=h.c.hash(tomb);m.c[key]=22;h.c.setMeta(m);
  await h.round();
  assert.deepEqual(h.main().players.map(p=>p.id),['b']);
});
for(const damage of ['get-error','wrong-identity','bad-json','wrong-kind'])test('an unreadable row is isolated during roster projection: '+damage,async()=>{
  const players=Array.from({length:7},(_,i)=>p('p'+i)),h=fixture(players);
  // An unstamped older roster normally absorbs at most five missing rows. Known but unreadable
  // records must never be mistaken for absent rows, be healed, or replace another identity.
  delete h.c.data._items;
  const original=h.c.storage.get;
  for(let i=0;i<6;i++){
    const k='sq:p'+i;
    if(damage==='get-error')continue;
    const bad=damage==='bad-json'?'broken':raw(damage==='wrong-kind'?{...p('p'+i),type:'target'}:p('p6','Wrong player'));
    h.idb.set(k,bad);
    const m=h.c.meta();m.h[k]=h.c.hash(bad);h.c.setMeta(m);
  }
  h.c.storage.get=function(k){if(damage==='get-error'&&/^sq:p[0-5]$/.test(k))return Promise.reject(Error('temporary read failure'));return original.apply(this,arguments);};
  const good=raw({...p('p6'),num:'41'});
  h.idb.set('sq:p6',good);const m=h.c.meta();m.h['sq:p6']=h.c.hash(good);h.c.setMeta(m);
  h.c.itemsObserveServer(Object.fromEntries(h.server));
  const heal=[];h.c.rosterHealRows=ids=>heal.push(...ids);
  await h.c.itemsApply('sync');
  assert.deepEqual(h.main().players,[...players.slice(0,6),JSON.parse(good)]);
  assert.deepEqual(heal,[]);
});
test('a known-deleted live row cannot PATCH its already-confirmed server tombstone',async()=>{
  const h=fixture([p('a')]),key='sq:deleted',mine=raw(p('deleted','Deleted player','')),tomb=raw({_del:20});h.idb.set(key,mine);h.server.set(key,{workspace_id:'team-a',k:key,v:tomb,cupd:10});h.local.set(PD,raw({deleted:20}));
  const m=h.c.meta();m.h[key]=h.c.hash(tomb);m.c[key]=10;h.c.setMeta(m);
  await h.round();await h.round();assert.equal(h.server.get(key).v,tomb);assert.equal(h.idb.get(key),mine);assert.equal(h.c.holdList().some(x=>x.k===key),true);assert.equal(h.main().players.length,1);
  const shown=h.c.holdConflictView(h.c.holdList().find(x=>x.k===key));assert.ok(await h.c.holdConflictChoose(key,false,shown));await h.round();assert.equal(h.idb.get(key),tomb);assert.equal(h.c.holdList().some(x=>x.k===key),false);
});
test('2.954 — an unchanged deleted-player copy takes the later server tombstone instead of looping in review',async()=>{
  const h=fixture([p('a')]),key='sq:gone',mine=raw(p('gone','Gone player','A')),tomb=raw({_del:30});h.idb.set(key,mine);h.server.set(key,{workspace_id:'team-a',k:key,v:tomb,cupd:30});h.local.set(PD,raw({gone:29}));
  const m=h.c.meta();m.h[key]=h.c.hash(mine);m.c[key]=10;h.c.setMeta(m);
  await h.round();assert.equal(h.idb.get(key),tomb,'서버의 지움을 받는다');assert.equal(h.c.holdList().some(x=>x.k===key),false,'검토 기록이 남지 않는다');assert.equal(h.c.meta().h[key],h.c.hash(tomb));assert.equal(h.c.meta().c[key],30);
  await h.round();assert.equal(h.server.get(key).v,tomb);assert.equal(h.requests.some(r=>r.stage.startsWith('kv_push')&&r.url.includes('sq%3Agone')),false,'다시 올리지 않는다');assert.equal(h.main().players.length,1);
});
test('a deleted player can receive only the missing label without a review, upload or reactivation',async()=>{
  for(const unsent of [false,true]){
    const h=fixture([p('active')]),key='sq:gone',old={...p('gone'),posId:'pos_cb'};
    const mine=raw(unsent?{...old,memo:'unsent'}:old),team=raw({...old,posName:'CB'});
    h.local.set(PD,raw({gone:25}));h.idb.set(key,mine);
    h.server.set(key,{workspace_id:'team-a',k:key,v:team,cupd:20});
    await h.round();await h.round();
    assert.equal(h.idb.get(key),unsent?mine:team);
    assert.equal(h.server.get(key).v,team);
    assert.equal(h.c.holdList().some(x=>x.k===key),unsent);
    assert.deepEqual(h.main().players.map(x=>x.id),['active']);
    assert.equal(h.requests.some(r=>r.stage.startsWith('kv_push')&&r.url.includes('sq%3Agone')),false);
  }
});
test('first observation of an already-cached confirmed remote player signals projection after exact metadata',async()=>{
  const h=fixture([p('a')]),extra=p('remote','Remote player','B'),key='sq:remote',v=raw(extra);h.idb.set(key,v);h.server.set(key,{workspace_id:'team-a',k:key,v,cupd:10});const m=h.c.meta();m.h[key]=h.c.hash(v);m.c[key]=10;h.c.setMeta(m);
  assert.equal(await h.c.itemsApply('boot'),false);const revisions=[];h.hooks.localWrite=k=>{if(k==='ps_items_rev')revisions.push(h.c.meta().c[key]);};
  await h.round();assert.deepEqual(revisions,[10]);assert.equal(h.c.data.players.length,2);assert.equal(h.c.data.players[1].grp,'B');
});
for(const local of [true,false])test('deleted-row '+(local?'local':'server')+' choice remains pending while roster backend writes are closed',async()=>{
  const h=fixture([p('a')]),key='sq:deleted',mine=raw(p('deleted')),tomb=raw({_del:20});h.idb.set(key,mine);h.server.set(key,{workspace_id:'team-a',k:key,v:tomb,cupd:10});h.local.set(PD,raw({deleted:20}));const m=h.c.meta();m.h[key]=h.c.hash(tomb);m.c[key]=10;h.c.setMeta(m);
  await h.round();const shown=h.c.holdConflictView(h.c.holdList().find(x=>x.k===key));assert.ok(await h.c.holdConflictChoose(key,local,shown));const start=h.requests.length;
  h.c.itemsPushAllowed=()=>false;await h.round();assert.equal(h.idb.get(key),mine);assert.equal(h.server.get(key).v,tomb);assert.equal(h.c.holdList().find(x=>x.k===key).choice,local?'local':'server');
  assert.equal(h.requests.slice(start).some(r=>r.stage.startsWith('kv_push')&&r.url.includes('sq%3Adeleted')),false);
});
for(const origin of ['profile','team row'])test(origin+' confirmed deletion removes the same unindexed ID after roster reorder and two real sync rounds',async()=>{
  const players=Array.from({length:69},(_,i)=>p('synthetic-'+i,'Synthetic '+i,i<44?'A':'')),h=fixture(players),id='synthetic-44',key='sq:'+id;
  const idx=JSON.parse(h.local.get('ps_items_idx_v1:team-a'));for(let i=44;i<69;i++)delete idx['synthetic-'+i];h.local.set('ps_items_idx_v1:team-a',raw(idx));
  let confirmed;const button={};Object.assign(h.c,{$:()=>button,psConfirm:(_text,fn)=>confirmed=fn,closePlayer(){},renderTeam(){},toast(){},pl:h.c.data.players.find(x=>x.id===id),gi:44,del:button});
  const handler=origin==='profile'?section(scout,'  if($("plDelete"))$("plDelete").onclick=()=>{','  $("plName").value'):section(scout,'    del.onclick=()=>{psConfirm((pl.name||"이 선수")+" 삭제? 평가 기록도 함께 삭제됩니다.",()=>{','    const acts=');
  vm.runInContext(handler,h.c);button.onclick();assert.equal(typeof confirmed,'function');
  // The modal captured an old object/index. A sync replaced and reordered the list meanwhile.
  h.c.data.players=copy(h.c.data.players).reverse();confirmed();assert.equal(h.c.data.players.length,68);assert.equal(h.c.data.players.some(x=>x.id===id),false);assert.ok(JSON.parse(h.local.get(PD))[id]);
  h.c.save();await h.round();await h.round();assert.equal(h.main().players.length,68);assert.equal(JSON.parse(h.server.get(MAIN).v).players.length,68);assert.ok(JSON.parse(h.idb.get(key))._del);assert.ok(JSON.parse(h.server.get(key).v)._del);
  const remaining=[...h.server.values()].filter(x=>x.k.startsWith('sq:')&&!JSON.parse(x.v)._del);assert.equal(remaining.length,68);assert.equal(h.c.holdList().length,0);
});
test('failed deletion-record save leaves the profile and roster intact before any item request',async()=>{
  const h=fixture([p('a')]),button={};let confirmed;Object.assign(h.c,{$:()=>button,psConfirm:(_text,fn)=>confirmed=fn,pl:h.c.data.players[0]});
  await h.c.itemsStaleAPI().load();
  vm.runInContext(section(scout,'  if($("plDelete"))$("plDelete").onclick=()=>{','  $("plName").value'),h.c);h.c.scoutStore.set=(k)=>k!==PD;button.onclick();confirmed();
  assert.equal(h.c.data.players.length,1);assert.equal(h.c._itemsActiveJobs.length,0);assert.equal(h.c.itemsWriteBusy(),false);
});
function deletionHandler(origin){
  if(origin==='profile')return section(scout,'  if($("plDelete"))$("plDelete").onclick=()=>{','  $("plName").value');
  if(origin==='player list')return section(scout,'    del.onclick=()=>{psConfirm(`"${pl.name||"이름 없는"}" 선수를 삭제할까요?`,','    const pdf=');
  return section(scout,'    del.onclick=()=>{psConfirm((pl.name||"이 선수")+" 삭제? 평가 기록도 함께 삭제됩니다.",()=>{','    const acts=');
}
function deletionButton(h,origin,id){
  const button={};let confirmed;Object.assign(h.c,{$:()=>button,psConfirm:(_text,fn)=>confirmed=fn,closePlayer(){},renderTeam(){},renderPlayers(){},toast(){},editingPlayer:id,pl:h.c.data.players.find(x=>x.id===id),del:button});
  vm.runInContext(deletionHandler(origin),h.c);button.onclick();return ()=>{assert.equal(typeof confirmed,'function');confirmed();};
}
for(const origin of ['profile','team row','player list'])test(origin+' roster deletion does not save an untouched candidate document, even when candidate writes would fail',async()=>{
  const h=fixture([p('a'),p('deleted')]),candidate={...p('private','Private candidate'),type:'target',memo:'Unchanged candidate original'},tkey=h.c.TKEY;
  h.c.data.players.push(copy(candidate));h.c.canSeeTargets=()=>true;h.local.set(tkey,raw({v:1,players:[candidate],scoutRegistry:{source:'retained'}}));
  const before=h.local.get(tkey),untouched=h.idb.get('sq:a'),write=h.c.scoutStore.set,piWrite=h.c.PSItems.writeReady,calls=[];
  h.c.scoutStore.set=(k,v)=>{assert.notEqual(k,tkey,'unrelated candidate write would fail its current verification');return write(k,v);};
  h.c.PSItems.writeReady=(players,options)=>{calls.push(copy({players,options}));return piWrite(players,options);};
  // The server-confirmed deletion target may not be in this tab's legacy index.
  h.local.set('ps_items_idx_v1:team-a',raw({a:h.c.hash(untouched)}));
  deletionButton(h,origin,'deleted')();await h.c.itemsWriteFlush();
  assert.deepEqual(h.main().players.map(x=>x.id),['a']);assert.ok(JSON.parse(h.local.get(PD)).deleted);
  assert.deepEqual(calls.map(x=>x.options.deletedIds),[['deleted']]);assert.deepEqual(calls[0].players.map(x=>x.id),[],'deletion patch sends no unrelated live player');
  assert.ok(JSON.parse(h.idb.get('sq:deleted'))._del);assert.equal(h.idb.get('sq:a'),untouched);assert.equal(h.c.itemsWriteBusy(),false);
  assert.equal(h.local.get(tkey),before);assert.equal(h.saves.some(x=>x.k===tkey),false);assert.deepEqual(copy(h.c.data.players.find(x=>x.id==='private')),candidate);
});
test('candidate list deletion still saves the changed candidate document and requests no roster deletion',async()=>{
  const h=fixture([p('a')]),candidate={...p('private'),type:'target'},calls=[],write=h.c.PSItems.writeReady;
  h.c.data.players.push(candidate);h.c.canSeeTargets=()=>true;h.c.scClient={state:{doc:{players:[candidate]}}};h.local.set(h.c.TKEY,raw({v:1,players:[candidate]}));h.c.PSItems.writeReady=(players,options)=>{calls.push(copy(options));return write(players,options);};
  deletionButton(h,'player list','private')();await h.c.itemsWriteFlush();
  assert.equal(h.saves.filter(x=>x.k===h.c.TKEY).length,1);assert.deepEqual(JSON.parse(h.local.get(h.c.TKEY)).players,[]);assert.deepEqual(calls,[],'candidate-only edits do not enqueue unchanged roster rows');assert.equal(JSON.parse(h.idb.get('sq:a'))._del,undefined);
});
test('candidate profile removal still uses candidate archiving without the roster save handler',async()=>{
  const h=fixture([p('a')]),candidate={...p('private'),type:'target'},archived=[];h.c.data.players.push(candidate);h.c.scArchiveCandidate=id=>archived.push(id);
  await h.c.itemsStaleAPI().load();
  deletionButton(h,'profile','private');assert.deepEqual(archived,['private']);assert.equal(h.saves.length,0);assert.equal(h.c.itemsWriteBusy(),false);
});
test('ordinary candidate editing still saves its candidate fields through the actual save function',async()=>{
  const h=fixture([p('a')]),candidate={...p('private'),type:'target',memo:'New candidate edit'};h.c.data.players.push(candidate);h.c.canSeeTargets=()=>true;
  assert.equal(h.c.save(),true);await h.c.itemsWriteFlush();assert.equal(h.saves.filter(x=>x.k===h.c.TKEY).length,1);assert.equal(JSON.parse(h.local.get(h.c.TKEY)).players[0].memo,'New candidate edit');
  assert.deepEqual(h.main().players.map(x=>x.id),['a']);assert.equal(h.idb.has('sq:private'),false);
});
test('stale explicit deletion holds only its player while unrelated changes complete real synchronization',async()=>{
  const h=fixture([p('a'),p('b')]),key='sq:b',before=h.idb.get(key),changed=raw({...p('b'),memo:'later edit'});h.c.plTombAdd('b');h.c.data.players=h.c.data.players.filter(x=>x.id!=='b');let race=true;
  h.hooks.idbWrite=k=>{if(k===key&&race){race=false;h.idb.set(key,changed);}};h.c.save({deletedIds:['b']});await h.c.itemsWriteFlush();assert.equal(h.c.itemsWriteBusy(),false);const review=h.c.itemsDeleteReviews()[0];assert.equal(review.expected,before);assert.equal(review.current,changed);
  h.c.data.players[0].memo='unrelated saved edit';h.c.save();for(let i=0;i<3;i++)await h.round();
  assert.equal(JSON.parse(h.server.get('sq:a').v).memo,'unrelated saved edit');assert.equal(h.idb.get(key),changed);assert.equal(h.server.get(key).v,before);assert.equal(h.c.itemsDeleteReviews().length,1);assert.equal(h.c.itemsWriteBusy(),false);
});
/* 2.944 — 운영 실측(10/5): 본문에는 있는데 선수 행(sq:)이 서버에도 기기에도 없던 선수. 불러오기·반영이 그 선수를
   «이미 저장된 기준»에 넣어 다음 save 가 행을 만들지 않았다. 이제 반영할 때 그런 선수를 찾아 한 번 저장한다. */
test('a named main-only player without any row gets its server row on the next open, once',async()=>{
  const h=fixture([p('a','Kept')]),orphan=p('orphan','Main only','B');
  const main=h.main();main.players.push(orphan);main._items={build:'2.942',n:2};h.local.set(MAIN,raw(main));h.server.set(MAIN,{workspace_id:'team-a',k:MAIN,v:raw(main),cupd:12});
  const m=h.c.meta();m.h[MAIN]=h.c.hash(raw(main));m.c[MAIN]=12;h.c.setMeta(m);
  h.c.data=JSON.parse(raw(main));h.c.rosterRemember(h.c.data.players);   /* 다시 열 때 load 가 하는 일 — 기준에 이미 들어간다 */
  assert.deepEqual(h.c.rosterChangedIds(h.c.data.players),[],'before the fix the orphan is never a change');
  h.c.rosterHealTried=Object.create(null);if(typeof h.c.setTimeout!=='function')h.c.setTimeout=setTimeout;
  vm.runInContext(fn(scout,'rosterHealRows'),h.c);
  assert.equal(await h.c.itemsApply('boot'),false,'nothing to project — the orphan is already visible');
  await new Promise(r=>setTimeout(r,5));
  await h.round();await h.round();
  assert.equal(h.server.has('sq:orphan'),true,'the missing row now exists on the server');assert.deepEqual(JSON.parse(h.server.get('sq:orphan').v),orphan);
  assert.equal(h.server.get('sq:a').v,raw(p('a','Kept')),'other rows untouched');assert.equal(h.c.holdList().length,0);
  const writes=h.saves.length;assert.equal(await h.c.itemsApply('sync'),false);await new Promise(r=>setTimeout(r,5));assert.equal(h.saves.length,writes,'no repeated heal save once the row exists');
});
/* 3.252 — 기기 묶음이 이미 그 선수의 행을 쓸 차례면 다시 저장하지 않는다(같은 선수의 묶음이 하나 더 생겨
   3.250 명단 확인과 겹쳤다 — 브라우저 roster-pending-quota 가 6번 중 2번 떨어졌다). */
test('a main-only player already queued in the native roster outbox is not healed again',async()=>{
  const h=fixture([p('a','Kept')]),orphan=p('orphan','Main only','B');
  const main=h.main();main.players.push(orphan);main._items={build:'2.942',n:2};h.local.set(MAIN,raw(main));h.server.set(MAIN,{workspace_id:'team-a',k:MAIN,v:raw(main),cupd:12});
  const m=h.c.meta();m.h[MAIN]=h.c.hash(raw(main));m.c[MAIN]=12;h.c.setMeta(m);
  h.c.data=JSON.parse(raw(main));h.c.rosterRemember(h.c.data.players);
  h.c.rosterOutbox().stage({players:h.c.data.players,basePlayers:[p('a','Kept')],changedIds:['orphan'],deletedIds:[]});
  const queued=h.c.rosterOutbox().read();assert.deepEqual(queued.rows.map(r=>r.id),['orphan']);
  h.c.rosterHealTried=Object.create(null);if(typeof h.c.setTimeout!=='function')h.c.setTimeout=setTimeout;
  vm.runInContext(fn(scout,'rosterHealRows'),h.c);
  const saves=h.saves.length;assert.equal(h.c.rosterHealRows(['orphan']),false,'nothing to heal — the outbox already owns this row');
  await h.c.itemsApply('boot');await new Promise(r=>setTimeout(r,5));
  assert.equal(h.saves.length,saves,'no second roster save for the queued player');
  assert.deepEqual(h.c.rosterOutbox().read().keys,queued.keys,'no second native batch for the same player');
  assert.equal(h.c.rosterHealTried.orphan,undefined,'the heal stays available once the outbox is done');
});
test('a main-only player with a remote row already present is not overwritten by the heal',async()=>{
  const h=fixture([p('a','Kept')]),orphan=p('orphan','Main only','B'),remote=p('orphan','Remote newer','A');
  const main=h.main();main.players.push(orphan);main._items={build:'2.942',n:2};h.local.set(MAIN,raw(main));
  h.server.set('sq:orphan',{workspace_id:'team-a',k:'sq:orphan',v:raw(remote),cupd:13});   /* 서버에는 있는데 이 기기는 아직 못 받음 */
  h.c.data=JSON.parse(raw(main));h.c.rosterRemember(h.c.data.players);h.c.rosterHealTried=Object.create(null);if(typeof h.c.setTimeout!=='function')h.c.setTimeout=setTimeout;
  vm.runInContext(fn(scout,'rosterHealRows'),h.c);
  await h.c.itemsApply('boot');await new Promise(r=>setTimeout(r,5));await h.round();await h.round();
  assert.equal(h.server.get('sq:orphan').v,raw(remote),'the newer remote row wins — the heal never blindly inserts');
});

test('a conflicting player with a pending patch cannot block a confirmed update to an independent player',async()=>{
  const h=fixture([p('a'),p('b')]),c=h.c;
  h.idb.set('sq:a',raw({...p('a'),memo:'local'}));
  h.server.set('sq:a',{workspace_id:'team-a',k:'sq:a',v:raw({...p('a'),memo:'other'}),cupd:11});
  await h.round();
  assert.ok(c.itemsReviewKeys()['sq:a']);
  const edit={...p('a'),memo:'pending'};
  await assert.rejects(c.itemsWriteReady([edit],{basePlayers:[p('a')],changedIds:['a']}),e=>e.psStage==='items_patch_unconfirmed');
  assert.equal(c.itemsWriteBusy(),true);
  assert.equal((await c.itemsReadAll()).pending,false);
  h.server.set('sq:b',{workspace_id:'team-a',k:'sq:b',v:raw({...p('b'),num:'32'}),cupd:12});
  await h.round();
  assert.equal(c.data.players.find(x=>x.id==='b').num,'32');
  assert.equal(JSON.parse(h.idb.get('sq:a')).memo,'local');
  assert.equal(JSON.parse(h.server.get('sq:a').v).memo,'other');
  assert.equal(c.itemsWriteBusy(),true);
});
