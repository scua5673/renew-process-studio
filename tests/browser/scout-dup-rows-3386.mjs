// 3.386 — 스카우팅 후보 줄이 겹쳐 쌓이지 않는다(제보 a1e2b866 «자꾸 중복이 뜨기도 합니다»).
// 운영 실측(11/29): 한 후보에 배치 줄 3(자리 하나 + 자리 없음 둘) · 새로 등록한 후보에 1분 30초 동안 자리 없는 줄 6.
// 경로: 동기화 회차(후보 문서 «확인 중» scout_not_ready) 사이에 선수단 문서가 다시 읽히면(load) 화면 쪽 후보 줄이 통째로 빠지고,
//       그 상태에서 프로필을 열면(scOpenCandidate) 문서에 줄이 있는데도 새 줄을 만들었다.
// 고치기 전 코드는 첫 단계에서 떨어진다(겹친 줄이 화면에 그대로 — 후보 줄 10) · 처음 쓴 재현(다시 읽기 뒤 화면 쪽 줄 0 → 프로필을 열면 줄 +1)은 ① ② 가 지킨다.
// PS_SIZE=desktop|ipad|phone
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {startFixture,openApp,SHOTS,WT,A,SIZES} from '../fixtures/team-app.mjs';
const require=createRequire(import.meta.url),store=require('../../studio/scouting-store.js');
const size=process.env.PS_SIZE||'desktop',engine=process.env.PS_BROWSER_ENGINE||SIZES[size].engine,shots=process.env.PS_SHOTS_DIR||SHOTS;
SIZES[size].engine=engine;
const phone=size==='phone';
const row=(id,cid,name,posId,more)=>Object.assign({id,dbId:cid,type:'target',name,posId,num:'',club:'가상 유나이티드',grade:'B',foot:'R',levels:{},memo:'',profile:{}},more||{});
const target=store.reconcile(null,{v:1,players:[
  row('sc-1','sc-1','서지훈','pos_CF'),
  row('sc-2','sc-2','오태양',''),
  /* 운영에서 본 모양 — 자리에 붙은 줄 하나 + 자리 없는 겹친 줄 둘(하나는 영입 단계만 같은 값으로 적힘) */
  row('sc-4','sc-4','배준혁','pos_RB',{scoutSt:'done',scout:{}}),
  row('sc-4b','sc-4','배준혁',''),
  row('sc-4c','sc-4','배준혁','',{scoutSt:'done',scout:{}}),
  /* 자리 없는 빈 줄만 셋 */
  row('sc-5','sc-5','한도윤',''),row('sc-5b','sc-5','한도윤',''),row('sc-5c','sc-5','한도윤',''),
  /* 자리 없는 줄 둘에 서로 다른 메모 — 접지 않는다 */
  row('sc-6','sc-6','류시우','',{memo:'왼발 크로스'}),row('sc-6b','sc-6','류시우','',{memo:'제공권'})
]});
/* 자리에 붙인 적 없는 후보(원장에만 있음) */
target.scoutRegistry.candidates['db:sc-3']={id:'db:sc-3',info:{name:'문건우',num:'8',foot:'R',club:'가상 유나이티드',grade:'B',profile:{}},points:{},ratings:{},variants:[],edits:{}};
const SEEN=['db:sc-1','db:sc-2','db:sc-4','db:sc-5','db:sc-6','db:sc-6'];
const fx=await startFixture(),browsers={};
fx.db.set(WT+'|cs_scout_targets_v1',{workspace_id:WT,k:'cs_scout_targets_v1',v:JSON.stringify(target),cupd:1000,updated_by:A});
let step='open',frame=null;
try{
  const app=await openApp(fx,size,{browsers}),{page}=app,errors=[];
  page.on('pageerror',e=>errors.push(String(e&&e.message||e)));
  await page.locator('#appSeg [data-team-hub]').click();
  await page.locator(phone?'#teamBottom [data-tb="scouting"]':'#teamNav [data-team-key="scouting"]').click();
  frame=await (await page.waitForSelector('#fScout')).contentFrame();
  await frame.locator('#pwScout [data-pw-view="list"]').waitFor();
  await frame.locator('#pwScout [data-pw-view="list"]').click();
  /* 후보 문서는 동기화 회차마다 잠깐 «확인 중»이 된다 — 풀릴 때까지 기다린다 */
  const scReady=async()=>{for(let i=0;i<60;i++){if(await frame.evaluate(()=>{try{scStore().check();return true;}catch(e){return false;}}))return;await page.waitForTimeout(300);}throw new Error('후보 문서 준비 안 됨');};
  /* 문서(저장본)의 후보별 보이는 줄 수 */
  const rows=async()=>{await scReady();return frame.evaluate(()=>{const d=scStore().state.doc,o={};d.players.forEach(p=>{const id=PSScoutStore.idOf(p);o[id]=(o[id]||0)+(p._scoutHidden?0:1);});return o;});};
  /* 화면(메모리)의 후보 줄 */
  const mem=()=>frame.evaluate(()=>data.players.filter(p=>p.type==='target').map(p=>PSScoutStore.idOf(p)).sort());
  const memIds=()=>frame.evaluate(()=>data.players.filter(p=>p.type==='target').map(p=>p.id).sort());
  /* 준비 확인과 열기 사이에 동기화 회차가 끼면 앱은 열지 않고 알린다(scWarn) — 창이 안 뜨면 다시 준비를 기다려 한 번 더(같은 줄을 찾으므로 줄은 늘지 않는다) */
  const open=async cid=>{for(let i=0;;i++){await scReady();await frame.evaluate(c=>scOpenCandidate(c),cid);try{await frame.locator('#plEditModal').waitFor({state:'visible',timeout:i<12?3000:45000});break;}catch(e){if(i>=12)throw e;}}const pid=await frame.evaluate(()=>editingPlayer);await frame.evaluate(()=>closePlayer());return pid;};
  await scReady();
  await frame.waitForFunction(n=>data.players.filter(p=>p.type==='target').length===n,SEEN.length);

  // ⓪ 이미 쌓인 겹친 줄 — 문서는 그대로, 화면에는 접어서
  step='fold';
  assert.deepEqual(await mem(),SEEN,'화면에는 후보마다 필요한 줄만');
  assert.deepEqual(await memIds(),['sc-1','sc-2','sc-4','sc-5','sc-6','sc-6b'],'자리에 붙은 줄 · 먼저 만든 빈 줄 · 내용이 다른 줄은 남는다');
  const seeded=await rows();
  assert.deepEqual(seeded,{'db:sc-1':1,'db:sc-2':1,'db:sc-4':3,'db:sc-5':3,'db:sc-6':2},'문서의 줄은 지우지 않는다');
  await frame.waitForFunction(()=>document.querySelectorAll('#pwScout .pw-table tbody tr:not(.pw-grouphead)').length===6);
  const list=await frame.evaluate(()=>Array.from(document.querySelectorAll('#pwScout .pw-table tbody tr:not(.pw-grouphead)')).map(tr=>tr.innerText.replace(/\s+/g,' ')));
  ['서지훈','오태양','문건우','배준혁','한도윤','류시우'].forEach(n=>assert.equal(list.filter(t=>t.indexOf(n)>=0).length,1,n+' 한 줄'));
  const over=await frame.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  assert.ok(over<=1,'가로 넘침 '+over);
  await page.screenshot({path:shots+'/scout-dup-rows-'+size+'.png'});

  // ① 동기화 회차 사이에 선수단 문서가 다시 읽힌다 — 화면 쪽 후보 줄을 잃지 않는다
  step='reload-while-syncing';
  const kept=await frame.evaluate(()=>{
    const host=parent.PSSync,was=host.keyReady;host.keyReady=function(k){return k==='cs_scout_targets_v1'?false:was.apply(this,arguments);};
    let why='';try{load();try{scStore().read();}catch(e){why=e.psCode||String(e);}}finally{host.keyReady=was;}
    return {why,ids:data.players.filter(p=>p.type==='target').map(p=>PSScoutStore.idOf(p)).sort()};
  });
  assert.equal(kept.why,'scout_not_ready','그 순간 후보 문서는 «확인 중»');
  assert.deepEqual(kept.ids,SEEN,'다시 읽어도 화면의 후보 줄은 그대로');
  assert.equal(await open('db:sc-1'),'sc-1','자리에 붙은 줄로 열린다');
  assert.deepEqual(await rows(),seeded);

  // ② 화면 쪽 줄이 이미 빠진 상태(예: 회차 중에 화면이 처음 뜸)에서 프로필 열기 — 문서의 줄로 열린다
  step='open-after-loss';
  await scReady();
  await frame.evaluate(()=>{data.players=data.players.filter(p=>p.type!=='target');});
  assert.equal(await open('db:sc-1'),'sc-1');
  assert.deepEqual(await mem(),SEEN,'열면서 화면 쪽 줄도 되돌아온다');
  assert.equal(await open('db:sc-4'),'sc-4','겹친 줄이 있어도 자리에 붙은 줄로');
  assert.equal(await open('db:sc-5'),'sc-5');
  assert.deepEqual(await rows(),seeded,'새 줄 없음');

  // ③ 줄이 없는 후보는 한 번만 만든다 — 다시 열어도 · 그 사이 다시 읽혀도
  step='open-unplaced';
  const made=await open('db:sc-3');
  for(let i=0;i<3;i++){
    await frame.evaluate(()=>{const host=parent.PSSync,was=host.keyReady;host.keyReady=function(k){return k==='cs_scout_targets_v1'?false:was.apply(this,arguments);};try{load();}finally{host.keyReady=was;}});
    assert.equal(await open('db:sc-3'),made,'같은 줄로 열린다 '+i);
  }
  await scReady();
  await frame.evaluate(()=>{data.players=data.players.filter(p=>p.type!=='target');});
  assert.equal(await open('db:sc-3'),made);
  const after=await rows();
  assert.deepEqual(after,Object.assign({},seeded,{'db:sc-3':1}),'프로필을 여러 번 열어도 줄은 하나');

  // ④ 자리에 붙이기도 같은 길 — 화면 쪽 줄이 빠져 있어도 있던 줄을 옮긴다
  step='attach';
  await scReady();
  await frame.evaluate(()=>{data.players=data.players.filter(p=>p.type!=='target');});
  for(let i=0;;i++){await scReady();await frame.evaluate(()=>window.__scOpenAttach({id:'db:sc-2',nameKr:'오태양'}));try{await frame.locator('#scAttachSheet .sas-pos').first().waitFor({state:'visible',timeout:i<12?3000:45000});break;}catch(e){if(i>=12)throw e;}}
  /* 누르는 순간 «확인 중»이면 앱은 붙이지 않고 알린다(시트는 그대로) — 풀린 뒤 다시 누른다 */
  for(let i=0;;i++){await scReady();await frame.locator('#scAttachSheet .sas-pos').first().click();try{await frame.waitForFunction(()=>document.getElementById('scAttachSheet').hidden,null,{timeout:i<12?3000:30000});break;}catch(e){if(i>=12)throw e;}}
  const placed=await frame.evaluate(()=>scStore().state.doc.players.filter(p=>PSScoutStore.idOf(p)==='db:sc-2').map(p=>({id:p.id,pos:!!p.posId})));
  assert.deepEqual(placed,[{id:'sc-2',pos:true}],'있던 줄에 자리가 붙는다 · 새 줄 없음');
  assert.deepEqual(await rows(),after);

  // ⑤ 서버에 올라간 문서도 줄이 늘지 않았다
  step='server';
  let srv=null;
  for(let i=0;i<60;i++){const r=fx.db.get(WT+'|cs_scout_targets_v1');srv=JSON.parse(r.v);if(srv.players.some(p=>p.id==='sc-2'&&p.posId)&&srv.players.some(p=>p.id===made))break;await page.waitForTimeout(400);}
  const count={};srv.players.forEach(p=>{const id=store.idOf(p);count[id]=(count[id]||0)+1;});
  assert.deepEqual(count,{'db:sc-1':1,'db:sc-2':1,'db:sc-3':1,'db:sc-4':3,'db:sc-5':3,'db:sc-6':2},'서버 문서의 줄 수');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({test:'scout-dup-rows-3386',size,engine,vw:await page.evaluate(()=>innerWidth),ok:true}));
}catch(e){console.error('step',step);throw e;}
finally{for(const b of Object.values(browsers))try{await b.close();}catch(_){}await fx.close();}
