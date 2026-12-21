'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const reader=require('../studio/player-note-file.js');
const journal=require('../studio/autosave-journal.js');
const {artifact}=require('../studio/autosave-recovery.js');
const ctx={uid:'staff-1',wid:'team-1'},owner={...ctx,epoch:2,seal:'device-a'};
const player={id:'p1',name:'가상 선수',type:'ours',num:'14',profile:{
  strengths:'  첫 줄\n둘째 줄 <b>문자</b>  ',develop:'양발 사용',phone:'private',photo:'psimg:psimg_1'
}};
const roster=players=>({attrs:[],positions:[],players,meta:{}});
const two=['strengths','develop'].map(field=>({id:player.id,name:player.name,field,value:player.profile[field]}));
const backup=(players=[player])=>({
  type:'process-studio-backup',version:2,workspaceId:ctx.wid,ownerUid:ctx.uid,date:new Date().toISOString(),
  data:{scout_tool_v1:JSON.stringify(roster(players)),cs_notes_v1:'private'}
});
const read=(file,files)=>reader.read(file,ctx,files,journal);
async function rejected(file,files){
  await assert.rejects(read(file,files),e=>e.noteMessage===e.message&&/[가-힣]/.test(e.noteMessage)&&!e.message.includes('private'));
}

// Use the current exporter and downloaded JSON, including the image checksum.
async function exportsFromApp(){
  const downloads=[],source={scout_tool_v1:JSON.stringify(roster([player])),psimg_1:'data:image/png;base64,AA=='};
  const app={crypto,TextEncoder,Blob,navigator:{},__psTeamSection:()=> 'players',
    PSSync:{session:()=>({uid:'exporter'}),activeWsObj:()=>({id:ctx.wid,kind:'team',name:'가상 팀'}),
      dataUnlocked:()=>true,idpLink:{can:()=>true},teamKeys:()=>['scout_tool_v1']},
    storage:{get:async k=>({value:source[k]})},
    URL:{createObjectURL:blob=>{downloads.push(blob);return 'blob:fixture';},revokeObjectURL(){}},
    document:{getElementById(){},createElement:()=>({click(){},remove(){}}),body:{appendChild(){}}},
    localStorage:{setItem(){},length:0},setTimeout:fn=>fn()};
  app.window=app;
  vm.runInNewContext(fs.readFileSync(require.resolve('../studio/team-files.js'),'utf8'),app);
  const files=app.PSTeamFiles;
  await files.exportCurrent();
  await files.exportAll();
  const [section,team]=await Promise.all(downloads.filter(b=>b.type==='application/json').map(async b=>JSON.parse(await b.text())));
  return {section,team,files};
}

test('실제 선수 메뉴 파일과 팀 전체 JSON을 같은 팀의 다른 코치가 읽어 두 글만 가져온다',async()=>{
  const {section,team,files}=await exportsFromApp();
  for(const file of [team,section]){
    const original=JSON.stringify(file);
    assert.deepEqual(await read(file,files),two);
    assert.equal(JSON.stringify(file),original);
    await rejected({...file,workspace:{...file.workspace,id:'team-2'}},files);
  }
  await rejected({...team,version:0},files);
  await rejected({...section,schema:1},files);
  await rejected({...section,section:'match'},files);
});

test('선수 파일의 본문, 연결 정보, 이미지가 바뀌면 가져오지 않는다',async()=>{
  const {section,files}=await exportsFromApp();
  for(const mutate of [
    f=>f.payload.playersDoc.players[0].profile.strengths='private',
    f=>f.refs.playerSchemaSha256='private',f=>f.images.psimg_1+='AA',
    f=>delete f.images.psimg_1,f=>delete f.hashes.images.psimg_1,f=>delete f.hashes
  ]){
    const copy=structuredClone(section);mutate(copy);await rejected(copy,files);
  }
  await rejected(section,{isPackage(){throw Error('private');}});
});

test('개인 백업은 같은 계정과 팀에서만 읽고 후보, 졸업, 삭제, 빈 글을 건너뛴다',async()=>{
  const file=backup([player,{...player,id:'p2',grad:{season:'2026'}},{...player,id:'p3',type:'target'},
    {...player,id:'p4',_del:100},{...player,id:'p5',profile:{strengths:' ',develop:null}}]);
  assert.deepEqual(await read(file),two);
  await rejected({...file,ownerUid:'other'});
  await rejected({...file,workspaceId:'other'});
  await rejected({...file,version:1});
  assert.deepEqual(await read(backup([])),[]);
});

async function held(alter=()=>{}){
  const expected={p1:JSON.stringify({...player,profile:{...player.profile,develop:'이전 글'}}),p2:null};
  const local={v:1,kind:'items-stale-device',owner,sequence:4,at:42,patch:true,ids:['p1','p2'],written:[],
    expected,authored:{p1:JSON.stringify(player),p2:JSON.stringify({_del:4})}};
  const remote={v:1,kind:'items-stale-device-comparison',provenance:'device-idb',values:{...expected}};
  alter(local,remote);
  const records=new Map(),store=journal.create({context:()=>owner,storage:{
    get:k=>({value:records.get(k)}),set:(k,v)=>records.set(k,v)
  }});
  const row=await store.archive(owner,'scout_tool_v1',JSON.stringify(local),JSON.stringify(remote),0,'items-stale-device');
  return JSON.parse(artifact({...row,wid:ctx.wid},await store.read(owner,row.id)));
}
test('보류 백업 저장 파일에서 직접 바꾼 글만 선택하며 두 원문의 해시와 팀, 계정을 확인한다',async()=>{
  const file=await held(),original=JSON.stringify(file);
  assert.deepEqual(await read(file),[two[1]]);
  assert.equal(JSON.stringify(file),original);
  for(const key of ['localRaw','remoteRaw'])await rejected({...file,[key]:file[key]+' '});
  for(const patch of [{wid:'other'},{k:'other'},{reason:'items-stale-resolved'},{localHash:''},{remoteHash:''}]){
    await rejected({...file,metadata:{...file.metadata,...patch}});
  }
  for(const mutate of [
    l=>l.owner={...owner,uid:'other'},l=>l.owner={...owner,wid:'other'},l=>l.ids=['p1','p1'],
    l=>l.intent={owner:{...ctx,uid:'other'}},
    l=>l.authored.p1=JSON.stringify({...player,id:'p3'}),l=>l.expected.p1='private',
    (l,r)=>delete r.values.p2,(l,r)=>r.provenance='other'
  ])await rejected(await held(mutate));
});

test('모호한 선수, 위험한 키, 큰 원문, 잘못된 파일은 원문 노출 없이 거절한다',async()=>{
  for(const id of ['',' p1','__proto__','constructor','x\u0000',42,null])await rejected(backup([{...player,id}]));
  await rejected(backup([player,player]));
  await rejected(backup([{...player,profile:{develop:{secret:'private'}}}]));
  await rejected(backup([{...player,profile:{develop:'A'.repeat(1500000)}}]));
  for(const raw of ['private','{"players":[],"__proto__":{"private":true}}','{"players":[],"meta":{"constructor":{}}}']){
    await rejected({...backup(),data:{scout_tool_v1:raw}});
  }
  for(const bad of [null,[],{},'private',{type:'process-studio-roster-inspection'}])await rejected(bad);
});
