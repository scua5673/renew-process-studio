const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../studio/player-note-import.js');

function setup(){
  const base={id:'p1',name:'가상 선수',num:'77',status:'injury',profile:{career:'new',develop:''}};
  const notes=['strengths','develop'].map(field=>({id:base.id,name:base.name,field,value:'  '+field+'\nnext  '}));
  const rows={players:[base],confirmed:{'sq:p1':1},held:{},tombs:{}};
  const main={players:[structuredClone(base)]},deleted={},pending=[],durable=[],writes=[];
  const local={ps_cache_owner_v1:JSON.stringify({uid:'u',wid:'w'})};
  let current=true,editable=true,round=0;
  const w={
    localStorage:{getItem:k=>k==='scout_tool_v1'?JSON.stringify(main):k==='cs_player_del_v1'?JSON.stringify(deleted):local[k]??null},
    PSSync:{session:()=>({uid:'u'}),activeWsObj:()=>({id:'w',kind:'team'}),activeWs:()=>'w',dataUnlocked:()=>true,
      syncNow:async()=>{round++;return {};}},
    PSPerms:{canEdit:k=>k==='team'&&editable,role:()=>'staff'},
    PSTeamFiles:{importing:()=>false},
    PSItems:{active:()=>true,ready:()=>true,readAll:async()=>structuredClone(rows),
      writeReady:async(players,options)=>{writes.push({players,options});rows.players=players;}},
    PSRosterOutbox:{create:()=>({read:()=>({key:'outbox:',rows:pending})})},
    storage:{keys:async()=>durable}
  };
  const session=api.session(w,api.scope(w),()=>current);
  return {w,session,base,notes,rows,main,deleted,pending,durable,writes,local,round:()=>round,close:()=>current=false,revoke:()=>editable=false};
}

test('a single exact-base patch carries only chosen fields and retains the original row',async()=>{
  const x=setup(),{choices}=await x.session.preview(x.notes);
  assert.equal(x.writes.length,0);
  assert.equal(await x.session.save(choices),true);
  assert.deepEqual(x.writes,[{players:[{...x.base,profile:{career:'new',strengths:x.notes[0].value,develop:x.notes[1].value}}],
    options:{basePlayers:[x.base],changedIds:['p1'],exactBase:true}}]);
  assert.equal(x.base.profile.develop,'');
  assert.equal(x.round(),3);
});

test('mixed profile import fills only selected blanks and protects current team and device values',async()=>{
  const x=setup(),body={dob:'2002. 8. 1.',height:'179',weight:'70.5'};
  const fields=Object.entries(body).map(([field,value])=>({id:x.base.id,name:x.base.name,field,value}));
  x.base.profile.height='182';
  x.main.players[0].profile.weight='72';
  const {choices,occupied}=await x.session.preview([...x.notes,...fields]);
  assert.equal(occupied,2);
  assert.deepEqual(choices.map(c=>c.note.field),['strengths','develop','dob']);
  assert.equal(await x.session.save(choices.slice(1)),true);
  assert.equal(x.writes.length,1);
  assert.equal(x.writes[0].options.exactBase,true);
  assert.deepEqual(x.writes[0].players[0].profile,{...x.base.profile,dob:body.dob,develop:x.notes[1].value});
  assert.equal(x.main.players[0].profile.weight,'72');
});

test('measurements are rechecked before import and never replace later edits',async()=>{
  for(const mutate of [x=>x.base.profile.height='181',x=>x.main.players[0].profile.weight='72',x=>x.rows.held['sq:p1']=1]){
    const x=setup(),player={id:x.base.id,name:x.base.name};
    const {choices}=await x.session.preview([{...player,field:'height',value:'175'},{...player,field:'weight',value:'68'}]);
    assert.equal(choices.length,2);
    mutate(x);
    await assert.rejects(()=>x.session.save(choices));
    assert.equal(x.writes.length,0);
  }
  for(const [field,value] of [['height','17'],['weight','-64'],['dob','2001-02-29'],['phone','120']]){
    const x=setup();
    await assert.rejects(()=>x.session.preview([{...x.notes[0],field,value}]));
    assert.equal(x.writes.length,0);
  }
});

test('a blank team row cannot overwrite a draft in the roster document, or a held, deleted or mismatched player',async()=>{
  for(const change of [
    x=>x.main.players[0].profile.strengths='existing',x=>x.base.profile.strengths=' ',
    x=>x.rows.held['sq:p1']=1,x=>x.rows.tombs.p1=1,x=>x.deleted.p1=1,x=>x.rows.confirmed={},
    x=>x.base.grad=true,x=>x.base.type='target',x=>x.base.name='another',x=>x.main.players.push(x.base),
    x=>x.rows.players.push(x.base),x=>x.main.players=[]
  ]){
    const x=setup();change(x);
    const result=await x.session.preview([x.notes[0]]);
    assert.equal(result.choices.length,0,String(change));assert.equal(x.writes.length,0);
  }
});

test('a change after preview stops the import before any write',async()=>{
  for(const change of [
    x=>x.revoke(),x=>x.close(),x=>x.local.ps_ws_switch_epoch_v1='new',x=>x.local.cs_perms_v1='changed',
    x=>x.local.ps_cache_owner_v1='{}',x=>x.main.players[0].profile.develop='new',
    x=>x.base.profile.strengths='edited elsewhere',x=>x.base.num='28',x=>x.rows.held['sq:p1']=1,
    x=>x.deleted.p1=1,x=>x.rows.pending=true,x=>x.pending.push({id:'p1'}),x=>x.durable.push('outbox:unverified'),
    x=>x.w.PSSync.syncNow=async()=>({offline:1}),x=>x.w.PSSync.syncNow=async()=>({skip:1}),
    x=>x.w.storage.keys=async()=>{x.revoke();return [];},x=>x.w.PSItems.ready=()=>false
  ]){
    const x=setup(),{choices}=await x.session.preview(x.notes);change(x);
    await assert.rejects(()=>x.session.save(choices),String(change));
    assert.equal(x.writes.length,0,String(change));
  }
});

test('post-write uncertainty never replays the patch or reports success',async()=>{
  for(const failure of ['partial','offline','changed','unconfirmed','revoked','held']){
    const x=setup(),{choices}=await x.session.preview(x.notes);
    const write=x.w.PSItems.writeReady;
    x.w.PSItems.writeReady=async(...args)=>{
      await write(...args);
      if(failure==='partial')throw new Error('write interrupted');
      if(failure==='offline')x.w.PSSync.syncNow=async()=>({offline:1});
      if(failure==='changed')x.rows.players[0].profile.develop='other';
      if(failure==='unconfirmed')x.rows.confirmed={};
      if(failure==='held')x.rows.held['sq:p1']=1;
      if(failure==='revoked')x.revoke();
    };
    assert.equal(await x.session.save(choices),false,failure);
    assert.equal(x.writes.length,1);
  }
});

test('a delayed push acknowledgement confirms without another write',async()=>{
  const x=setup(),{choices}=await x.session.preview(x.notes);
  const read=x.w.PSItems.readAll;
  x.w.PSItems.readAll=async()=>{const r=await read();if(x.round()===3)r.confirmed={};return r;};
  assert.equal(await x.session.save(choices.slice(1)),true);
  assert.equal(x.writes.length,1);assert.equal(x.round(),4);
  assert.equal(x.writes[0].players[0].profile.strengths,undefined);
});

test('a new archive edit during a device preview cancels the write and incomplete inputs are omitted',async()=>{
  for(const changed of [true,false]){
    const x=setup(),entry={id:x.base.id,name:x.base.name,field:'height',value:'173'};
    x.w.PSItemsStale={releasedProfiles:async()=>[entry,{...entry,field:'weight',value:'7'}]};
    const notes=await x.session.archived();
    assert.deepEqual(notes,[{...entry,archived:true}]);
    const {choices}=await x.session.preview(notes);
    if(changed){
      entry.value='175';
      await assert.rejects(x.session.save(choices));
      assert.equal(x.writes.length,0);
    }else{
      assert.equal(await x.session.save(choices),true);
      assert.deepEqual(x.writes[0].players[0].profile,{...x.base.profile,height:'173'});
    }
  }
});
