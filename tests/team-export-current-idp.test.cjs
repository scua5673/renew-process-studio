'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../studio/team-files.js'), 'utf8');
const k = 'cs_idp_v1_00000000-0000-0000-0000-000000000001';
function fixture() {
  const files = [], reads = [], cache = new Map([[k, '{"v":1,"log":{"new":true}}'],['cs_idp_v1_local','draft']]);
  const scope = {id:'one', user:'owner', can:true};
  const app = {
    Blob, setTimeout: fn => fn(),
    localStorage: {get length(){return cache.size;}, key:i=>[...cache.keys()][i],getItem:key=>cache.get(key)??null},
    storage: {get:async key=>{reads.push(key);return {value:key===k?'{"v":1,"log":{}}':'{"current":true}'};}},
    PSSync:{dataUnlocked:()=>true,session:()=>({uid:scope.user}),activeWsObj:()=>({id:scope.id,kind:'team'}),
      idpLink:{can:()=>scope.can},teamKeys:()=>['process_coach_v1']},
    URL: {createObjectURL:b=>{files.push(b);return 'blob:test';},revokeObjectURL(){}},
    document: {createElement:()=>({click(){},remove(){}}),body:{appendChild(){}}}
  };
  app.window = app;
  vm.runInNewContext(source,app);
  return {app,files,reads,cache,scope,exportAll:app.PSTeamFiles.exportAll};
}
test('팀 내보내기는 오래된 IDB의 IDP를 읽거나 다시 심지 않고 동기화가 사용한 원문을 담는다',async()=>{
  const f=fixture();
  for(let i=0;i<2;i++){
    await f.exportAll();
    const stored=JSON.parse(await f.files[i].text());
    assert.equal(stored.keys[k],f.cache.get(k));
    assert.equal(stored.keys.process_coach_v1,'{"current":true}');
    assert.equal(stored.keys.cs_idp_v1_local,undefined);
    assert.ok(!f.reads.includes(k));
    f.cache.set(k,'{"v":1,"log":{"new":true,"next":true}}');
  }
});
for(const [field,value] of [['id','two'],['user','another'],['can',false]])test('팀 내보내기 중 '+field+' 변경 시 파일 생성을 중단한다',async()=>{
  const f=fixture(), pending=f.exportAll();
  f.scope[field]=value;
  await assert.rejects(pending);
  assert.equal(f.files.length,0);
});
for(const part of ['key','getItem','storage'])test('팀 자료 읽기 실패 시 불완전한 파일을 내보내지 않는다 '+part,async()=>{
  const f=fixture(),unavailable=()=>{throw Error('read failed');};
  if(part==='storage')f.app.storage.get=unavailable;
  else f.app.localStorage[part]=unavailable;
  await assert.rejects(f.exportAll(),/read failed/);
  assert.equal(f.files.length,0);
});

test('새 공지와 삭제 이력을 이전 IDB 사본과 구분하고 공유 저장 완료 뒤에 읽는다',async()=>{
  const f=fixture(),keys=['cs_match_del_v1','cs_team_notice_v1','cs_player_del_v1'];
  f.app.PSStorageKeys=require('../studio/storage-keys.js');
  f.app.PSSync.teamKeys=()=>keys.concat('process_coach_v1');
  f.app.storage.peek=async key=>({value:key==='process_coach_v1'?'current-idb':'old-idb'});
  for(const n of [1,2]){
    f.app.PSStorage={sharedReady:async()=>{for(const key of keys)f.cache.set(key,String(n));}};
    await f.exportAll();
    const saved=JSON.parse(await f.files[n-1].text());
    for(const key of keys)assert.equal(saved.keys[key],String(n));
    assert.equal(saved.keys.process_coach_v1,'current-idb');
    assert.deepEqual(f.reads,[]);
  }
});
