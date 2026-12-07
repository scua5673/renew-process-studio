// 3.416 — 선수단 «명단 · 포지션» 단추를 누르는 사이(mousedown ↔ mouseup) 화면이 다시 그려져도 누름이 사라지지 않는다
// (CI 웹킷 roster-future-import-3356 «명단» 뒤 표가 안 뜸 — 도구 줄을 그릴 때마다 innerHTML 로 바꿔 끼웠다 · 3.351 · 3.352 와 같은 뿌리).
import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES} from '../fixtures/team-app.mjs';
const size=process.env.PS_SIZE||'desktop',engine=process.env.PS_BROWSER_ENGINE||SIZES[size].engine;
SIZES[size].engine=engine;
const phone=size==='phone';
const fx=await startFixture(),browsers={};
let step='open';
try{
  const {page}=await openApp(fx,size,{browsers});
  await page.locator('#appSeg [data-team-hub]').click();
  await page.locator(phone?'#teamBottom [data-tb="players"]':'#teamNav [data-team-key="players"]').click();
  const frame=await (await page.waitForSelector('#fScout')).contentFrame();
  const btn=frame.locator('#pwTeam [data-pw-view="list"]');
  await btn.waitFor();
  await page.waitForTimeout(1200);
  step='same-node';
  const kept=await frame.evaluate(()=>{const b=document.querySelector('#pwTeam [data-pw-view="list"]');renderTeam();return b===document.querySelector('#pwTeam [data-pw-view="list"]');});
  assert.equal(kept,true,'다시 그려도 도구 줄의 단추는 같은 요소');
  step='press-through-repaint';
  const b=await btn.boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
  await page.mouse.down();
  await frame.evaluate(()=>renderTeam());
  await page.mouse.up();
  await frame.locator('#pwTeam .pw-table tbody tr:not(.pw-grouphead)').first().waitFor({timeout:8000});
  step='search-still-works';
  await frame.locator('#pwTeam [data-pw-search]').fill('zzzz-없는-이름');
  await frame.waitForFunction(()=>document.querySelectorAll('#pwTeam .pw-table tbody tr:not(.pw-grouphead)').length===0);
  await frame.locator('#pwTeam [data-pw-search]').fill('');
  await frame.locator('#pwTeam .pw-table tbody tr:not(.pw-grouphead)').first().waitFor({timeout:8000});
  console.log(JSON.stringify({test:'roster-view-click-3416',size,engine,ok:true}));
}catch(e){
  console.error('[roster-view-click-3416] step '+step);console.error(e);process.exitCode=1;
}finally{
  for(const b of Object.values(browsers))await b.close().catch(()=>{});
  await fx.close().catch(()=>{});
}
