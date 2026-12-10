/* 3.425 — 보관함 «선택» → 아래 띠 «삭제»: 고른 자료를 한 번에 지운다(사용자 12/10 «선택 누르고 삭제 버튼도 만들어서 한번에 지울수도 있게»).
   ① 띠에 «삭제» · 안 고르면 꺼짐 · 띠가 화면 안(PS_SIZE desktop 1280 · ipad 768 · phone 375) ② 확인 창: 개수 · 이름 · 남의 자료 수
   ③ 취소 · Esc 면 그대로(고른 것도) ④ 삭제 → 보관함 원문에서 내 자료만 빠짐 · 남의 자료 · 안 고른 자료는 남음 · 삭제 기록 ⑤ 남의 자료만 고르면 창 없이 알림. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {startFixture,openApp,SIZES} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||'desktop',out=process.env.PS_TEST_OUTPUT||'/tmp/ps-vault-multi-del-3425';
fs.mkdirSync(out,{recursive:true});
const VP={desktop:{viewport:{width:1280,height:860},deviceScaleFactor:1},ipad:{viewport:{width:768,height:1024},deviceScaleFactor:1,hasTouch:true},phone:{...SIZES.phone.ctx}}[size];
assert.ok(VP,'PS_SIZE desktop · ipad · phone');
SIZES.vd={engine,ctx:VP};
const browsers={},fx=await startFixture();
const {page}=await openApp(fx,'vd',{browsers});
let step='boot';
try{
  await page.waitForFunction(()=>{const w=document.getElementById('fBoard')?.contentWindow;return window.PSSync&&PSSync.dataUnlocked()&&!document.body.classList.contains('ps-booting')&&w&&w.__boardReady===true&&w.__boardRestoreDone===true&&w._boardPrivateLoaded===true;},null,{timeout:60000});
  const f=await (await page.$('#fBoard')).contentFrame();
  step='seed';
  const who=await f.evaluate(()=>({me:psMyUid(),team:psIsTeamWs()}));
  assert.ok(who.me&&who.team,'합성 팀 공간 '+JSON.stringify(who));
  await f.evaluate(async()=>{const now=Date.now(),me=psMyUid(),mk=(i,by)=>({libId:'dd'+i,type:'board',name:'지울 '+i,folder:'',createdBy:by,savedAt:now-i*1000,editedAt:now-i*1000,snap:{players:[{id:1,team:'blue',num:i,x:300,y:300}],equipment:[],drawings:[]}});
    const lib=(await libGet())||[];[me,me,me,me].forEach((by,i)=>lib.push(mk(i+1,by)));await libWrite(lib);libTouch();
    /* dd4 = 다른 코치의 자료. 기기 원문에 남의 도장을 찍어 두면 합성 서버의 동기화가 «서버에 없는 남의 자료»로 걷어 간다(탐침: 네 번 중 세 번) —
       원문은 내 도장으로 두고, 작전판이 읽을 때만 남의 도장으로 보이게 한다(쓸 때는 되돌린다). */
    const g0=window.libGet,w0=window.libWrite;
    window.libGet=async function(){const l=await g0.apply(this,arguments);(l||[]).forEach(x=>{if(x&&x.libId==='dd4')x.createdBy='other-coach-uid';});return l;};
    window.libWrite=function(l){(l||[]).forEach(x=>{if(x&&x.libId==='dd4')x.createdBy=me;});return w0.apply(this,arguments);};
    window.__toasts=[];const t0=window.toast;window.toast=function(m){window.__toasts.push(String(m));return t0&&t0.apply(this,arguments);};});
  await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
  await f.waitForFunction(()=>window.__csView==='session'&&document.getElementById('dfNew'),null,{timeout:20000});
  await f.evaluate(()=>{libFilter.folder='__all';renderDrillFiles();});
  await f.waitForFunction(()=>[...document.querySelectorAll('#drillFiles .vcard')].filter(c=>/^dd/.test(c.__libId||'')).length===4,null,{timeout:20000});
  await page.waitForTimeout(800);
  const have=()=>f.evaluate(async()=>((await libGet())||[]).filter(x=>/^dd/.test(x.libId)).map(x=>x.libId).sort());
  const before=await f.evaluate(async()=>((await libGet())||[]).length);
  const tap=id=>f.evaluate(id=>{const r=[...document.querySelectorAll('#drillFiles .vcard')].find(c=>c.__libId===id);r.scrollIntoView({block:'center'});const n=r.querySelector('.vc-nm,.vc-name,.vx-name')||r,b=n.getBoundingClientRect();return {x:b.left+Math.min(20,b.width/2),y:b.top+b.height/2};},id).then(async p=>{const fb=await (await page.$('#fBoard')).boundingBox();await page.mouse.click(fb.x+p.x,fb.y+p.y);});
  const st=()=>f.evaluate(()=>({mode:PSVaultMulti.mode(),picked:PSVaultMulti.picked().slice().sort(),dlg:!!document.getElementById('psVaultDelMany')}));
  // ① 띠
  step='bar';
  await f.waitForSelector('#psVaultPick');
  const docW0=await f.evaluate(()=>document.documentElement.scrollWidth);   // 띠가 뜨기 전의 문서 폭 — 띠가 넘침을 더하지 않는지 견준다
  /* 누르는 사이 동기화 회차(psVaultAuthChanged)가 목록 머리를 다시 그리면 단추가 바뀌어 끼워져 그 누름은 사라진다(예전부터 — 이 판과 무관) → 켜질 때까지 다시 */
  for(let i=0;i<4&&!(await st()).mode;i++){await f.locator('#psVaultPick').click();await page.waitForTimeout(400);}
  assert.equal((await st()).mode,true);
  assert.equal(await f.evaluate(()=>document.querySelector('#psVaultSelBar [data-vp=del]').disabled),true,'아무것도 안 고르면 꺼짐');
  for(const id of ['dd1','dd2','dd4'])await tap(id);
  assert.deepEqual((await st()).picked,['dd1','dd2','dd4']);
  const bx=await f.evaluate(()=>{const el=document.getElementById('psVaultSelBar'),r=el.getBoundingClientRect(),bs=[...el.querySelectorAll('button')].map(b=>{const q=b.getBoundingClientRect();return {k:b.getAttribute('data-vp'),h:Math.round(q.height),in:q.left>=r.left-.5&&q.right<=r.right+.5&&q.top>=r.top-.5&&q.bottom<=r.bottom+.5,vis:getComputedStyle(b).display!=='none'&&q.width>0,dis:b.disabled};});
    return {l:Math.round(r.left),r:Math.round(r.right),t:Math.round(r.top),b:Math.round(r.bottom),w:innerWidth,ih:innerHeight,sw:el.scrollWidth,cw:el.clientWidth,bs,del:el.querySelector('[data-vp=del]').textContent,docW:document.documentElement.scrollWidth};});
  assert.deepEqual(bx.bs.map(b=>b.k),['move','copy','del','done']);
  assert.ok(bx.l>=0&&bx.r<=bx.w&&bx.t>=0&&bx.b<=bx.ih&&bx.sw<=bx.cw+1&&bx.docW<=Math.max(bx.w+1,docW0),'띠가 화면 안 · 넘침을 더하지 않는다 '+JSON.stringify({bx,docW0}));
  assert.ok(bx.bs.every(b=>b.h>=44&&b.in&&b.vis&&!b.dis),'단추 넷 모두 띠 안 · 44px '+JSON.stringify(bx));
  assert.equal(bx.del,'삭제');
  await page.screenshot({path:out+'/bar-'+size+'.png'});
  // ② 확인 창
  step='ask';
  const fb=await (await page.$('#fBoard')).boundingBox();
  const hit=async sel=>{const p=await f.evaluate(sel=>{const e=document.querySelector(sel),r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,top=document.elementFromPoint(x,y);return {x,y,ok:top===e||e.contains(top)};},sel);assert.ok(p.ok,sel+' 가 가려져 있다');await page.mouse.click(fb.x+p.x,fb.y+p.y);};
  await hit('#psVaultSelBar [data-vp=del]');
  await f.waitForSelector('#psVaultDelMany');
  const dlg=await f.evaluate(()=>{const o=document.getElementById('psVaultDelMany'),c=o.firstChild.getBoundingClientRect(),q=k=>[...o.querySelectorAll('[data-vd='+k+']')].map(e=>e.textContent);
    return {title:q('title'),names:q('name'),other:q('other'),more:q('more'),warn:q('warn'),ok:q('ok'),cancel:q('cancel'),in:c.left>=0&&c.right<=innerWidth&&c.top>=0&&c.bottom<=innerHeight,h:[...o.querySelectorAll('button')].map(b=>Math.round(b.getBoundingClientRect().height))};});
  assert.deepEqual(dlg.title,['자료 2개를 삭제할까요?']);assert.deepEqual(dlg.names.slice().sort(),['지울 1','지울 2']);
  assert.deepEqual(dlg.other,['다른 코치의 자료 1개는 그대로 둡니다']);assert.deepEqual(dlg.more,[]);assert.equal(dlg.warn.length,1);
  assert.deepEqual([dlg.ok,dlg.cancel],[['삭제'],['취소']]);assert.ok(dlg.in&&dlg.h.every(h=>h>=44),'창이 화면 안 · 44px '+JSON.stringify(dlg));
  await page.screenshot({path:out+'/ask-'+size+'.png'});
  // ③ 취소 · Esc — 그대로
  step='cancel';
  await hit('#psVaultDelMany [data-vd=cancel]');
  assert.deepEqual(await st(),{mode:true,picked:['dd1','dd2','dd4'],dlg:false},'취소하면 고른 것도 그대로');
  assert.deepEqual(await have(),['dd1','dd2','dd3','dd4']);
  await hit('#psVaultSelBar [data-vp=del]');await f.waitForSelector('#psVaultDelMany');
  await f.evaluate(()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})));
  assert.deepEqual(await st(),{mode:true,picked:['dd1','dd2','dd4'],dlg:false},'Esc 는 창만 닫는다');
  assert.deepEqual(await have(),['dd1','dd2','dd3','dd4']);
  assert.equal(await f.evaluate(()=>localStorage.getItem('ps_tomb_v1')||'').then(t=>/dd\d/.test(t)),false,'취소는 삭제 기록을 남기지 않는다');
  // ④ 삭제
  step='delete';
  await hit('#psVaultSelBar [data-vp=del]');await f.waitForSelector('#psVaultDelMany');
  await hit('#psVaultDelMany [data-vd=ok]');
  // waitForFunction(async …) 은 Promise 가 참이라 곧바로 지나간다(3.114) — 시험 쪽에서 돌려 읽는다
  for(let i=0;i<50;i++){if((await have()).length===2)break;await page.waitForTimeout(200);}
  assert.deepEqual(await have(),['dd3','dd4'],'내 자료 둘만 빠지고 남의 자료 · 안 고른 자료는 남는다');
  assert.equal(await f.evaluate(async()=>((await libGet())||[]).length),before-2,'다른 자료는 그대로');
  await f.waitForFunction(()=>!document.getElementById('psVaultDelMany')&&![...document.querySelectorAll('#drillFiles .vcard')].some(c=>c.__libId==='dd1'||c.__libId==='dd2'),null,{timeout:10000});
  const after=await f.evaluate(()=>({rows:[...document.querySelectorAll('#drillFiles .vcard')].map(c=>c.__libId).filter(x=>/^dd/.test(x||'')).sort(),tomb:JSON.parse(localStorage.getItem('ps_tomb_v1')||'[]').map(t=>t.id).filter(x=>/^dd/.test(x)).sort(),toast:window.__toasts.slice(-1)[0],bar:document.querySelector('#psVaultSelBar b').textContent,del:document.querySelector('#psVaultSelBar [data-vp=del]').disabled}));
  assert.deepEqual(after.rows,['dd3','dd4']);assert.deepEqual(after.tomb,['dd1','dd2'],'삭제 기록');
  assert.equal(after.toast,'2개를 삭제했습니다 · 다른 코치의 자료 1개는 그대로');
  assert.deepEqual([(await st()).picked,after.del],[[],true],'끝나면 고른 것을 비운다');
  await page.screenshot({path:out+'/done-'+size+'.png'});
  // ⑤ 남의 자료만
  step='others';
  await page.waitForTimeout(500);
  await tap('dd4');assert.deepEqual((await st()).picked,['dd4']);
  await hit('#psVaultSelBar [data-vp=del]');await page.waitForTimeout(600);
  assert.equal((await st()).dlg,false,'지울 수 있는 자료가 없으면 창을 띄우지 않는다');
  assert.equal(await f.evaluate(()=>window.__toasts.slice(-1)[0]),'고른 자료는 다른 코치의 자료입니다 · 내 자료만 삭제합니다');
  assert.deepEqual(await have(),['dd3','dd4']);
  await f.evaluate(()=>PSVaultMulti.mode(false));
  console.log(JSON.stringify({passed:true,engine,size,vw:bx.w,docW0,docW:bx.docW,bar:{l:bx.l,r:bx.r,t:bx.t,b:bx.b,h:bx.bs.map(b=>b.h)}}));
}catch(e){console.error('['+step+']',e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});await fx.close?.();process.exit(process.exitCode||0);}
