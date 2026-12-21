'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Emblem = require('../studio/team-emblem.js');
const blue = 'data:image/png;base64,Ymx1ZQ==';
const red = 'data:image/png;base64,cmVk';
const key = 'scout_tool_v1';

function device(uid = 'coach', local = 'local-a') {
  const values = new Map(), writes = [], listeners = {};
  const state = {unlocked:true, edit:true, ws:{id:'one', kind:'team', name:'First'}};
  const put = (k, item) => values.set(k, JSON.stringify(item));
  put('ps_sync_session', {uid});
  put('ps_cache_owner_v1', {uid, wid:'one'});
  values.set('ps_active_ws','one');
  put(key, {meta:{emblem:blue}});
  values.set('cs_emblem',local);
  const localStorage = {
    getItem:k => values.get(k) ?? null,
    setItem(k,v) { writes.push(k); values.set(k,v); }
  };
  const w = {
    localStorage,
    addEventListener(k, fn) { listeners[k] = fn; },
    PSSync:{activeWsObj:()=>state.ws, dataUnlocked:()=>state.unlocked, syncNow:async()=>({}), state:()=>({kind:'ok'})},
    PSPerms:{canEdit:k => k === 'team' && state.edit},
    setTimeout
  };
  w.parent = w;
  return {w, state, listeners, values, writes, put};
}

test('two members see one team image despite different local logos, including read-only members', () => {
  const a = device('owner'), b = device('staff','local-b');
  b.state.edit = false;
  for (const d of [a,b]) {
    const brand = Emblem.read(d.w);
    assert.equal(brand.emblem, blue);
    assert.equal(brand.position, 'center');
    assert.equal(brand.edit, d.state.edit);
    d.put(key, {meta:{}});
    assert.equal(Emblem.read(d.w).emblem, '');
    d.state.ws.kind = 'personal';
    assert.equal(Emblem.read(d.w).emblem, d === a ? 'local-a' : 'local-b');
    assert.deepEqual(d.writes, []);
  }
});

test('switch guard, stale owner, locked state and missing images cannot reveal a prior image', () => {
  for (const change of [
    d => d.put('ps_ws_switch_guard_v1',{token:'x',at:Date.now()}),
    d => d.put('ps_cache_owner_v1',{wid:'one',uid:'someone-else'}),
    d => d.values.set('ps_active_ws','two'),
    d => { d.state.unlocked = false; },
    d => d.values.delete('ps_sync_session'),
    d => d.values.delete(key),
    d => d.put(key,{meta:{emblemRef:'unhydrated'}}),
    d => d.put(key,{meta:{emblem:'https://example.invalid/tracker.png'}})
  ]) {
    const d = device();
    change(d);
    assert.equal(Emblem.read(d.w).emblem,'');
    assert.deepEqual(d.writes,[]);
  }
});

test('server pull in the shell repaints once without a storage event, remote clear and logout are immediate', () => {
  const {w, listeners, put, state} = device(), seen = [];
  let tick;
  w.setTimeout = fn => { tick = fn; return 1; };
  Emblem.watch(w, brand => seen.push(brand.emblem));
  put(key, {meta:{emblem:red}});
  listeners['ps-sync-state']();
  listeners['ps-sync-state']();
  tick();
  listeners['ps-sync-state']();
  tick();
  assert.deepEqual(seen,[blue,red]);
  put(key, {meta:{}});
  listeners.storage({key});
  put(key, {meta:{emblem:blue}});
  listeners.storage({key});
  state.unlocked = false;
  listeners['ps-auth-state']();
  assert.deepEqual(seen,[blue,red,'',blue,'']);
});

test('team board opens the shared editor, keeps position local, and rejects an unfinished personal upload after a switch', () => {
  const {w, state, put, listeners, writes, values} = device(), drawn = [];
  const thumb = {removeAttribute(){delete this.src;}}, button = {}, file = {click(){}, files:[{}]};
  const off = {dataset:{ep:'off'}, classList:{toggle(){}}};
  const row = {querySelector:q=>({'img':thumb,'.pe-btn':button,input:file}[q]),querySelectorAll:()=>[off]};
  const event = {stopPropagation(){}};
  let opened = 0, reader;
  w.parent = {...w, psOpenTeamEmblem(){opened++;}};
  w.document = {createElement:()=>row};
  w.FileReader = class {readAsDataURL(){reader=this;}};
  Emblem.board(w, (url,pos)=>drawn.push([url,pos]));
  assert.equal(thumb.src,blue);
  button.onclick(event);
  assert.equal(opened,1);
  off.onclick(event);
  assert.deepEqual(drawn.at(-1),[blue,'off']);
  put(key, {meta:{}});
  listeners.storage({key});
  assert.equal(thumb.hidden,true);
  assert.equal(thumb.src,undefined);
  state.ws.kind = 'personal';
  listeners.storage({key:'ps_ws_list'});
  button.onclick(event);
  file.onchange();
  state.ws.kind = 'team';
  state.edit = false;
  listeners.storage({key:'ps_ws_list'});
  reader.result = red;
  reader.onload();
  assert.equal(values.get('cs_emblem'),'local-a');
  assert.equal(button.disabled,true);
  assert.deepEqual(writes,['cs_emblem_pos']);
});

test('team picker binds edits to the displayed image and owner before decoding starts', () => {
  const buttons = {tepFile:{files:[{}], click(){}},tepUpload:{},tepClear:{}};
  const calls = [];
  let owner = 'a', shown = blue, finish;
  const w = {document:{getElementById:id => buttons[id]},FileReader:class {readAsDataURL(){this.onload();}}};
  Emblem.wireUpload(w,()=>owner,()=>shown,(_url,_size,callback)=>{finish=callback;},(...args)=>calls.push(args));
  buttons.tepUpload.onclick(); buttons.tepFile.onchange();
  owner='b'; finish(red);
  assert.equal(calls.length,0);
  buttons.tepUpload.onclick(); buttons.tepFile.onchange();
  shown=red; finish(red);
  assert.deepEqual(calls,[['emblem',red,'b',blue]]);
  buttons.tepUpload.onclick(); buttons.tepFile.onchange();
  buttons.tepClear.onclick(); finish(blue);
  assert.deepEqual(calls.at(-1),['emblem','','b',red]);
  assert.equal(calls.length,2);
});

function library() {
  const d = device(), calls = [];
  let saved = JSON.stringify({id:'lib',name:'Saved',emblem:red,players:[{name:'private'}]});
  const frame = {
    scoutBootPending:false, teamSaveOwner:()=> 'owner',
    PSStorage:{async sharedReady(){}, async sharedVerified(k,raw){assert.equal(k,key);assert.equal(raw,d.values.get(key));}},
    teamBrandSave(...args) { calls.push(args); d.put(key,{meta:{emblem:args[1]}}); return true; }
  };
  d.w.confirm = message => { assert.match(message,/Saved.*First/);return true; };
  d.w.parent = {...d.w, psTeamBrandEditor:()=>({contentWindow:frame})};
  return {...d, frame, calls, changeSaved:()=>{saved='null';}, share:()=>Emblem.share(d.w,()=>saved)};
}

test('saved team registration sends only the emblem after explicit confirmation', async () => {
  const d = library();
  assert.match(await d.share(), /저장/);
  assert.deepEqual(d.calls,[['emblem',red,'owner',blue]]);
  assert.equal(d.values.get('cs_emblem'),'local-a');
  const cancel = library();
  cancel.w.confirm=()=>false;
  assert.equal(await cancel.share(),'');
  assert.deepEqual(cancel.calls,[]);
});

test('changes to source, team, editor rights, or existing image cancel library sharing', async () => {
  for (const race of [
    d => d.changeSaved(),
    d => d.values.set('ps_ws_switch_epoch_v1','next'),
    d => { d.state.edit=false; },
    d => d.put(key,{meta:{emblem:red}}),
    d => d.put(key,{meta:{emblemRef:'pending'}})
  ]) {
    const d=library();
    d.frame.PSStorage.sharedReady = async()=>race(d);
    await assert.rejects(d.share());
    assert.deepEqual(d.calls,[]);
  }
  const d=library();
  d.state.edit=false;
  await assert.rejects(d.share());
  assert.deepEqual(d.calls,[]);
});

test('library publication waits for team sync and distinguishes a device save from confirmed sharing', async () => {
  const before=library();
  before.w.PSSync.syncNow=async()=>({deferred:[key]});
  await assert.rejects(before.share(), /동기화/);
  assert.equal(before.calls.length,0);
  const after=library();
  after.w.PSSync.syncNow=async reason=>({offline:reason==='team-emblem-save'});
  await assert.rejects(after.share(), /기기에 저장/);
  assert.equal(after.calls.length,1);
});

test('unrelated queue entries do not block publishing, but pending, held or skipped team documents do', async () => {
  for(const kind of ['pending','ask']){
    const d=library(), sync=d.w.PSSync;
    sync.state=()=>({kind});
    sync.diag=async()=>({current:()=>true,pending:[{key:'process_coach_v1'}]});
    sync.hold={list:()=>[{k:'process_coach_v1'}]};
    await d.share();
    assert.equal(d.calls.length,1);
  }
  for(const error of ['pending','hold','skipped','held','deferred','stale']){
    const d=library(), sync=d.w.PSSync;
    sync.state=()=>({kind:'ask'});
    sync.diag=async()=>({current:()=>error!=='stale',pending:error==='pending'?[{key}]:[]});
    sync.hold={list:()=>error==='hold'?[{k:key}]:[]};
    sync.syncNow=async()=>({[error]:[key]});
    await assert.rejects(d.share(), /동기화/);
    assert.equal(d.calls.length,0);
  }
});
