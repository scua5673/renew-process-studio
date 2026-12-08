// 3.420 — 보관함 카드 ⋯ 메뉴 «다른 워크스페이스로 복사…»(studio/board-vault-import.js).
// 카톡 «훈련 저장 후 워크스페이스 간 이동은 안되나요?» → 사용자 «앱 내에서 옮기게 하고 싶어». 합성 팀 fixture(팀 공간 + 개인 공간)에서만 돈다.
// ① 메뉴에 줄 ② 고를 곳은 지금 공간 말고 ③ 고르면 대기 칸에 · 원본 그대로 · 파일은 내려받지 않는다 ④ «지금 가기» → 그 공간 보관함에 들어온다
// ⑤ 대기 칸은 비고 다시 열어도 또 들어오지 않는다 ⑥ 남의 도장 · 번호는 따라가지 않는다.
import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,A,WT,WP,SHOTS} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',shots=process.env.PS_SHOTS_DIR||SHOTS;
const snap={pitchSpec:'grid30',players:[{id:101,team:'blue',num:'6',x:400,y:300},{id:201,team:'red',num:'',x:520,y:330}],equipment:[],drawings:[],ball:{x:410,y:310,scale:.62},orientation:'h',area:'full',pitchView:'full',pitchN:1,tokV:2};
const pack={type:'process-studio-drillpack',version:1,date:'2026-12-08T00:00:00.000Z',drills:[{name:'가상 옮길 훈련',type:'train',focus:'poss',folder:'',minutes:15,method:'가상 방법',snap,frames:[]}]};
const fx=await startFixture(),browsers={};
let step='open';
try{
  const {page}=await openApp(fx,'desktop',{browsers});
  const errors=[];page.on('pageerror',e=>errors.push(String(e&&e.message||e)));
  const board=async()=>{
    await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
    const f=await (await page.waitForSelector('#fBoard')).contentFrame();
    await f.waitForFunction(()=>window.PSVaultImport&&PSVaultImport.mounted&&typeof importDrillPack==='function'&&typeof renderDrillFiles==='function'&&!!document.getElementById('dfNew'));
    await page.waitForTimeout(1200);return f;};
  let f=await board();
  const mine=fr=>fr.evaluate(async()=>((await boardStore.get('cs_drill_lib_v1'))||[]).filter(d=>d&&d.name==='가상 옮길 훈련').map(d=>({id:d.libId,by:d.createdBy||'',fav:!!d.fav,method:d.method||'',pl:(d.snap&&d.snap.players||[]).length})));
  const queue=fr=>fr.evaluate(async uid=>{const v=await window.storage.get('ps_vault_send_v1:'+uid);return v&&v.value?JSON.parse(v.value):[];},A);
  await f.evaluate(async p=>{await importDrillPack(new File([JSON.stringify(p)],'p.json',{type:'application/json'}));renderDrillFiles();},pack);
  await f.waitForFunction(()=>Array.from(document.querySelectorAll('#drillFiles *')).some(e=>e.children.length===0&&e.textContent==='가상 옮길 훈련'));
  const before=await mine(f);assert.equal(before.length,1);

  // ① ⋯ 메뉴에 줄
  step='menu';
  const more=async fr=>{await fr.evaluate(()=>{const t=Array.from(document.querySelectorAll('#drillFiles *')).find(e=>e.children.length===0&&e.textContent==='가상 옮길 훈련');
    let row=t;for(let i=0;i<8&&row&&!row.querySelector('[data-vx-more],.vx-more,button[title*="더"]');i++)row=row.parentElement;
    const b=row.querySelector('[data-vx-more]')||Array.from(row.querySelectorAll('button')).find(x=>/⋯|더보기|메뉴/.test((x.textContent||'')+(x.title||'')+(x.getAttribute('aria-label')||'')));b.click();});
    await fr.waitForSelector('#vMenu [data-vs-send]');};
  await more(f);
  const labels=await f.evaluate(()=>Array.from(document.querySelectorAll('#vMenu button')).map(b=>b.textContent));
  const at=labels.indexOf('다른 워크스페이스로 복사…');
  assert.ok(at>=0&&labels[at+1]==='파일 내보내기(JSON)','내보내기 바로 위 '+JSON.stringify(labels));
  await page.screenshot({path:path.join(shots,'vault-send-menu.png')});

  // ② ③ 고를 곳 · 대기 칸
  step='sheet';
  let downloads=0;page.on('download',()=>downloads++);
  await f.evaluate(()=>document.querySelector('#vMenu [data-vs-send]').click());
  await f.waitForSelector('#psVaultSend [data-vs-to]');
  const tos=await f.evaluate(()=>Array.from(document.querySelectorAll('#psVaultSend [data-vs-to]')).map(b=>[b.dataset.vsTo,b.textContent,Math.round(b.getBoundingClientRect().height)]));
  assert.deepEqual(tos.map(t=>t[0]),[WP],'지금 공간(팀)은 목록에 없다');
  assert.equal(tos[0][1],'개인 공간');assert.ok(tos[0][2]>=44,'단추 높이');
  assert.equal(await f.evaluate(()=>!!document.getElementById('vMenu')),false,'메뉴는 닫힌다');
  await page.screenshot({path:path.join(shots,'vault-send-sheet.png')});
  await f.evaluate(()=>document.querySelector('#psVaultSend [data-vs-to]').click());
  await f.waitForSelector('#psVaultSend [data-vs-go]');
  await page.screenshot({path:path.join(shots,'vault-send-done.png')});
  const q=await queue(f);
  assert.equal(q.length,1);assert.equal(q[0].to,WP);assert.equal(q[0].name,'가상 옮길 훈련');
  assert.equal(q[0].pack.drills[0].libId,undefined,'번호는 싣지 않는다');
  assert.deepEqual(await mine(f),before,'원본 그대로');
  assert.equal(downloads,0,'파일은 내려받지 않는다');

  // ④ 지금 가기 → 개인 공간 보관함에
  step='go';
  await f.evaluate(()=>document.querySelector('#psVaultSend [data-vs-go]').click());
  await page.waitForFunction(w=>window.PSSync&&String(PSSync.activeWs())===w&&PSSync.dataUnlocked&&PSSync.dataUnlocked()===true,WP,{timeout:60000});
  await page.waitForTimeout(2500);
  for(let i=0;;i++){try{f=await board();await f.evaluate(()=>1);break;}catch(e){if(i>=8||!/detached|destroyed|navigat/i.test(String(e)))throw e;await page.waitForTimeout(1500);}}
  let got=[];
  for(let i=0;i<60;i++){try{got=await mine(f);}catch(e){f=await board();}if(got.length)break;await page.waitForTimeout(500);}
  assert.equal(got.length,1,'개인 공간 보관함에 들어왔다');
  assert.notEqual(got[0].id,before[0].id,'새 자료');assert.equal(got[0].method,'가상 방법');assert.equal(got[0].pl,2);
  await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
  await page.waitForTimeout(600);
  await page.screenshot({path:path.join(shots,'vault-send-arrived.png')});

  // ⑤ 대기 칸은 비고, 다시 불러도 또 들어오지 않는다
  step='once';
  assert.deepEqual(await queue(f),[]);
  await f.evaluate(()=>PSVaultImport.mounted.arrive());
  await page.waitForTimeout(800);
  assert.equal((await mine(f)).length,1);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({test:'vault-send-3420',engine,passed:true}));
}catch(e){console.error('step',step);console.error(e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))try{await b.close();}catch(_){}await fx.close();}
