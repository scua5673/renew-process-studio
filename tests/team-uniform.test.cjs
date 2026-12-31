'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Kit = require('../studio/team-uniform.js');
const key='scout_tool_v1';
const pair=Kit.pair({main:'#012345',pat:'chev',sleeve:'#aa4400',collar:'v'},{main:'#abc123',shorts:'#445566'});

test('only validated kit styles cross from saved teams and boards',()=>{
  const v=Kit.library(JSON.stringify({players:[{id:'personal'}],kit:{main:'#dd7700',gkMain:'#0099aa',pattern:'check',text:'#220011',gkPattern:'url(x)',secret:1}}));
  assert.equal(v.field.pat,'check');
  assert.equal(v.field.txt,'#220011');
  assert.equal(v.gk.main,'#0099aa');
  assert.equal(v.gk.pat,'solid');
  assert.doesNotMatch(JSON.stringify(v),/personal|secret|url/);
  const filtered=Kit.pair({main:'red',collar:'other',trim:'#abc',socks:'url(x)',drawings:[1]},{txt:'red',stroke:'blue',pat:[]});
  assert.deepEqual(filtered,Kit.pair());
  assert.equal(Kit.unpack({}),null);
  assert.equal(Kit.unpack({main:'#cc2222',uniformV1:pair}).field.main,'#cc2222');
  assert.equal(Kit.unpack({gk:'#998811'}).gk.main,'#998811');
});

test('both roles apply to just the selected team, including reset of stale extras',()=>{
  const state={teamColors:{blue:'#333333'},teamKit:{blue:{trim:'#000000'},red:{trim:'#eeeeee'}},players:[1],ball:{x:2},drawings:[1]};
  Kit.apply(state,'red',pair);
  assert.equal(state.teamColors.red,'#012345');
  assert.equal(state.gkColors.red,'#abc123');
  assert.equal(state.teamPattern.red,'chev');
  assert.equal(state.teamColors.blue,'#333333');
  assert.deepEqual(state.teamKit,{blue:{trim:'#000000'},red:{sleeve:'#aa4400',collar:'v'},'gk:red':{shorts:'#445566'}});
  Kit.apply(state,'red',Kit.pair());
  assert.deepEqual(state.teamKit,{blue:{trim:'#000000'}});
  assert.deepEqual([state.players,state.ball,state.drawings],[[1],{x:2},[1]]);
});

function app(){
  const meta={headline:'team name',kit:{main:'#abcdef',other:'preserved'}};
  const scope={mode:'team',name:'Example',seal:'coach-one',edit:true};
  const result={writes:[],scope,meta,selection:{...pair,side:'blue',private:'never share'}};
  const frame={PSStorage:{async sharedReady(){},async sharedVerified(){}},teamSaveOwner:()=>scope.seal,
    teamBrandSave(field,value,owner,before){
      assert.equal(owner,scope.seal);
      assert.equal(JSON.stringify(meta.kit),before);
      result.writes.push(field);meta[field]=value;return true;
    }};
  result.w={localStorage:{getItem:k=>k===key?JSON.stringify({meta,players:[]}):null},
    PSTeamEmblem:{read:()=>scope,editor:async()=>frame,async synchronize(){if(result.mutate)result.mutate();}},
    parent:{psTeamBrandEditor:()=>frame},confirm:()=>true};
  result.publish=()=>Kit.share(result.w,()=>result.selection);
  return result;
}
test('sharing publishes only the kit onto the latest roster metadata',async()=>{
  const a=app();
  await a.publish();
  assert.deepEqual(a.writes,['kit']);
  assert.ok(a.meta.kit.homeUniformAt);
  assert.deepEqual(a.meta.kit,{homeUniformAt:a.meta.kit.homeUniformAt,main:pair.field.main,gk:pair.gk.main,other:'preserved',uniformV1:pair});
  assert.equal(a.meta.headline,'team name');
  assert.deepEqual(Kit.read(a.w).value,pair);
});
test('personal space, permission loss, workspace switch, stale selection or a competing kit prevent publish',async()=>{
  for(const change of [a=>a.scope.edit=false,a=>a.scope.seal='two',a=>a.meta.kit.main='#abcdef'.toUpperCase(),a=>a.selection={...pair,side:'red'}]){
    const a=app();a.mutate=()=>change(a);
    await assert.rejects(a.publish());
    assert.deepEqual(a.writes,[]);
  }
  const a=app();
  a.w.confirm=()=>false;
  assert.equal(await a.publish(),'');
  a.scope.mode='personal';
  assert.equal(Kit.read(a.w),null);
  await assert.rejects(a.publish());
  assert.deepEqual(a.writes,[]);
});

test('uniform preference is per account, team and side and respects later saved custom colours',()=>{
  const {w,scope}=app(), settings=new Map();
  let uid='user1', id='team1';
  w.PSTeams={KEYS:['blue','red']};
  w.parent.PSSync={session:()=>({uid}),activeWsObj:()=>({id,kind:scope.mode})};
  const get=w.localStorage.getItem;
  w.localStorage={getItem:k=>settings.get(k)||get(k),setItem:(k,v)=>settings.set(k,v),removeItem:k=>settings.delete(k)};
  assert.equal(Kit.remember(w,'red',5,true),true);
  assert.equal([...settings.values()][0],'{"red":5}');
  const state={teamColors:{red:'#000000',blue:'#112233'}};
  Kit.restore(w,state,6);assert.equal(state.teamColors.red,'#000000');
  uid='user2';Kit.restore(w,state,5);assert.equal(state.teamColors.red,'#000000');
  uid='user1';id='team2';Kit.restore(w,state,5);assert.equal(state.teamColors.red,'#000000');
  id='team1';scope.mode='personal';Kit.restore(w,state,5);assert.equal(state.teamColors.red,'#000000');
  scope.mode='team';Kit.restore(w,state,5);assert.deepEqual(state.teamColors,{red:'#abcdef',blue:'#112233'});
  assert.equal(Kit.remember(w,'red',null,false),true);
  assert.equal(settings.size,0);
});
test('late team data fills an empty kit once, without depending on the editor or replacing a manual change',()=>{
  const {w,meta}=app(),state={},saved=meta.kit;
  delete w.parent.psTeamBrandEditor;
  delete meta.kit;
  const host=new EventTarget(),child=new EventTarget(),get=w.localStorage.getItem;
  w.localStorage.getItem=k=>k==='ps_board_team_kit_v1:user:team'?'{"red":null,"blue":null}':get(k);
  w.parent=host;w.PSTeams={KEYS:['red','blue']};
  w.addEventListener=child.addEventListener.bind(child);
  w.removeEventListener=child.removeEventListener.bind(child);
  let id='team';
  host.PSSync={session:()=>({uid:'user'}),activeWsObj:()=>({id,kind:'team'})};
  let attempts=0;
  const fill=()=>{attempts++;return Kit.restore(w,state,null,true);};
  Kit.finishBoot(w,fill);
  assert.deepEqual(state,{});
  state.teamColors={blue:'#102030'};
  meta.kit=saved;
  host.dispatchEvent(new Event('ps-sync-state'));
  assert.deepEqual(state.teamColors,{blue:'#102030',red:'#abcdef'});
  assert.equal(Kit.read(w),null);
  host.dispatchEvent(new Event('ps-sync-state'));
  assert.equal(attempts,2);
  delete meta.kit;
  Kit.finishBoot(w,fill);
  id='other';host.dispatchEvent(new Event('ps-sync-state'));
  id='team';meta.kit=saved;host.dispatchEvent(new Event('ps-sync-state'));
  assert.equal(attempts,3);
});

test('away can be shared first and survives publishing legacy home colours',async()=>{
  const a=app();
  delete a.meta.kit;
  const away=Kit.pair({main:'#efefef'},{main:'#009988'});
  // Production compares the previous kit against the serialized null value.
  a.meta.kit=null;
  await Kit.share(a.w,()=>away,null,'away');
  assert.equal(Kit.read(a.w).value,null);
  await a.publish();
  assert.deepEqual(Kit.read(a.w).away,away);
  assert.deepEqual(Kit.read(a.w).value,pair);
});

test('team library reads the selected saved design',()=>{
  const saved=JSON.stringify({kit:{main:'#112233'},awayKit:{main:'#ffffff',gkMain:'#008877'}});
  assert.equal(Kit.library(saved).field.main,'#112233');
  assert.equal(Kit.library(saved,'away').field.main,'#ffffff');
  assert.equal(Kit.library(saved,'away').gk.main,'#008877');
});
