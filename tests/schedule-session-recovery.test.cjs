'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Recovery=require('../studio/schedule-recovery.js');
const key='process_coach_v1',notesKey='ps_merge_note_v1';
const raw=JSON.stringify;
const slot='A.[]:한글/1',path='w-3.1.trainings[slot:'+encodeURIComponent(slot)+'].note';
const a={slot,note:'other',time:'19:30',grp:['A']},b={slot:'B',note:'untouched',time:'16:00',grp:['B']};
const doc=(rows=[b,a])=>raw({anchorMonday:'2026-12-14',weeks:{0:[{}, {trainings:rows}]}});
const ymd='2026-12-15',note={ymd,path,expected:raw(a.note),mine:raw('mine')};
const conflict={mine:'mine',theirs:a.note,path,winner:'s'};
const rows=text=>JSON.parse(text).weeks[0][1].trainings;

test('restore follows date and stable slot across week and time reordering, touching only the chosen field',()=>{
  const source=doc(),out=Recovery.restore(source,note);
  assert.deepEqual(rows(out),[b,{...a,note:'mine'}]);
  assert.equal(source,doc());
});
test('restore never recreates a removed session or applies an older note over a later edit',()=>{
  for(const sessions of [[],[b],[b,b,a],[a,a],[b,{...a,note:'even newer'}],[{...a,slot:null}],[{...a,note:undefined}]]){
    assert.equal(Recovery.restore(doc(sessions),note),null);
  }
});
test('positional, malformed and ambiguous paths are not recovery authority',()=>{
  for(const suffix of ['trainings[0].note','trainings[slot:%ZZ].note','trainings[slot:B]','trainings[slot:B].slot',
    'trainings[slot:B].__proto__.note','trainings[slot:B].constructor','trainings[slot:B]oops.note','trainings']){
    assert.equal(Recovery.restore(doc(),{...note,path:'w0.1.'+suffix,expected:raw('untouched')}),null);
  }
  assert.equal(Recovery.restore(doc(),{...note,ymd:'2026-02-31'}),null);
});
test('a missing value and null remain distinct during explicit restoration',()=>{
  const original=doc([b,{...a,note:undefined}]);
  const back=Recovery.restore(original,{...note,expected:undefined,absent:true,mine:'null'});
  assert.equal(rows(back)[1].note,null);
  assert.equal(Recovery.restore(back,{...note,expected:undefined,absent:true}),null);
  assert.equal(Object.hasOwn(rows(Recovery.restore(back,{...note,expected:'null',remove:true}))[1],'note'),false);
});
function fixture(){
  let current={uid:'coach',wid:'team-a',seal:'one'},source=doc(),allowed=true,syncs=0,writes=0;
  const original={id:'unscoped',path:'w0.1.trainings[0].note',at:Date.now()},store=new Map([[notesKey,raw([original])]]),errors=[];
  const d={notesKey,key,storage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},context:()=>({...current}),
    writable:c=>allowed&&raw(current)===raw(c),read:async()=>source,
    commit:async(before,next,guard)=>{if(!guard()||source!==before)return false;source=next;writes++;return true;},
    notify(){},report:e=>errors.push(e),sync(){syncs++;}};
  const api=Recovery.create(d);
  const add=()=>api.add(key,ymd,[conflict],'synthetic');
  add();
  return {api,d,store,original,add,errors,initial:api.list()[0],move:fields=>current={...current,...fields},deny:()=>{allowed=false;},
    get source(){return source;},get writes(){return writes;},get syncs(){return syncs;}};
}
test('notes are scoped to team and account, preserving pre-upgrade and other-team originals',async()=>{
  const h=fixture(),id=h.initial.id;
  h.move({wid:'team-b'});assert.deepEqual(h.api.list(),[]);h.add();h.api.dismiss(id);
  assert.equal(await h.api.revert(id),false);
  h.move({wid:'team-a',uid:'other'});assert.deepEqual(h.api.list(),[]);assert.equal(await h.api.revert(id),false);
  h.move({uid:'coach'});assert.equal(await h.api.revert(id),true);
  assert.equal(h.writes,1);assert.equal(h.syncs,1);assert.deepEqual(h.api.list(),[]);
  assert.deepEqual(rows(h.source),[b,{...a,note:'mine'}]);
  assert.deepEqual(JSON.parse(h.store.get(notesKey))[0],h.original);
  h.move({wid:'team-b'});assert.equal(h.api.list().length,1);
  assert.equal(await h.api.revert('unscoped'),false);
});
test('a retry keeps a single recovery note, and no notes are silently dropped to fit the device limit',()=>{
  const h=fixture();
  h.add();assert.equal(h.api.list().length,1);
  const more=Array.from({length:7},(_,i)=>({...conflict,path:'w-3.1.custom'+i}));
  h.api.add(key,ymd,more,'synthetic');
  assert.equal(h.api.list().length,8);
  const before=h.store.get(notesKey);
  assert.throws(()=>h.api.add(key,ymd,[{...conflict,path:'w-3.1.other'}],'synthetic'),/schedule_notes_full/);
  assert.equal(h.store.get(notesKey),before);
});
test('unrecoverable batches go to review before any partial notes are published',()=>{
  const h=fixture(),before=h.store.get(notesKey);
  for(const extra of [{mine:'a'.repeat(60001)},{path:'w-3.1.trainings[0].note'},{ymd:'2026-12-17'}]){
    assert.throws(()=>h.api.add(key,ymd,[{...conflict,mine:'other'},{...conflict,...extra}],'synthetic',doc()),/schedule_note_unrecoverable/);
    assert.equal(h.store.get(notesKey),before);
  }
});
for(const failure of ['workspace','permission','denied','cas','quota','readback'])test('failed restore retains its recovery note: '+failure,async()=>{
  const h=fixture(),before=h.store.get(notesKey),commit=h.d.commit;
  if(failure==='denied')h.deny();
  h.d.commit=async(...args)=>{
    if(failure==='cas')return false;
    if(failure==='quota')throw Error('quota');
    if(failure==='workspace')h.move({seal:'two'});
    if(failure==='permission')h.deny();
    if(failure==='readback')return true;
    return commit(...args);
  };
  assert.equal(await h.api.revert(h.initial.id),false);
  assert.equal(h.store.get(notesKey),before);assert.equal(h.writes,0);assert.equal(h.syncs,0);assert.equal(h.source,doc());
});
