'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const plan=require('../studio/backup-plan.js'),status=require('../studio/autosave-status.js');
const work='cs_editor_work_v1',session='training_session_cur_v1',team='cs_team_v1',prefix='ps_private_board_draft_v1:u';
const json=JSON.stringify,base=data=>({type:'process-studio-backup',version:2,workspaceId:'A',ownerUid:'u',data});
test('only newer drafts linked to an existing training can augment the active map, with both sources retained',()=>{
  const active={a:{ts:11,trainings:[1]}},old={a:{ts:15,trainings:[2]},b:{ts:9,trainings:[3]},c:{ts:4,trainings:[4]},d:{ts:9,trainings:[5]}};
  const data={[work]:json(active),cs_drill_lib_v1:json(['a','b','c'].map(libId=>({type:'train',libId,savedAt:5}))),[session]:json({date:'2027-01-01',drills:[]})};
  const copies={[work]:json(old),[session]:json({date:'2026-12-31',drills:[1]})},info=[{localRaw:'local',remoteRaw:'remote'}];
  const p=plan.pack(base(data),copies,[],info);
  assert.deepEqual(JSON.parse(p.data[work]),{a:active.a,b:old.b});
  assert.equal(data[work],json(active));assert.equal(p.recovery.originals[work],json(active));
  assert.equal(p.data[session],data[session]);assert.deepEqual(p.recovery.localCopies,copies);assert.deepEqual(p.recovery.archives,info);
});
test('only a missing optional print logo can be set aside without losing the original reference',()=>{
  const source={[team]:json({name:'team',logo:'psimg:psimg_old'})},p=plan.pack(base(source),{},['psimg_old'],[]);
  assert.equal(p.type,'process-studio-backup');assert.deepEqual(JSON.parse(p.data[team]),{name:'team'});
  assert.equal(p.recovery.originals[team],source[team]);assert.deepEqual(p.recovery.missingImages,['psimg_old']);
  const mixed=base({...source,cs_notes_v1:source[team]});
  assert.equal(plan.pack(mixed,{},['psimg_old'],[]).type,'process-studio-preservation');
  assert.equal(plan.pack(base(source),{[team]:'{}'},[],[]).type,'process-studio-preservation');
  assert.equal(plan.pack(base({[session]:'{}'}),{[session]:'bad'},[],[]).type,'process-studio-preservation');
  assert.throws(()=>plan.pack(base(source),{},[],null));
});
test('private and vault snapshots stay separate from automatic restore and cannot cross teams',()=>{
  const key=prefix+':vault-unsaved:A:1',ctx={uid:'u',wid:'A',personal:'P'};
  const data={[key]:json({v:1,uid:'u',wid:'A',raw:'{}'})};
  assert.ok(plan.scopedDraft(key,ctx));assert.ok(plan.scopedDraft(prefix+':rescue:P:1',ctx));
  assert.ok(!plan.scopedDraft(prefix+':rescue:other:1',ctx));
  assert.ok(!plan.scopedDraft(key,{...ctx,wid:'B'}));assert.ok(!plan.scopedDraft(key,{...ctx,uid:'other'}));
  plan.validateBoards(ctx,data,{});assert.throws(()=>plan.validateBoards({...ctx,wid:'B'},data,{}));
  const p=plan.pack(base(data),{},[],[]);assert.equal(p.data[key],undefined);assert.equal(p.recovery.boards[key],data[key]);
});
test('seen history does not mask newer history or local, pending and held writes',()=>{
  const s={kind:'ok',at:1,archivedCount:3,archiveRevision:'abc'};
  const w={localStorage:{getItem:()=>'{"u|A|abc":3}'},PSSync:{session:()=>({uid:'u'}),activeWs:()=>'A'}};
  const read=state=>status.view(plan.current(w,state));
  assert.equal(read(s).kind,'ok');assert.equal(read({...s,archiveRevision:'xyz'}).kind,'held');
  assert.equal(read({...s,review:1}).kind,'held');assert.equal(read({...s,n:1}).kind,'pending');
  assert.equal(status.combine(read(s),{saved:true,localOnly:true}).complete,false);
  assert.equal(status.combine(read(s),{failed:true}).kind,'bad');
  w.PSSync.activeWs=()=>'B';assert.equal(read(s).kind,'held');
});
