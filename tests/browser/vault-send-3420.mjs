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

  // ③-2 여러 개 — ⌘/Ctrl+클릭으로 둘을 고르고 그중 하나의 ⋯ → 한 묶음
  step='many';
  await f.evaluate(()=>document.querySelector('#psVaultSend button:last-child').click());
  const pk=n=>({...pack,drills:[{...pack.drills[0],name:n}]});
  await f.evaluate(async ps=>{for(const p of ps)await importDrillPack(new File([JSON.stringify(p)],'p.json',{type:'application/json'}));renderDrillFiles();},[pk('가상 둘째 훈련'),pk('가상 셋째 훈련')]);
  await f.waitForFunction(()=>Array.from(document.querySelectorAll('#drillFiles .vcard')).filter(r=>r.__libId).length>=3);
  const rowsOf=await f.evaluate(()=>Array.from(document.querySelectorAll('#drillFiles .vcard')).filter(r=>r.__libId).map(r=>r.textContent.includes('둘째')?'b':r.textContent.includes('셋째')?'c':'a'));
  await f.evaluate(()=>{const rows=Array.from(document.querySelectorAll('#drillFiles .vcard')).filter(r=>r.__libId);
    for(const key of ['둘째','셋째']){const r=rows.find(x=>x.textContent.includes(key));const t=r.querySelector('.vc-name,.vx-name')||r;t.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:true}));}});
  assert.equal(await f.evaluate(()=>PSVaultMulti.picked().length),2,'둘 고름 '+JSON.stringify(rowsOf));
  await f.evaluate(()=>{const r=Array.from(document.querySelectorAll('#drillFiles .vcard.ps-msel'))[0];
    (r.querySelector('[data-vx-more]')||Array.from(r.querySelectorAll('button')).find(x=>/⋯|더보기|메뉴/.test((x.textContent||'')+(x.title||'')+(x.getAttribute('aria-label')||'')))).click();});
  await f.waitForSelector('#vMenu [data-vs-send]');
  assert.equal(await f.evaluate(()=>document.querySelector('#vMenu [data-vs-send]').textContent),'고른 2개를 다른 워크스페이스로 복사…');
  await page.screenshot({path:path.join(shots,'vault-send-many-menu.png')});
  await f.evaluate(()=>document.querySelector('#vMenu [data-vs-send]').click());
  await f.waitForSelector('#psVaultSend [data-vs-to]');
  assert.equal(await f.evaluate(()=>!!document.getElementById('vMenu')),false,'메뉴는 닫힌다');
  await page.screenshot({path:path.join(shots,'vault-send-many-sheet.png')});
  await f.evaluate(()=>document.querySelector('#psVaultSend [data-vs-to]').click());
  await f.waitForSelector('#psVaultSend [data-vs-go]');
  const q2=await queue(f);
  assert.equal(q2.length,2);assert.equal(q2[1].pack.drills.length,2);assert.match(q2[1].name,/ 외 1개$/);
  assert.ok(q2[1].pack.drills.every(d=>d.libId===undefined));
  assert.equal(downloads,0);
  // 고르지 않은 줄의 ⋯ 는 그 하나만
  await f.evaluate(()=>document.querySelector('#psVaultSend button:last-child').click());
  await f.evaluate(()=>{const r=Array.from(document.querySelectorAll('#drillFiles .vcard')).filter(x=>x.__libId&&!x.classList.contains('ps-msel'))[0];
    (r.querySelector('[data-vx-more]')||Array.from(r.querySelectorAll('button')).find(x=>/⋯|더보기|메뉴/.test((x.textContent||'')+(x.title||'')+(x.getAttribute('aria-label')||'')))).click();});
  await f.waitForSelector('#vMenu [data-vs-send]');
  assert.equal(await f.evaluate(()=>document.querySelector('#vMenu [data-vs-send]').textContent),'다른 워크스페이스로 복사…');
  await f.evaluate(()=>{const m=document.getElementById('vMenu');if(m)m.remove();});
  await f.evaluate(()=>{const ov=document.getElementById('psVaultSend');if(ov)ov.remove();});
  // ③-3 «선택» 단추 — 그냥 눌러 여러 개 · 아래 띠에서 한꺼번에
  step='pick-mode';
  await f.evaluate(()=>PSVaultMulti.clear());
  await f.waitForSelector('#psVaultPick');
  assert.equal(await f.evaluate(()=>document.getElementById('psVaultPick').textContent),'선택');
  await f.evaluate(()=>document.getElementById('psVaultPick').click());
  assert.equal(await f.evaluate(()=>PSVaultMulti.mode()),true);
  assert.equal(await f.evaluate(()=>document.querySelector('#psVaultSelBar [data-vp=copy]').disabled),true,'아무것도 안 고르면 꺼짐');
  await f.evaluate(()=>{const rows=Array.from(document.querySelectorAll('#drillFiles .vcard')).filter(r=>r.__libId);
    for(const key of ['옮길','셋째']){const r=rows.find(x=>x.textContent.includes(key));(r.querySelector('.vc-name,.vx-name')||r).dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));}});
  assert.equal(await f.evaluate(()=>PSVaultMulti.picked().length),2,'그냥 눌러 둘');
  const boxes=await f.evaluate(()=>Array.from(document.querySelectorAll('#drillFiles .vcard')).filter(r=>r.__libId).map(r=>{const s=getComputedStyle(r,'::before');return [r.classList.contains('ps-msel'),s.width,s.backgroundImage!=='none'];}));
  assert.ok(boxes.length===3&&boxes.every(b=>b[1]==='20px'&&b[0]===b[2]),'줄마다 네모 칸 · 고른 줄만 체크 '+JSON.stringify(boxes));
  assert.equal(await f.evaluate(()=>document.querySelector('#psVaultSelBar b').textContent),'2개 선택');
  const bx=await f.evaluate(()=>{const r=document.getElementById('psVaultSelBar').getBoundingClientRect(),h=[...document.querySelectorAll('#psVaultSelBar button')].map(b=>Math.round(b.getBoundingClientRect().height));return {l:r.left,r:r.right,w:innerWidth,b:r.bottom,ih:innerHeight,h};});
  assert.ok(bx.l>=0&&bx.r<=bx.w&&bx.b<=bx.ih&&bx.h.every(x=>x>=44),'띠가 화면 안 · 44px '+JSON.stringify(bx));
  await page.waitForTimeout(7000);
  await page.screenshot({path:path.join(shots,'vault-send-pick-mode.png')});
  // 한 번 더 누르면 빠진다
  await f.evaluate(()=>{const r=Array.from(document.querySelectorAll('#drillFiles .vcard')).find(x=>x.__libId&&x.textContent.includes('셋째'));(r.querySelector('.vc-name,.vx-name')||r).dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));});
  assert.equal(await f.evaluate(()=>PSVaultMulti.picked().length),1);
  await f.evaluate(()=>{const r=Array.from(document.querySelectorAll('#drillFiles .vcard')).find(x=>x.__libId&&x.textContent.includes('둘째'));(r.querySelector('.vc-name,.vx-name')||r).dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));});
  await f.evaluate(()=>document.querySelector('#psVaultSelBar [data-vp=copy]').click());
  await f.waitForSelector('#psVaultSend [data-vs-to]');
  await f.evaluate(()=>document.querySelector('#psVaultSend [data-vs-to]').click());
  await f.waitForSelector('#psVaultSend [data-vs-go]');
  const q3=await queue(f);assert.equal(q3[q3.length-1].pack.drills.length,2);
  await f.evaluate(()=>document.querySelector('#psVaultSend button:last-child').click());
  // ③-4 고른 것 한꺼번에 폴더 이동 → 되돌려 놓기(뒤 단계는 원래 자리 기준)
  step='move';
  await f.evaluate(async()=>{const a=(await boardStore.get('cs_vault_folders_v1'))||[];if(a.indexOf('가상 폴더')<0)a.push('가상 폴더');await boardStore.set('cs_vault_folders_v1',a);});
  const pickTwo=()=>f.evaluate(()=>{PSVaultMulti.clear();const rows=Array.from(document.querySelectorAll('#drillFiles .vcard')).filter(r=>r.__libId);
    for(const key of ['둘째','셋째']){const r=rows.find(x=>x.textContent.includes(key));(r.querySelector('.vc-name,.vx-name')||r).dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));}return PSVaultMulti.picked().length;});
  assert.equal(await pickTwo(),2);
  await f.evaluate(()=>document.querySelector('#psVaultSelBar [data-vp=move]').click());
  await f.waitForSelector('#psVaultMoveMany [data-vm-to]');
  const dests=await f.evaluate(()=>Array.from(document.querySelectorAll('#psVaultMoveMany [data-vm-to]')).map(b=>[b.dataset.vmTo,b.textContent,Math.round(b.getBoundingClientRect().height)]));
  assert.equal(dests[0][0],'');assert.ok(dests.some(x=>x[0]==='가상 폴더')&&dests.every(x=>x[2]>=44),JSON.stringify(dests));
  await page.screenshot({path:path.join(shots,'vault-move-many.png')});
  await f.evaluate(()=>Array.from(document.querySelectorAll('#psVaultMoveMany [data-vm-to]')).find(b=>b.dataset.vmTo==='가상 폴더').click());
  const folderOf=()=>f.evaluate(async()=>Object.fromEntries(((await boardStore.get('cs_drill_lib_v1'))||[]).filter(d=>d&&/^가상 (옮길|둘째|셋째) 훈련$/.test(d.name)).map(d=>[d.name.slice(3,5),d.folder||''])));
  let fo={};for(let i=0;i<30;i++){fo=await folderOf();if(fo['둘째']==='가상 폴더'&&fo['셋째']==='가상 폴더')break;await page.waitForTimeout(200);}
  assert.deepEqual(fo,{'옮길':'','둘째':'가상 폴더','셋째':'가상 폴더'},'고른 둘만 옮겨졌다');
  assert.equal(await f.evaluate(()=>!!document.getElementById('psVaultMoveMany')),false);
  assert.equal(await f.evaluate(()=>PSVaultMulti.mode()),true,'선택 모드는 이어진다');
  await f.evaluate(async()=>{const lib=await libGet();lib.forEach(d=>{if(d&&d.folder==='가상 폴더')d.folder='';});await libWrite(lib);libTouch();renderDrillFiles();});
  await f.waitForFunction(()=>Array.from(document.querySelectorAll('#drillFiles .vcard')).filter(r=>r.__libId).length>=3);
  await f.evaluate(()=>PSVaultMulti.clear());
  await f.evaluate(()=>document.querySelector('#psVaultSelBar [data-vp=done]').click());
  assert.deepEqual(await f.evaluate(()=>[PSVaultMulti.mode(),PSVaultMulti.picked().length,document.getElementById('psVaultSelBar').hidden,document.getElementById('psVaultPick').textContent]),[false,0,true,'선택']);
  assert.equal(await f.evaluate(()=>getComputedStyle(document.querySelector('#drillFiles .vcard'),'::before').content),'none','끝내면 네모 칸도 사라진다');

  // «지금 가기»는 대기 칸에서 다시 연다
  await more(f);await f.evaluate(()=>document.querySelector('#vMenu [data-vs-send]').click());
  await f.waitForSelector('#psVaultSend [data-vs-to]');await f.evaluate(()=>document.querySelector('#psVaultSend [data-vs-to]').click());
  await f.waitForSelector('#psVaultSend [data-vs-go]');

  // ④ 지금 가기 → 개인 공간 보관함에
  step='go';
  await f.evaluate(()=>document.querySelector('#psVaultSend [data-vs-go]').click());
  await page.waitForFunction(w=>window.PSSync&&String(PSSync.activeWs())===w&&PSSync.dataUnlocked&&PSSync.dataUnlocked()===true,WP,{timeout:60000});
  await page.waitForTimeout(2500);
  for(let i=0;;i++){try{f=await board();await f.evaluate(()=>1);break;}catch(e){if(i>=8||!/detached|destroyed|navigat/i.test(String(e)))throw e;await page.waitForTimeout(1500);}}
  let got=[];
  for(let i=0;i<60;i++){try{got=await mine(f);}catch(e){f=await board();}if(got.length)break;await page.waitForTimeout(500);}
  assert.equal(got.length,1,'개인 공간 보관함에 들어왔다');
  let names=[];for(let i=0;i<40;i++){names=await f.evaluate(async()=>((await boardStore.get('cs_drill_lib_v1'))||[]).map(d=>d&&d.name).filter(n=>/^가상 (옮길|둘째|셋째) 훈련$/.test(n)).sort());if(names.length>=3)break;await page.waitForTimeout(500);}
  assert.deepEqual(names,['가상 둘째 훈련','가상 셋째 훈련','가상 옮길 훈련'],'여러 개 묶음도 · 같은 자료는 한 번만');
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
