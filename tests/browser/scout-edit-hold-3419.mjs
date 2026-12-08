// 3.419 — 제보 ccf54027 «추천에서 확정을 누르면 적용이 안 됩니다 · 포지션도 적용이 안 됩니다».
// 후보 문서가 동기화에 «확인 중»(scout_not_ready)일 때 누른 단계 · 포지션은 거절되고 다시 시도하지 않아 사라졌다.
// 이제 누른 뜻을 쥐고 있다가 풀리면 저장한다. 고치기 전 코드는 ① 에서 떨어진다(값이 서버에 안 감 · 저장 실패가 남음).
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {startFixture,openApp,WT,A,SIZES} from '../fixtures/team-app.mjs';
const require=createRequire(import.meta.url),store=require('../../studio/scouting-store.js');
const size=process.env.PS_SIZE||'desktop',engine=process.env.PS_BROWSER_ENGINE||SIZES[size].engine;
SIZES[size].engine=engine;
const phone=size==='phone';
const row=(id,name,posId,more)=>Object.assign({id,dbId:id,type:'target',name,posId,num:'',club:'가상 유나이티드',grade:'B',foot:'R',levels:{},memo:'',profile:{}},more||{});
const target=store.reconcile(null,{v:1,players:[row('sc-1','서지훈','pos_CF',{scoutSt:'rep',scout:{}}),row('sc-2','오태양','pos_CF',{scoutSt:'rep',scout:{}})]});
const fx=await startFixture(),browsers={};
fx.db.set(WT+'|cs_scout_targets_v1',{workspace_id:WT,k:'cs_scout_targets_v1',v:JSON.stringify(target),cupd:1000,updated_by:A});
let step='open';
try{
  const app=await openApp(fx,size,{browsers}),{page}=app,errors=[];
  page.on('pageerror',e=>errors.push(String(e&&e.message||e)));
  await page.locator('#appSeg [data-team-hub]').click();
  await page.locator(phone?'#teamBottom [data-tb="scouting"]':'#teamNav [data-team-key="scouting"]').click();
  const frame=await (await page.waitForSelector('#fScout')).contentFrame();
  await frame.locator('#pwScout [data-pw-view="list"]').waitFor();
  const scReady=async()=>{for(let i=0;i<60;i++){if(await frame.evaluate(()=>{try{scStore().check();return true;}catch(e){return false;}}))return;await page.waitForTimeout(300);}throw new Error('후보 문서 준비 안 됨');};
  await scReady();
  await frame.waitForFunction(()=>data.players.filter(p=>p.type==='target').length===2);
  await page.waitForTimeout(900);
  const block=on=>frame.evaluate(on=>{const h=parent.PSSync;if(on){if(!h.__was){h.__was=h.keyReady;h.keyReady=function(k){return k==='cs_scout_targets_v1'?false:h.__was.apply(this,arguments);};}}else if(h.__was){h.keyReady=h.__was;delete h.__was;}},on);
  const srv=id=>{const d=JSON.parse(fx.db.get(WT+'|cs_scout_targets_v1').v);return d.players.find(p=>p.id===id)||{};};
  const waitSrv=async(id,f)=>{for(let i=0;i<75;i++){if(f(srv(id)))return true;await page.waitForTimeout(400);}return false;};
  const stage=(id,v)=>frame.evaluate(([id,v])=>{document.getElementById('toast').textContent='';
    scEdit(id,function(p){p.scoutSt=v;},function(p){save();toast((p.name||'후보')+' → '+scStOf(v)[1]);});
    return {mem:data.players.find(x=>x.id===id).scoutSt,toast:document.getElementById('toast').textContent,failed:scoutStore.hasFailed('cs_scout_targets_v1')};},[id,v]);

  // ① «확인 중»에 누른 단계 — 버리지 않고, 풀리면 저장한다
  step='hold-stage';
  await block(true);
  const held=await stage('sc-1','done');
  assert.equal(held.mem,'rep','확인 중에는 화면 값을 바꾸지 않는다');
  assert.match(held.toast,/확인 중/,'기다린다고 알린다');
  assert.equal(held.failed,false,'재시도 없는 저장 실패를 남기지 않는다');
  await page.waitForTimeout(1500);
  assert.equal(srv('sc-1').scoutSt,'rep','확인 중에는 서버도 그대로');
  await block(false);
  await frame.waitForFunction(()=>{const p=data.players.find(x=>x.id==='sc-1');return p&&p.scoutSt==='done';},null,{timeout:20000});
  assert.ok(await waitSrv('sc-1',p=>p.scoutSt==='done'),'풀린 뒤 «확정»이 서버에 올라간다');
  assert.equal(await frame.evaluate(()=>scoutStore.hasFailed('cs_scout_targets_v1')),false);

  // ② 같은 후보를 두 번 누르면 마지막 값만
  step='latest-wins';
  await scReady();await block(true);
  await stage('sc-2','go');await stage('sc-2','done');
  await block(false);
  assert.ok(await waitSrv('sc-2',p=>p.scoutSt==='done'),'마지막에 누른 값');
  await page.waitForTimeout(1200);
  assert.equal(srv('sc-2').scoutSt,'done');

  // ③ 프로필의 포지션 고르개 — 같은 길
  step='hold-pos';
  for(let i=0;;i++){await scReady();await frame.evaluate(()=>scOpenCandidate('db:sc-1'));try{await frame.locator('#plEditModal').waitFor({state:'visible',timeout:3000});break;}catch(e){if(i>=12)throw e;}}
  const other=await frame.evaluate(()=>{const o=Array.from(document.getElementById('plPos').options).map(x=>x.value).filter(v=>v&&v!=='pos_CF');return o[0];});
  assert.ok(other,'다른 포지션이 있다');
  await scReady();await block(true);
  await frame.evaluate(v=>{const s=document.getElementById('plPos');s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}));},other);
  await page.waitForTimeout(1200);
  assert.equal(srv('sc-1').posId,'pos_CF','확인 중에는 그대로');
  await block(false);
  assert.ok(await waitSrv('sc-1',p=>p.posId===other),'풀린 뒤 포지션이 서버에 올라간다');
  assert.equal(srv('sc-1').scoutSt,'done','단계는 그대로');

  // ④ 끝내 안 풀리면 — 바꾸지 않고 저장하지 못했다고 알린다
  step='give-up';
  await scReady();await block(true);
  await stage('sc-2','rep');
  await frame.waitForFunction(()=>/저장하지 못했습니다/.test(document.getElementById('toast').textContent),null,{timeout:30000});
  await block(false);await scReady();
  assert.equal(await frame.evaluate(()=>data.players.find(x=>x.id==='sc-2').scoutSt),'done');
  await page.waitForTimeout(1500);
  assert.equal(srv('sc-2').scoutSt,'done','포기한 변경은 나중에 몰래 적용되지 않는다');
  assert.equal(await frame.evaluate(()=>scoutStore.hasFailed('cs_scout_targets_v1')),false);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({test:'scout-edit-hold-3419',size,engine,passed:true}));
}catch(e){console.error('step',step);console.error(e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))try{await b.close();}catch(_){}await fx.close();}
