// 3.421 — 제보 a749a44d «마지막 선수를 확정을 누르면 적용되지 않습니다»(ccf54027 의 후속).
// 후보 프로필 «구분 › 우리 선수»가 후보 줄의 type 만 바꿔, 같은 id 가 선수단 문서와 후보 문서에 함께 남았다.
// 스카우팅 줄에서 누른 단계가 먼저 찾힌 선수단 줄에 적혔다. 고치기 전 코드는 ① 에서 떨어진다.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {startFixture,openApp,WT,A,SIZES} from '../fixtures/team-app.mjs';
const require=createRequire(import.meta.url),store=require('../../studio/scouting-store.js');
const size=process.env.PS_SIZE||'desktop',engine=process.env.PS_BROWSER_ENGINE||SIZES[size].engine;
SIZES[size].engine=engine;
const phone=size==='phone';
const row=(id,name,posId,more)=>Object.assign({id,dbId:id,type:'target',name,posId,num:'',club:'가상 유나이티드',grade:'',foot:'',levels:{},memo:'',profile:{}},more||{});
const target=store.reconcile(null,{v:1,players:[row('sc-1','서지훈',''),row('sc-2','오태양','pos_CF',{scoutSt:'rep',scout:{}})]});
const fx=await startFixture(),browsers={};
fx.db.set(WT+'|cs_scout_targets_v1',{workspace_id:WT,k:'cs_scout_targets_v1',v:JSON.stringify(target),cupd:1000,updated_by:A});
// 옛 판이 남긴 모양: 같은 id 가 선수단에 «우리 선수»로(단계 · 포지션은 여기에 잘못 적혔다)
const twin={id:'sc-1',dbId:'sc-1',type:'ours',name:'서지훈',num:'',club:'가상 유나이티드',grade:'',foot:'',posId:'pos_RB',scout:{},scoutSt:'done',levels:{},memo:'',profile:{}};
{const k=WT+'|scout_tool_v1',r=fx.db.get(k),d=JSON.parse(r.v);d.players.push(twin);r.v=JSON.stringify(d);fx.db.set(WT+'|sq:sc-1',Object.assign({},r,{k:'sq:sc-1',v:JSON.stringify(twin)}));}
let step='open';
try{
  const app=await openApp(fx,size,{browsers}),{page}=app,errors=[];
  page.on('pageerror',e=>errors.push(String(e&&e.message||e)));
  const open=async()=>{
    await page.locator('#appSeg [data-team-hub]').click();
    await page.locator(phone?'#teamBottom [data-tb="scouting"]':'#teamNav [data-team-key="scouting"]').click();
    const f=await (await page.waitForSelector('#fScout')).contentFrame();
    await f.locator('#pwScout [data-pw-view="list"]').waitFor();return f;};
  let frame=await open();
  const scReady=async()=>{for(let i=0;i<60;i++){if(await frame.evaluate(()=>{try{scStore().check();return true;}catch(e){return false;}}))return;await page.waitForTimeout(300);}throw new Error('후보 문서 준비 안 됨');};
  const tdoc=()=>JSON.parse(fx.db.get(WT+'|cs_scout_targets_v1').v);
  const srv=id=>tdoc().players.find(p=>p.id===id)||{};
  const ros=()=>JSON.parse(fx.db.get(WT+'|scout_tool_v1').v).players;
  const waitFor=async(f,ms)=>{for(let i=0;i<(ms||30000)/400;i++){if(f())return true;await page.waitForTimeout(400);}return false;};
  const screen=()=>frame.evaluate(()=>data.players.map(p=>({id:p.id,type:p.type||'ours',st:p.scoutSt||'',pos:p.posId||''})));
  const dup=l=>l.map(p=>p.id).filter((v,i,a)=>a.indexOf(v)!==i);

  // ① 겹친 줄이 저절로 풀린다 — 화면에 같은 id 가 없고, 잘못 적힌 단계 · 포지션이 스카우팅 줄에 보인다
  step='untwin';
  await scReady();
  await frame.waitForFunction(()=>data.players.some(p=>p.id==='sc-1sc'&&p.type==='target'),null,{timeout:30000});
  let s=await screen();
  assert.deepEqual(dup(s),[],'화면에 같은 id 가 둘이 아니다');
  assert.deepEqual(s.find(p=>p.id==='sc-1sc'),{id:'sc-1sc',type:'target',st:'done',pos:'pos_RB'});
  assert.equal(s.find(p=>p.id==='sc-1').type,'ours');
  assert.ok(await waitFor(()=>srv('sc-1')._scoutHidden===true&&srv('sc-1sc').scoutSt==='done'),'서버: 옛 줄은 숨김 · 새 줄');
  assert.equal(srv('sc-1sc').posId,'pos_RB');assert.equal(store.idOf(srv('sc-1sc')),'db:sc-1');
  assert.ok(Object.keys(tdoc().scoutRegistry.candidates).includes('db:sc-1'));
  assert.equal(await frame.evaluate(()=>scoutStore.hasFailed('cs_scout_targets_v1')),false);

  // ② 스카우팅 줄에서 누른 단계가 그 줄에 적힌다(선수단 줄은 그대로)
  step='stage';
  await scReady();
  await frame.evaluate(()=>scEdit('sc-1sc',function(p){p.scoutSt='go';},function(){save();}));
  assert.ok(await waitFor(()=>srv('sc-1sc').scoutSt==='go'),'단계가 스카우팅 줄로 서버에 간다');
  s=await screen();
  assert.equal(s.find(p=>p.id==='sc-1').st,'done','선수단 줄은 건드리지 않는다');
  assert.equal(s.find(p=>p.id==='sc-1').pos,'pos_RB');

  // ③ «구분 › 우리 선수» — 후보는 그대로 · 선수단엔 새 id
  step='chip';
  const n0=(await screen()).filter(p=>p.type!=='target').length;
  for(let i=0;;i++){await scReady();await frame.evaluate(()=>scOpenCandidate('db:sc-2'));try{await frame.locator('#plEditModal').waitFor({state:'visible',timeout:3000});break;}catch(e){if(i>=12)throw e;}}
  await frame.locator('#plTypeChips button',{hasText:'우리 선수'}).click();
  await frame.waitForFunction(n=>data.players.filter(p=>p.type!=='target').length===n+1,n0);
  s=await screen();
  assert.deepEqual(dup(s),[]);
  assert.equal(s.find(p=>p.id==='sc-2').type,'target','후보 줄은 후보로 남는다');
  const made=await frame.evaluate(()=>{const p=data.players.find(x=>x.joinedFrom&&x.joinedFrom.cid==='db:sc-2');return p&&{id:p.id,type:p.type,name:p.name,pos:p.posId,jf:p.joinedFrom.scoutSt,ref:'_scoutRef' in p};});
  assert.ok(made&&made.id!=='sc-2');assert.equal(made.type,'ours');assert.equal(made.name,'오태양');assert.equal(made.pos,'pos_CF');assert.equal(made.jf,'rep');assert.equal(made.ref,false);
  assert.ok(await waitFor(()=>ros().some(p=>p.id===made.id&&p.type==='ours')),'새 선수가 서버 선수단에');
  assert.ok(!ros().some(p=>p.id==='sc-2'));
  assert.ok(!srv('sc-2')._scoutHidden);assert.equal(srv('sc-2').scoutSt,'rep');
  // 한 번 더 누르면 또 넣지 않는다 · 옛 방식으로 옮겨진 후보(sc-1)도
  step='chip-again';
  for(const cid of ['db:sc-2','db:sc-1']){
    for(let i=0;;i++){await scReady();await frame.evaluate(c=>{closePlayer();scOpenCandidate(c);},cid);try{await frame.locator('#plEditModal').waitFor({state:'visible',timeout:3000});break;}catch(e){if(i>=12)throw e;}}
    await frame.evaluate(()=>{document.getElementById('toast').textContent='';});
    await frame.locator('#plTypeChips button',{hasText:'우리 선수'}).click();
    await frame.waitForFunction(()=>/이미 선수단/.test(document.getElementById('toast').textContent));
  }
  assert.equal((await screen()).filter(p=>p.type!=='target').length,n0+1);

  // ④ 새로고침 뒤에도 한 줄씩
  step='reload';
  await page.waitForTimeout(2500);
  await page.reload();frame=await open();await scReady();
  await frame.waitForFunction(()=>data.players.some(p=>p.id==='sc-1sc'),null,{timeout:30000});
  await page.waitForTimeout(1500);
  s=await screen();
  assert.deepEqual(dup(s),[]);
  assert.deepEqual(s.filter(p=>p.type==='target').map(p=>p.id).sort(),['sc-1sc','sc-2']);
  assert.equal(s.find(p=>p.id==='sc-1sc').st,'go');
  assert.equal(tdoc().players.filter(p=>!p._scoutHidden).length,2);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({test:'scout-twin-3421',size,engine,passed:true}));
}catch(e){console.error('step',step);console.error(e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))try{await b.close();}catch(_){}await fx.close();}
