import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SHOTS,A} from '../fixtures/team-app.mjs';
// 3.433 — 제보 ecd9258e «팀 공유 해 놓은 게 나한테는 공유 중이라고 뜨지만 다른 사람들에게 안 보인다».
// 다른 코치(임원)의 기기가 남이 만든 «팀 공유» 폴더의 ☁ 공유를 꺼, 그 폴더 자료가 팀에서 사라졌다.
// 폴더 공유는 만든 코치만 바꾼다(삭제 2.968 과 같은 규칙) — 남의 폴더는 ☁ · 폴더 메뉴 모두 알림만, 폴더 정보는 그대로.
const B='22222222-2222-4222-8222-222222222222';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'ipad':'desktop');
const fx=await startFixture(),browsers={};
try{
  const {page,logs}=await openApp(fx,size,{browsers});
  await page.waitForTimeout(1500);
  const board=async()=>{const f=await (await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();await f.waitForFunction(()=>typeof boardStore==='object'&&typeof renderDrillFiles==='function');return f;};
  let bf=await board();
  await bf.evaluate(async([A,B])=>{
    await boardStore.set('cs_vault_folders_v1',['코치B 공유','내 폴더','옛 폴더']);
    localStorage.setItem('cs_vault_folder_meta_v1',JSON.stringify({'코치B 공유':{shared:true,by:B},'내 폴더':{by:A}}));
    window.dispatchEvent(new StorageEvent('storage',{key:'cs_vault_folders_v1'}));
  },[A,B]);
  await page.waitForTimeout(1500);
  await page.evaluate(()=>document.querySelector('#appSeg button[data-app="design"]:not([data-train])').click());
  bf=await board();
  const meta=()=>bf.evaluate(()=>JSON.parse(localStorage.getItem('cs_vault_folder_meta_v1')||'{}'));
  const row=n=>`[...document.querySelectorAll('.vx-folder')].find(r=>(r.querySelector('.vx-folder-name')||{}).textContent===${JSON.stringify(n)})`;
  const dialogOpen=()=>bf.evaluate(()=>[...document.querySelectorAll('button')].some(b=>(b.hasAttribute('data-ps-ok')||b.textContent==='확인')&&b.offsetParent));
  const okDialog=async()=>{
    await bf.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>(b.hasAttribute('data-ps-ok')||b.textContent==='확인')&&b.offsetParent),null,{timeout:10000});
    return bf.evaluate(()=>{const ok=[...document.querySelectorAll('button')].find(b=>(b.hasAttribute('data-ps-ok')||b.textContent==='확인')&&b.offsetParent);const t=ok.closest('div').parentNode.firstChild.textContent;ok.click();return t;});
  };
  const hintClear=()=>bf.evaluate(()=>{const h=document.getElementById('hint');if(h)h.textContent='';});
  const hint=()=>bf.evaluate(()=>(document.getElementById('hint')||{}).textContent||'');
  for(const n of ['코치B 공유','내 폴더','옛 폴더'])await bf.waitForFunction(`!!(${row(n)})`,null,{timeout:20000});
  const before=await meta();

  // 1) 남이 만든 공유 폴더의 ☁ — 확인 창 없이 알림, 폴더 정보 그대로
  await hintClear();
  await bf.evaluate(`(${row('코치B 공유')}).querySelector('.vx-share').click()`);
  await bf.waitForFunction(()=>/다른 코치가 만든 폴더예요 — 공유는 만든 코치만 바꿀 수 있습니다/.test((document.getElementById('hint')||{}).textContent||''),null,{timeout:5000});
  assert.match(await hint(),/‘코치B 공유’는 다른 코치가 만든 폴더예요/);
  await page.waitForTimeout(400);
  assert.equal(await dialogOpen(),false,'남의 폴더는 «공유를 끌까요?» 창을 띄우지 않는다');
  assert.deepEqual((await meta())['코치B 공유'],before['코치B 공유'],'남의 폴더 공유는 그대로');
  await page.screenshot({path:path.join(SHOTS,'vault-folder-share-owner-3433-'+size+'-toast.png')});

  // 2) 폴더 메뉴 «☁ 팀 공유 끄기» 도 같은 규칙
  await hintClear();
  await bf.evaluate(`(${row('코치B 공유')}).querySelector('.vx-folder-more').click()`);
  await bf.waitForSelector('#vMenu');
  await bf.evaluate(()=>{const b=[...document.querySelectorAll('#vMenu button')].find(b=>b.textContent.trim()==='☁ 팀 공유 끄기');b.click();});
  await bf.waitForFunction(()=>/다른 코치가 만든 폴더예요/.test((document.getElementById('hint')||{}).textContent||''),null,{timeout:5000});
  await page.waitForTimeout(400);
  assert.equal(await dialogOpen(),false);
  assert.equal((await meta())['코치B 공유'].shared,true);

  // 3) 내가 만든 폴더는 예전처럼 켜고 끈다
  await bf.evaluate(`(${row('내 폴더')}).querySelector('.vx-share').click()`);
  assert.match(await okDialog(),/「내 폴더」를 팀과 공유할까요/);
  await bf.waitForFunction(()=>!!(JSON.parse(localStorage.getItem('cs_vault_folder_meta_v1')||'{}')['내 폴더']||{}).shared,null,{timeout:5000});
  await bf.waitForFunction(`(${row('내 폴더')}).querySelector('.vx-share.on')`,null,{timeout:5000});
  await bf.evaluate(`(${row('내 폴더')}).querySelector('.vx-share').click()`);
  assert.match(await okDialog(),/「내 폴더」 공유를 끌까요/);
  await bf.waitForFunction(()=>!(JSON.parse(localStorage.getItem('cs_vault_folder_meta_v1')||'{}')['내 폴더']||{}).shared,null,{timeout:5000});

  // 4) 만든 사람 기록이 없는 옛 폴더도 예전처럼
  await bf.evaluate(`(${row('옛 폴더')}).querySelector('.vx-share').click()`);
  assert.match(await okDialog(),/「옛 폴더」를 팀과 공유할까요/);
  await bf.waitForFunction(()=>!!(JSON.parse(localStorage.getItem('cs_vault_folder_meta_v1')||'{}')['옛 폴더']||{}).shared,null,{timeout:5000});
  assert.equal((await meta())['코치B 공유'].shared,true,'끝까지 남의 폴더 공유는 그대로');

  await page.screenshot({path:path.join(SHOTS,'vault-folder-share-owner-3433-'+size+'.png')});
  const errs=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));
  assert.deepEqual(errs,[],JSON.stringify(errs));
  console.log('vault-folder-share-owner-3433 ok',engine,size);
}catch(e){console.error(e);process.exitCode=1;}
finally{
  for(const b of Object.values(browsers))await b.close().catch(()=>{});
  await fx.close();
}
